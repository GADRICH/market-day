"""
Celery tasks.

The run_simulation_month task is dispatched by decision_service
when the player submits decisions. It:
  1. Loads all required state from the DB
  2. Calls the SimulationOrchestrator
  3. Writes all results back to the DB
  4. Advances the business to the next month
  5. Triggers notifications and achievement checks

This task runs outside a web request — it has its own Flask
app context pushed at the start via the Celery app factory.
"""

from __future__ import annotations
import logging
from celery import Celery
from celery.utils.log import get_task_logger

logger = get_task_logger(__name__)


def make_celery(app) -> Celery:
    """Bind Celery to the Flask app context."""
    celery = Celery(
        app.import_name,
        backend=app.config["CELERY_RESULT_BACKEND"],
        broker=app.config["CELERY_BROKER_URL"],
    )
    celery.conf.update(app.config)

    class ContextTask(celery.Task):
        def __call__(self, *args, **kwargs):
            with app.app_context():
                return self.run(*args, **kwargs)

    celery.Task = ContextTask
    return celery


def run_simulation_month(sim_month_id: int) -> dict:
    """
    Execute the full monthly simulation cycle for a given SimulationMonth.

    This function is called as a Celery task via:
        run_simulation_month.delay(sim_month_id)

    Returns a summary dict for task result storage.
    """
    from app.extensions import db
    from app.models.simulation import (
        SimulationMonth, SimulationStatus,
        MonthlyResult, MarketCondition, Event,
    )
    from app.models.inventory import Inventory
    from app.models.reporting import (
        FinancialReport, ReputationHistory, AuditLog, AuditAction
    )
    from app.repositories.simulation_repository import (
        SimulationMonthRepository,
        MarketConditionRepository,
    )
    from app.repositories.business_repository import BusinessRepository
    from app.engine.orchestrator import (
        SimulationOrchestrator,
        MarketState,
        BusinessState,
        DecisionState,
    )
    from app.services.business_service import BusinessService
    from app.services.notification_service import NotificationService
    from app.services.reporting_service import reportingService

    sim_repo = SimulationMonthRepository()
    business_repo = BusinessRepository()
    business_service = BusinessService()
    notification_service = NotificationService()
    reporting_service = reportingService()

    # ── Load the simulation month ─────────────────────────────────────────────
    sim_month = sim_repo.get_with_result(None, None)  # load by id directly
    sim_month = db.session.get(SimulationMonth, sim_month_id)

    if sim_month is None:
        logger.error(f"SimulationMonth {sim_month_id} not found")
        return {"error": "SimulationMonth not found"}

    if sim_month.status != SimulationStatus.DECISIONS_SUBMITTED:
        logger.warning(
            f"SimulationMonth {sim_month_id} is not in DECISIONS_SUBMITTED state "
            f"(got {sim_month.status}). Skipping."
        )
        return {"skipped": True, "status": sim_month.status.value}

    # ── Mark as processing ────────────────────────────────────────────────────
    sim_month.status = SimulationStatus.PROCESSING
    db.session.commit()

    try:
        business = business_repo.get_with_type(sim_month.business_id)
        decision = sim_month.decision
        market_condition = MarketConditionRepository().get_for_month(
            sim_month.month_number
        ) or MarketConditionRepository().get_latest()

        if decision is None:
            raise ValueError(f"No decision found for SimulationMonth {sim_month_id}")

        # ── Build state dataclasses ───────────────────────────────────────────
        product = business.products.filter_by(is_active=True).first()
        if product is None:
            raise ValueError(f"Business {business.id} has no active product")

        # Sum monthly loan obligations
        from sqlalchemy import select
        from app.models.loan import Loan, LoanStatus
        active_loans = db.session.execute(
            select(Loan).where(
                Loan.business_id == business.id,
                Loan.status == LoanStatus.ACTIVE,
            )
        ).scalars().all()
        total_loan_payments = sum(
            float(loan.monthly_installment) for loan in active_loans
        )

        # Competitor snapshots
        from app.models.competitor import CompetitorSnapshot, Competitor
        competitors = []
        for comp in business.competitors.filter_by(is_active=True).all():
            last_snap = db.session.execute(
                select(CompetitorSnapshot)
                .where(CompetitorSnapshot.competitor_id == comp.id)
                .order_by(CompetitorSnapshot.month_number.desc())
                .limit(1)
            ).scalar_one_or_none()
            competitors.append({
                "id": comp.id,
                "name": comp.name,
                "personality": comp.personality.value,
                "aggression_level": comp.aggression_level,
                "price": float(last_snap.price) if last_snap else float(comp.current_price),
                "market_share_pct": float(comp.current_market_share_pct),
                "reputation": float(comp.current_reputation),
            })

        market_state = MarketState(
            month_number=sim_month.month_number,
            gdp_growth_pct=float(market_condition.gdp_growth_pct) if market_condition else 2.5,
            inflation_rate_pct=float(market_condition.inflation_rate_pct) if market_condition else 2.5,
            unemployment_rate_pct=float(market_condition.unemployment_rate_pct) if market_condition else 5.0,
            consumer_confidence_idx=float(market_condition.consumer_confidence_idx) if market_condition else 100.0,
            base_interest_rate_pct=float(market_condition.base_interest_rate_pct) if market_condition else 5.0,
            demand_multiplier=float(market_condition.demand_multiplier) if market_condition else 1.0,
            cost_multiplier=float(market_condition.cost_multiplier) if market_condition else 1.0,
        )

        business_state = BusinessState(
            business_id=business.id,
            business_type_id=business.business_type_id,
            current_cash=float(business.current_cash),
            net_worth=float(business.net_worth),
            total_assets=float(business.total_assets),
            total_liabilities=float(business.total_liabilities),
            reputation_score=float(business.reputation_score),
            market_share_pct=float(business.market_share_pct),
            employee_count=business.employee_count,
            current_month=business.current_month,
            product_price=float(product.selling_price),
            unit_cost=float(product.unit_cost),
            quality_level=product.quality_level,
            production_capacity=product.production_capacity,
            base_demand_units=business.business_type.base_demand_units,
            price_elasticity=float(business.business_type.price_elasticity),
            seasonality_factor=float(business.business_type.seasonality_factor),
            total_monthly_loan_payments=total_loan_payments,
        )

        decision_state = DecisionState(
            product_price=float(decision.product_price),
            production_volume=decision.production_volume,
            quality_investment=float(decision.quality_investment),
            marketing_spend=float(decision.marketing_spend),
            marketing_channel=decision.marketing_channel,
            employees_to_hire=decision.employees_to_hire,
            employees_to_fire=decision.employees_to_fire,
            salary_adjustment_pct=float(decision.salary_adjustment_pct),
            training_spend=float(decision.training_spend),
            rd_spend=float(decision.rd_spend),
            expansion_investment=float(decision.expansion_investment),
            extra_loan_repayment=float(decision.extra_loan_repayment),
            loan_application_amount=(
                float(decision.loan_application_amount)
                if decision.loan_application_amount else None
            ),
        )

        # ── Run the engine ────────────────────────────────────────────────────
        orchestrator = SimulationOrchestrator()
        engine_result = orchestrator.run_month(
            market=market_state,
            business=business_state,
            decision=decision_state,
            competitors=competitors,
        )

        # ── Write results to DB ───────────────────────────────────────────────
        monthly_result = MonthlyResult(
            simulation_month_id=sim_month.id,
            units_sold=engine_result.units_sold,
            revenue=engine_result.revenue,
            cogs=engine_result.cogs,
            gross_profit=engine_result.gross_profit,
            salary_expense=engine_result.salary_expense,
            marketing_expense=engine_result.marketing_expense,
            rent_expense=engine_result.rent_expense,
            utilities_expense=engine_result.utilities_expense,
            loan_interest_expense=engine_result.loan_interest_expense,
            other_expenses=engine_result.other_expenses,
            total_expenses=engine_result.total_expenses,
            operating_profit=engine_result.operating_profit,
            net_profit=engine_result.net_profit,
            profit_margin_pct=engine_result.profit_margin_pct,
            cash_end=engine_result.cash_end,
            total_assets_end=engine_result.total_assets_end,
            total_liabilities_end=engine_result.total_liabilities_end,
            net_worth_end=engine_result.net_worth_end,
            market_share_pct=engine_result.market_share_pct,
            customer_satisfaction=engine_result.customer_satisfaction,
            reputation_score_end=engine_result.reputation_score_end,
            demand_units_generated=engine_result.demand_units,
            stockout_occurred=engine_result.stockout_occurred,
            engine_version=engine_result.engine_version,
        )
        db.session.add(monthly_result)

        # Update inventory record
        inventory = Inventory(
            product_id=product.id,
            simulation_month_id=sim_month.id,
            opening_stock=engine_result.opening_stock,
            units_produced=engine_result.units_produced,
            units_available=engine_result.opening_stock + engine_result.units_produced,
            units_sold=engine_result.units_sold,
            units_spoiled=engine_result.units_spoiled,
            closing_stock=engine_result.closing_stock,
            demand_units=engine_result.demand_units,
            stockout_units=engine_result.stockout_units,
        )
        db.session.add(inventory)

        # Update reputation history
        rep_history = ReputationHistory(
            business_id=business.id,
            month_number=sim_month.month_number,
            score=engine_result.reputation_score_end,
        )
        db.session.add(rep_history)

        # Update business financial snapshot
        business_repo.update_financial_snapshot(
            business_id=business.id,
            cash=engine_result.cash_end,
            net_worth=engine_result.net_worth_end,
            total_assets=engine_result.total_assets_end,
            total_liabilities=engine_result.total_liabilities_end,
            reputation_score=engine_result.reputation_score_end,
            market_share_pct=engine_result.market_share_pct,
            employee_count=engine_result.new_employee_count,
        )

        # Generate financial reporting
        report_service.generate_monthly_reporting(
            business=business,
            result=engine_result,
            month_number=sim_month.month_number,
        )

        # Mark month complete
        sim_repo.mark_completed(sim_month.id)

        # Advance to next month
        business_service.advance_month(business)

        # Bankruptcy check
        went_bankrupt = business_service.check_bankruptcy(business)

        # Audit
        db.session.add(AuditLog(
            user_id=business.owner_id,
            business_id=business.id,
            month_number=sim_month.month_number,
            action=AuditAction.SIMULATION_RUN,
            payload={
                "net_profit": engine_result.net_profit,
                "cash_end": engine_result.cash_end,
                "events": engine_result.event_codes,
            },
        ))

        db.session.commit()

        # Notify player (non-critical — don't let it break the commit)
        try:
            notification_service.notify_simulation_complete(
                user_id=business.owner_id,
                month_number=sim_month.month_number,
                net_profit=engine_result.net_profit,
                went_bankrupt=went_bankrupt,
            )
        except Exception as notify_err:
            logger.warning(f"Notification failed (non-critical): {notify_err}")

        return {
            "success": True,
            "business_id": business.id,
            "month": sim_month.month_number,
            "net_profit": engine_result.net_profit,
            "cash_end": engine_result.cash_end,
        }

    except Exception as exc:
        logger.exception(
            f"Simulation failed for SimulationMonth {sim_month_id}: {exc}"
        )
        sim_repo.mark_failed(sim_month_id)
        db.session.commit()
        raise