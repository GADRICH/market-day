"""
app/tasks.py — complete simulation cycle orchestrator.
"""
from __future__ import annotations
import logging
logger = logging.getLogger(__name__)

def make_celery(app):
    from celery import Celery
    celery = Celery(
        app.import_name,
        backend=app.config.get("CELERY_RESULT_BACKEND","redis://localhost:6379/0"),
        broker=app.config.get("CELERY_BROKER_URL","redis://localhost:6379/0"),
    )
    celery.conf.update(app.config)
    class ContextTask(celery.Task):
        def __call__(self,*args,**kwargs):
            with app.app_context():
                return self.run(*args,**kwargs)
    celery.Task = ContextTask
    return celery

def run_simulation_month(sim_month_id: int) -> dict:
    from app.extensions import db
    from app.models.simulation import SimulationMonth, SimulationStatus
    sm = db.session.get(SimulationMonth, sim_month_id)
    if sm is None:
        return {"error": "SimulationMonth not found"}
    if sm.status not in (SimulationStatus.DECISIONS_SUBMITTED, SimulationStatus.PENDING):
        return {"skipped": True, "status": sm.status.value}
    sm.status = SimulationStatus.PROCESSING
    db.session.commit()
    try:
        return _run_cycle(sim_month_id)
    except Exception as exc:
        logger.exception(f"Simulation failed for month {sim_month_id}: {exc}")
        try:
            s = db.session.get(SimulationMonth, sim_month_id)
            if s:
                s.status = SimulationStatus.FAILED
                db.session.commit()
        except Exception:
            pass
        raise

def _run_cycle(sim_month_id: int) -> dict:
    from app.extensions import db
    from app.models.simulation import (SimulationMonth, SimulationStatus,
        MonthlyResult, Event)
    from app.models.reporting import ReputationHistory, AuditLog, AuditAction
    from app.models.loan import Loan, LoanStatus
    from sqlalchemy import select

    from app.repositories.business_repository import BusinessRepository
    from app.repositories.simulation_repository import (
        SimulationMonthRepository, MarketConditionRepository)
    from app.services.business_service import BusinessService
    from app.services.employee_service import EmployeeService
    from app.services.inventory_service import InventoryService
    from app.services.loan_service import LoanService
    from app.services.competitor_service import CompetitorService
    from app.services.reporting_service import reportingService
    from app.services.notification_service import NotificationService
    from app.services.achievement_service import AchievementService
    from app.engine.orchestrator import (SimulationOrchestrator,
        MarketState, BusinessState, DecisionState)

    sim_month = db.session.get(SimulationMonth, sim_month_id)
    biz_repo  = BusinessRepository()
    business  = biz_repo.get_with_type(sim_month.business_id)
    decision  = sim_month.decision
    if decision is None:
        raise ValueError(f"No MonthlyDecision for {sim_month_id}")

    mc = (MarketConditionRepository().get_for_month(sim_month.month_number)
          or MarketConditionRepository().get_latest())

    inv_svc   = InventoryService()
    product   = inv_svc.get_active_product(business.id)
    if product is None:
        raise ValueError(f"Business {business.id} has no active product")
    opening   = inv_svc.get_opening_stock(business.id, sim_month.month_number)

    active_loans = db.session.execute(
        select(Loan).where(Loan.business_id==business.id, Loan.status==LoanStatus.ACTIVE)
    ).scalars().all()
    total_loan_pmts = sum(float(l.monthly_installment) for l in active_loans)

    comp_svc    = CompetitorService()
    competitors = comp_svc.prepare_competitors(business.id, sim_month.month_number)

    market_state = MarketState(
        month_number=sim_month.month_number,
        gdp_growth_pct=float(mc.gdp_growth_pct) if mc else 2.5,
        inflation_rate_pct=float(mc.inflation_rate_pct) if mc else 4.5,
        unemployment_rate_pct=float(mc.unemployment_rate_pct) if mc else 6.0,
        consumer_confidence_idx=float(mc.consumer_confidence_idx) if mc else 95.0,
        base_interest_rate_pct=float(mc.base_interest_rate_pct) if mc else 9.0,
        demand_multiplier=float(mc.demand_multiplier) if mc else 1.0,
        cost_multiplier=float(mc.cost_multiplier) if mc else 1.0,
    )
    business_state = BusinessState(
        business_id=business.id, business_type_id=business.business_type_id,
        current_cash=float(business.current_cash), net_worth=float(business.net_worth),
        total_assets=float(business.total_assets), total_liabilities=float(business.total_liabilities),
        reputation_score=float(business.reputation_score), market_share_pct=float(business.market_share_pct),
        employee_count=business.employee_count, current_month=sim_month.month_number,
        product_price=float(product.selling_price), unit_cost=float(product.unit_cost),
        quality_level=product.quality_level, production_capacity=product.production_capacity,
        base_demand_units=business.business_type.base_demand_units,
        price_elasticity=float(business.business_type.price_elasticity),
        seasonality_factor=float(business.business_type.seasonality_factor),
        total_monthly_loan_payments=total_loan_pmts,
    )
    decision_state = DecisionState(
        product_price=float(decision.product_price),
        production_volume=int(decision.production_volume),
        quality_investment=float(decision.quality_investment or 0),
        marketing_spend=float(decision.marketing_spend or 0),
        marketing_channel=decision.marketing_channel,
        employees_to_hire=int(decision.employees_to_hire or 0),
        employees_to_fire=int(decision.employees_to_fire or 0),
        salary_adjustment_pct=float(decision.salary_adjustment_pct or 0),
        training_spend=float(decision.training_spend or 0),
        rd_spend=float(decision.rd_spend or 0),
        expansion_investment=float(decision.expansion_investment or 0),
        extra_loan_repayment=float(decision.extra_loan_repayment or 0),
        loan_application_amount=(float(decision.loan_application_amount)
                                 if decision.loan_application_amount else None),
    )

    er = SimulationOrchestrator().run_month(
        market=market_state, business=business_state,
        decision=decision_state, competitors=competitors,
        opening_stock=opening,
    )

    # HR
    emp_svc = EmployeeService()
    if decision_state.employees_to_hire > 0:
        emp_svc.hire(business, decision_state.employees_to_hire)
    if decision_state.employees_to_fire > 0:
        emp_svc.fire(business, decision_state.employees_to_fire)

    # Product updates
    inv_svc.update_product_price(product, decision_state.product_price)
    if decision_state.quality_investment > 0:
        inv_svc.update_quality_level(product, decision_state.quality_investment)

    # Write results
    mr = MonthlyResult(
        simulation_month_id=sim_month.id, units_sold=er.units_sold,
        revenue=er.revenue, cogs=er.cogs, gross_profit=er.gross_profit,
        salary_expense=er.salary_expense, marketing_expense=er.marketing_expense,
        rent_expense=er.rent_expense, utilities_expense=er.utilities_expense,
        loan_interest_expense=er.loan_interest_expense, other_expenses=er.other_expenses,
        total_expenses=er.total_expenses, operating_profit=er.operating_profit,
        net_profit=er.net_profit, profit_margin_pct=er.profit_margin_pct,
        cash_end=er.cash_end, total_assets_end=er.total_assets_end,
        total_liabilities_end=er.total_liabilities_end, net_worth_end=er.net_worth_end,
        market_share_pct=er.market_share_pct, customer_satisfaction=er.customer_satisfaction,
        reputation_score_end=er.reputation_score_end, demand_units_generated=er.demand_units,
        stockout_occurred=er.stockout_occurred, engine_version=er.engine_version,
    )
    db.session.add(mr)

    inv_svc.write_inventory_record(
        product_id=product.id, simulation_month_id=sim_month.id,
        opening_stock=opening, units_produced=er.units_produced,
        units_sold=er.units_sold, units_spoiled=er.units_spoiled,
        closing_stock=er.closing_stock, demand_units=er.demand_units,
        stockout_units=er.stockout_units,
    )

    db.session.add(ReputationHistory(
        business_id=business.id, month_number=sim_month.month_number,
        score=er.reputation_score_end,
        quality_contribution=0, service_contribution=0,
        event_contribution=0, decay_amount=0,
    ))

    biz_repo.update_financial_snapshot(
        business_id=business.id, cash=er.cash_end, net_worth=er.net_worth_end,
        total_assets=er.total_assets_end, total_liabilities=er.total_liabilities_end,
        reputation_score=er.reputation_score_end, market_share_pct=er.market_share_pct,
        employee_count=business.employee_count,
    )

    LoanService().process_monthly_repayments(business, sim_month.month_number)

    if decision_state.loan_application_amount:
        loan_svc = LoanService()
        notif_svc = NotificationService()
        try:
            loan_svc.apply(business=business,
                principal=decision_state.loan_application_amount,
                base_interest_rate=float(market_state.base_interest_rate_pct))
            notif_svc.notify_loan_approved(
                user_id=business.owner_id,
                amount=decision_state.loan_application_amount,
                interest_rate=market_state.base_interest_rate_pct, term_months=24)
        except Exception as le:
            notif_svc.notify_loan_denied(user_id=business.owner_id,
                amount=decision_state.loan_application_amount, reason=str(le))

    from app.engine import CompetitorResult as CR
    comp_svc.record_results(business.id, sim_month.month_number,
        CR(player_market_share_pct=er.market_share_pct,
           total_market_units=er.demand_units, competitor_actions=[]),
        decision_state.product_price)

    emp_svc.process_resignations(business, er.average_morale)
    emp_svc.update_morale_scores(business.id, er.average_morale, er.average_morale)

    db.session.flush()
    reportingService().generate_monthly_reporting(
        business=business, result=er, month_number=sim_month.month_number)

    SimulationMonthRepository().mark_completed(sim_month.id)
    BusinessService().advance_month(business)
    went_bankrupt = BusinessService().check_bankruptcy(business)

    db.session.add(AuditLog(
        user_id=business.owner_id, business_id=business.id,
        month_number=sim_month.month_number, action=AuditAction.SIMULATION_RUN,
        payload={"net_profit": er.net_profit, "cash_end": er.cash_end,
                 "units_sold": er.units_sold, "bankrupt": went_bankrupt},
    ))

    try:
        AchievementService().check_achievements(business, sim_month.month_number, er)
    except Exception as ae:
        logger.warning(f"Achievement check failed: {ae}")

    db.session.commit()

    try:
        ns = NotificationService()
        ns.notify_simulation_complete(user_id=business.owner_id,
            month_number=sim_month.month_number, net_profit=er.net_profit,
            went_bankrupt=went_bankrupt)
        if float(business.current_cash) < 200_000 and not went_bankrupt:
            ns.notify_low_cash_warning(user_id=business.owner_id,
                cash_remaining=float(business.current_cash),
                month_number=business.current_month)
    except Exception as ne:
        logger.warning(f"Notification failed: {ne}")

    return {"success": True, "business_id": business.id,
            "month": sim_month.month_number, "net_profit": er.net_profit,
            "cash_end": er.cash_end, "units_sold": er.units_sold, "bankrupt": went_bankrupt}