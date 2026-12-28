// The question a student answers just before the market opens, and what really
// happened. "What if" answers are never guessed: the same shoppers are run
// again with the other price or stock, so they come from this student's market.

import { runDay, maxAffordable, isIllegal } from './market.js';
import { cashToSpend } from './business.js';
import { PRODUCTS, roundPrice } from './products.js';
import { naira } from './insights.js';

const PROFIT_OPTIONS = [
  { id: 'more', text: 'More profit' },
  { id: 'less', text: 'Less profit' },
  { id: 'same', text: 'About the same' },
];

// The question for today, chosen to fit today's news. Returns
// { kind, concept, prompt, options, alt }, where alt is the other choice to compare with.
export function questionFor(state, decision) {
  const product = PRODUCTS[state.productId];
  const price = tidyPrice(decision.price, product);
  const buy = decision.buy;
  const nudge = Math.max(product.priceStep, roundPrice(price * 0.15, product));
  const news = state.today.news[0];
  const intro = news ? `${news.title}. ` : '';

  const charge = (other, concept) => ({
    kind: other > price ? 'price_up' : 'price_down', concept, alt: { price: other },
    prompt: `${intro}You are charging ${naira(price)}. If you charged ${naira(other)} instead, what would happen to today's profit?`,
    options: PROFIT_OPTIONS,
  });
  const bring = (other, concept) => ({
    kind: other > buy ? 'stock_up' : 'stock_down', concept, alt: { buy: other },
    prompt: `${intro}You are buying ${count(buy, product)}. If you bought ${other} instead, what would happen to today's profit?`,
    options: PROFIT_OPTIONS,
  });

  const canRaise = price + nudge <= product.maxPrice;
  switch (news?.id) {
    case 'FUEL_SPIKE':
      if (news.startsToday && canRaise) return charge(price + nudge, 'costpush');
      return leaderQuestion(state);
    case 'SALARY_DAY':
      if (canRaise) return charge(price + nudge, 'income');
      break;
    case 'SUPPLIER_DISCOUNT':
      if (price - nudge > state.today.wholesale) return charge(price - nudge, 'demand');
      break;
    case 'ROAD_WORKS':
    case 'RUMOUR':
      if (buy >= 4) return bring(Math.round(buy * 0.7), 'demand_shift');
      break;
    case 'FESTIVAL':
    case 'NEW_PHONE': {
      const more = Math.min(Math.ceil(buy * 1.4), maxAffordable(state, decision.upgrades, decision.deal));
      if (more >= buy * 1.1 && more > buy) return bring(more, 'demand_shift');
      break;
    }
    case 'HELPERS': {
      const { capacities, wage } = state.today.business;
      const hired = decision.helpers || 0;
      const other = hired < capacities.length - 1 ? hired + 1 : hired - 1;
      return {
        kind: 'helpers', concept: 'diminishing_returns', alt: { helpers: other },
        prompt: `${hired ? `You have ${helpersText(hired)}` : 'You are working alone'}, and each helper costs ${naira(wage)} a day. ${other > hired ? 'If you hired one more' : 'If you had one fewer'}, what would happen to today's profit?`,
        options: PROFIT_OPTIONS,
      };
    }
    case 'LOAN': {
      const { amount, owed } = state.today.business.offer;
      return {
        kind: 'loan', concept: 'credit',
        prompt: `If you borrow ${naira(amount)}, you must pay back ${naira(owed)}. How much extra profit must that money earn before the loan is worth it?`,
        options: [{ id: 'interest', text: `More than ${naira(owed - amount)}` }, { id: 'amount', text: `More than ${naira(amount)}` }, { id: 'all', text: `More than ${naira(owed)}` }],
      };
    }
    case 'BULK_PRICE': {
      const { min } = state.today.business.bulk;
      const other = buy >= min ? Math.round(min * 0.6) : min;
      if (other > maxAffordable(state, decision.upgrades, decision.deal)) break;
      return {
        kind: 'bulk', concept: 'scale', alt: { buy: other },
        prompt: `Each one costs less if you buy ${min} or more. You are buying ${count(buy, product)}. If you bought ${other} instead, what would happen to today's profit?`,
        options: PROFIT_OPTIONS,
      };
    }
    case 'BIG_ORDER': {
      const { units, price: paid } = state.today.business.offer;
      return {
        kind: 'order', concept: 'opportunity_cost', alt: { deal: !decision.deal },
        prompt: `The wedding wants ${count(units, product)} at ${naira(paid)} each. You said ${decision.deal ? 'yes' : 'no'}. If you had said ${decision.deal ? 'no' : 'yes'}, what would happen to today's profit?`,
        options: PROFIT_OPTIONS,
      };
    }
    case 'THIEVES':
      return {
        kind: 'risk', concept: 'insurance',
        prompt: `Think of 100 traders with no insurance. On a day like this, about how many will lose half their sales to thieves?`,
        options: [{ id: '5', text: 'About 5' }, { id: '25', text: 'About 25' }, { id: '50', text: 'About 50' }],
      };
    case 'ADVERT':
      if (!decision.deal && cashToSpend(state, true) < 0) break;
      return {
        kind: 'advert', concept: 'advertising', alt: { deal: !decision.deal },
        prompt: `The advert costs ${naira(state.today.business.offer.cost)}. You said ${decision.deal ? 'yes' : 'no'}. If you had said ${decision.deal ? 'no' : 'yes'}, what would happen to today's profit?`,
        options: PROFIT_OPTIONS,
      };
    case 'GROWTH': {
      const more = Math.min(Math.ceil(buy * 1.3), maxAffordable(state, decision.upgrades));
      if (more > buy) return bring(more, 'growth');
      break;
    }
    case 'INFLATION':
      if (canRaise) return charge(price + nudge, 'inflation');
      break;
    case 'WEAK_NAIRA':
      return {
        kind: 'dollar', concept: 'exchange_rate',
        prompt: 'Imagine one dollar goes from ₦1,000 to ₦1,200. A bag of wheat from abroad costs $20. What happens to its price in naira?',
        options: [{ id: 'up', text: 'It goes from ₦20,000 to ₦24,000' }, { id: 'same', text: 'It stays at ₦20,000' }, { id: 'down', text: 'It falls to ₦16,000' }],
      };
    case 'RATE_RISE':
      return {
        kind: 'rates', concept: 'interest_rates',
        prompt: `Banks now pay more interest on savings, and charge more for loans. How will most families change what they spend in markets like this?`,
        options: [{ id: 'less', text: 'They will spend less' }, { id: 'more', text: 'They will spend more' }, { id: 'same', text: 'It makes no difference' }],
      };
    case 'LAYOFFS':
      if (price - nudge > state.today.wholesale) return charge(price - nudge, 'unemployment');
      break;
    case 'PUBLIC_WORKS':
      return {
        kind: 'crowd', concept: 'fiscal_policy',
        prompt: `Yesterday ${state.history[state.history.length - 1].shoppers} shoppers came to the market. The government is now paying workers to build a road. What will happen today?`,
        options: [{ id: 'more', text: 'More shoppers will come' }, { id: 'less', text: 'Fewer shoppers will come' }, { id: 'same', text: 'Exactly the same number' }],
      };
    case 'IMPORTS':
      if (price - nudge > state.today.wholesale) return charge(price - nudge, 'trade');
      break;
    case 'SUBSTITUTE':
    case 'FEW_CHOICES':
      return {
        kind: 'elasticity', concept: 'elasticity',
        prompt: `${intro}If every seller raised prices by 20%, what would happen to the number of people who want to buy?`,
        options: [{ id: 'elastic', text: 'It would fall by more than 20%' }, { id: 'inelastic', text: 'It would fall by less than 20%' }],
      };
    case 'PRICE_CAP': {
      const breaker = state.rivals.find((r) => r.active && isIllegal(state.today.plans[r.id].price, state.today.conditions.rules));
      if (!breaker) {
        return {
          kind: 'cap', concept: 'price_ceiling',
          prompt: `Nobody may charge more than ${naira(state.today.conditions.rules.cap)} today. Will the market have enough for everyone who wants to buy?`,
          options: [{ id: 'enough', text: 'Yes, enough for everyone' }, { id: 'short', text: 'No, some will go home with nothing' }],
        };
      }
      return {
        kind: 'black_market', concept: 'black_market', seller: breaker.id,
        prompt: `${breaker.name} is breaking the limit and charging ${naira(state.today.plans[breaker.id].price)}. Will anyone buy at that price?`,
        options: [{ id: 'yes', text: 'Yes, some shoppers will pay it' }, { id: 'no', text: 'No, nobody will' }],
      };
    }
    case 'PRICE_FLOOR':
      return {
        kind: 'floor', concept: 'price_floor',
        prompt: `Nobody may charge less than ${naira(state.today.conditions.rules.floor)} today. Think of every stall. How much of the stock will be left tonight?`,
        options: [{ id: 'little', text: 'Almost none' }, { id: 'some', text: 'Some, but less than half' }, { id: 'most', text: 'Half or more' }],
      };
    case 'TAX': {
      const { tax } = state.today.conditions.rules;
      if (price + tax > product.maxPrice) break;
      return {
        ...charge(price + tax, 'tax'),
        prompt: `You must pay ${naira(tax)} tax on each ${product.unit} you sell. You are charging ${naira(price)}. If you added the tax and charged ${naira(price + tax)}, what would happen to today's profit?`,
      };
    }
    case 'SUBSIDY':
      if (price - nudge > state.today.wholesale) return charge(price - nudge, 'subsidy');
      break;
    default:
      if (state.stock + buy >= 4) return selloutQuestion(state, buy, product);
  }
  return {
    kind: 'profit', concept: 'fixed_costs',
    prompt: `${intro}Tonight you pay ${naira(product.stallFee)} for your stall. Will your sales cover all of today's costs?`,
    options: [{ id: 'yes', text: "Yes, I'll make a profit" }, { id: 'no', text: "No, I'll make a loss" }],
  };
}

// Sold out while people still wanted to buy.
export const isShortage = (day) => day.unsold === 0 && day.stats.missedSoldOut > 0;

function selloutQuestion(state, buy, product) {
  return {
    kind: 'sellout', concept: 'surplus',
    prompt: `You will have ${count(state.stock + buy, product)} to sell. How many will be left tonight?`,
    options: [
      { id: 'none', text: 'None, I will sell out' },
      { id: 'few', text: 'A few' },
      { id: 'lots', text: 'More than a quarter of them' },
    ],
  };
}

function leaderQuestion(state) {
  const rivals = state.rivals.filter((r) => r.active && state.today.plans[r.id]);
  return {
    kind: 'leader', concept: 'competition',
    prompt: 'Look at every price in the market. Who will sell the most today?',
    options: [{ id: 'you', text: 'Me' }, ...rivals.map((r) => ({ id: r.id, text: `${r.name}, at ${naira(state.today.plans[r.id].price)}` }))],
  };
}

const tidyPrice = (price, product) => Math.min(product.maxPrice, roundPrice(Number(price) || product.priceStep, product));
const helpersText = (n) => (n === 0 ? 'no helpers' : `${n} ${n === 1 ? 'helper' : 'helpers'}`);
const count = (n, product) => `${n} ${n === 1 ? product.unit : product.units}`;

// Runs the day and marks the student's answer. `choice` is an option id, or
// nothing if they skipped. The answer goes into the report and the history.
export function playDay(state, decision, choice) {
  const result = runDay(state, decision);
  if (!choice) return result;
  const q = questionFor(state, decision);
  const said = q.options.find((o) => o.id === choice);
  if (!said) throw new Error('not one of the answers');

  const { answers, why, concept = q.concept } = truth(q, state, decision, result.report);
  const guess = {
    choice, concept, prompt: q.prompt, said: said.text,
    answer: q.options.filter((o) => answers.includes(o.id)).map((o) => o.text).join(' or '),
    right: answers.includes(choice), why,
  };
  const history = result.state.history.slice();
  history[history.length - 1] = { ...history[history.length - 1], guess };
  return { state: { ...result.state, history }, report: { ...result.report, guess } };
}

// `concept` is only given when what happened shows a different idea from the question's own.
function truth(q, state, decision, report) {
  const product = PRODUCTS[state.productId];
  if (q.kind === 'profit') {
    return {
      answers: [report.profit > 0 ? 'yes' : 'no'],
      why: `Your sales brought in ${naira(report.revenue)}. Stock${report.spoiledLoss ? ' and waste' : ''} cost ${naira(report.cogs + report.spoiledLoss)} and the stall cost ${naira(report.stallFee)}, ${report.business?.wages ? `helpers cost ${naira(report.business.wages)}, ` : ''}${report.taxPaid ? `tax was ${naira(report.taxPaid)}, ` : ''}so you ${report.profit > 0 ? 'made' : 'lost'} ${naira(Math.abs(report.profit))}.`,
    };
  }
  if (q.kind === 'sellout') {
    const { unsold, stockStart, stats } = report;
    return {
      answers: [unsold === 0 ? 'none' : unsold > stockStart / 4 ? 'lots' : 'few'],
      ...(isShortage(report) && { concept: 'shortage' }),
      why: isShortage(report)
        ? `You sold all ${stockStart}, and ${stats.missedSoldOut} more ${stats.missedSoldOut === 1 ? 'shopper' : 'shoppers'} wanted some. That is a shortage.`
        : unsold === 0 ? `You sold all ${stockStart}, so there was no surplus. Nobody else came to buy after that.`
        : `You sold ${report.sold} of ${stockStart}, so ${unsold} ${unsold === 1 ? 'was' : 'were'} left. That is a surplus.`,
    };
  }
  if (q.kind === 'leader') {
    const sellers = [{ id: 'you', name: 'You', sold: report.sold, price: report.price }, ...report.rivals];
    const most = Math.max(...sellers.map((s) => s.sold));
    const winners = sellers.filter((s) => s.sold === most);
    return {
      answers: winners.map((s) => s.id),
      why: `${winners.map((s) => `${s.name} sold ${s.sold} at ${naira(s.price)}`).join(', and ')}. Price matters, but so does quality, and having enough stock to keep selling.`,
    };
  }

  if (q.kind === 'elasticity') {
    const now = wantToBuy(state, decision, 1);
    const then = wantToBuy(state, decision, 1.2);
    const drop = now ? (now - then) / now : 0;
    const elastic = drop > 0.2;
    return {
      answers: [elastic ? 'elastic' : 'inelastic'],
      why: `At today's prices ${now} shoppers wanted to buy. With every price 20% higher it would be ${then}, which is ${Math.round(drop * 100)}% fewer. ${elastic
        ? 'Buyers react strongly to the price, so demand is elastic.'
        : 'Buyers react only a little to the price, so demand is inelastic.'}`,
    };
  }
  if (q.kind === 'cap') {
    const { emptyHanded } = report.stats;
    return {
      answers: [emptyHanded ? 'short' : 'enough'],
      why: emptyHanded
        ? `${emptyHanded} shoppers could pay, but the stalls they visited had run out. The low price brought more buyers, and sellers brought less stock. That is a shortage.`
        : 'Every shopper who could pay found something to buy today, so this limit caused no shortage.',
    };
  }
  if (q.kind === 'black_market') {
    const seller = report.rivals.find((r) => r.id === q.seller);
    return {
      answers: [seller.sold ? 'yes' : 'no'],
      why: `${seller.name} sold ${seller.sold} at ${naira(seller.price)}. ${seller.sold
        ? 'When a limit causes a shortage, some people will pay more than the law allows.'
        : 'Shoppers found enough at the legal price, so nobody needed to pay more.'}${report.inspected && seller.sold ? ` But an inspector came, and ${seller.name} paid a fine.` : ''}`,
    };
  }
  if (q.kind === 'floor') {
    const { marketSold, marketUnsold } = report;
    const share = marketUnsold / Math.max(1, marketSold + marketUnsold);
    return {
      answers: [share < 0.1 ? 'little' : share < 0.5 ? 'some' : 'most'],
      why: `The whole market sold ${marketSold} of ${marketSold + marketUnsold}. ${share < 0.1 ? 'Enough shoppers could pay the legal price.' : 'At the higher price fewer people would buy, so sellers were left with a surplus.'}`,
    };
  }

  if (q.kind === 'dollar') {
    return { answers: ['up'], why: 'Before, 20 × ₦1,000 = ₦20,000. Now 20 × ₦1,200 = ₦24,000. The dollar price did not change, but each dollar costs more naira.' };
  }
  if (q.kind === 'rates') {
    const before = state.history[state.history.length - 1];
    return {
      answers: ['less'],
      why: `Saving pays more and loans cost more, so many families spend less. Today ${report.shoppers} shoppers came${before ? `, and ${before.shoppers} the day before` : ''}.`,
    };
  }
  if (q.kind === 'crowd') {
    const before = state.history[state.history.length - 1].shoppers;
    const change = report.shoppers - before;
    return {
      answers: [change > 0 ? 'more' : change < 0 ? 'less' : 'same'],
      why: `${report.shoppers} shoppers came today, and ${before} yesterday. ${change > 0
        ? 'Workers on the road are paid, and they spend their wages in the market.'
        : 'Spending on a road brings in more shoppers on most days, but some days are quieter than others.'}`,
    };
  }
  if (q.kind === 'loan') {
    const { amount, owed } = state.today.business.offer;
    return {
      answers: ['interest'],
      why: `You give the ${naira(amount)} back, so it is not a cost. The interest is: ${naira(owed)} − ${naira(amount)} = ${naira(owed - amount)}. The loan is worth it if the money earns you more than that.`,
    };
  }
  if (q.kind === 'risk') {
    const { cost, share } = state.today.business.offer;
    const risked = report.revenue * share;
    return {
      answers: ['25'],
      why: `Thieves come on about one day in four, so about 25 of 100. Today you risked losing ${naira(risked)}. A quarter of that is ${naira(risked / 4)}, the average loss. Insurance cost ${naira(cost)}, and it means a bad day cannot ruin you.`,
    };
  }

  // What if: the same shoppers, one thing changed.
  const other = runDay(state, { ...decision, ...q.alt }).report;
  const gap = other.profit - report.profit;
  const answer = Math.abs(gap) < product.stallFee * 0.1 ? 'same' : gap > 0 ? 'more' : 'less';
  const change = q.alt.price ? `At ${naira(other.price)}` : q.alt.buy !== undefined ? `Buying ${other.bought},`
    : q.alt.helpers !== undefined ? `With ${helpersText(other.business.helpers)},`
      : `If you had said ${q.alt.deal ? 'yes' : 'no'},`;
  const difference = gap === 0 ? 'the same profit' : `${naira(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} profit`;
  const where = q.kind === 'order' ? ' in the market' : '';
  const sales = other.sold === report.sold ? `still have sold ${other.sold}${where}` : `have sold ${other.sold}${where} instead of ${report.sold}`;
  return {
    answers: [answer],
    why: `${change} you would ${sales}, and made ${difference}. ${reason(q.kind, answer, report, other, product)}`.trim(),
  };
}

// How many shoppers would buy if every price were `times` higher and no stall ran out.
function wantToBuy(state, decision, times) {
  const PLENTY = 1e6;
  const price = tidyPrice(decision.price, PRODUCTS[state.productId]) * times;
  const plans = Object.fromEntries(Object.entries(state.today.plans).map(([id, p]) => [id, { ...p, price: p.price * times, stock: PLENTY }]));
  return runDay({ ...state, stock: PLENTY, today: { ...state.today, plans } }, { price, buy: 0, upgrades: decision.upgrades }).report.timeline.filter((s) => s.outcome === 'bought').length;
}

function reason(kind, answer, now, other, product) {
  if (kind === 'helpers') {
    const more = other.business.helpers > now.business.helpers ? other : now; // the day with the extra helper
    const fewer = more === other ? now : other;
    const gained = more.sold - fewer.sold;
    if (!gained) return `The extra helper had nothing to do, so the ${naira(now.business.wage)} wage was wasted.`;
    return `The extra helper meant selling ${gained} more, for a wage of ${naira(now.business.wage)}.`;
  }
  if (kind === 'bulk') {
    const big = other.unitCost < now.unitCost ? other : now;
    const small = big === other ? now : other;
    const left = big.unsold ? ` But ${big.unsold} ${big === now ? 'were' : 'would have been'} left over.` : '';
    return big === small || big.unitCost === small.unitCost ? '' : `In bulk each one cost ${naira(big.unitCost)}, not ${naira(small.unitCost)}.${left}`;
  }
  if (kind === 'order') {
    const yes = other.business.deal ? other : now;
    const no = yes === other ? now : other;
    const lost = no.sold - yes.sold;
    return lost > 0
      ? `The order would earn ${naira(yes.business.orderRevenue)}, but you would sell ${lost} fewer in the market. That is its opportunity cost.`
      : 'The order takes no sales away from the market, so it has almost no opportunity cost.';
  }
  if (kind === 'advert') {
    const yes = other.business.deal ? other : now;
    const no = yes === other ? now : other;
    const gained = yes.sold - no.sold;
    return gained > 0 ? `With the advert you sell ${count(gained, product)} more.` : 'The advert brings no more sales, because you could not serve or supply any more people.';
  }
  if (now.sold === 0 && other.sold === 0) return kind === 'price_up' || kind === 'price_down' ? 'Both prices were too high for these shoppers.' : 'Nobody was buying at your price.';
  if (kind === 'price_up') {
    if (other.sold === now.sold && answer === 'more') return 'Enough shoppers could pay more, so a higher price cost you no sales.';
    if (answer === 'more') return 'Earning more on each sale made up for the lost buyers.';
    if (answer === 'less') return 'Losing buyers cost you more than the higher price brought in.';
    return 'Earning more on each sale and losing buyers almost cancelled out.';
  }
  if (kind === 'price_down') {
    if (other.sold === now.sold && answer === 'less') return 'A lower price brought no extra sales, so you only earned less on each one.';
    if (answer === 'more') return 'The extra buyers made up for earning less on each sale.';
    if (answer === 'less') return 'The extra buyers did not make up for earning less on each sale.';
    return 'The extra buyers and earning less on each sale almost cancelled out.';
  }
  if (kind === 'stock_up') {
    if (answer === 'more') return 'There were still buyers waiting when you ran out.';
    if (answer === 'less') return product.perishable ? 'There were not enough buyers for the extra stock, so it would have gone to waste.' : keptStockReason(other, now);
    return product.perishable ? 'The extra sales and the extra waste almost cancelled out.' : 'Unsold chargers keep their value, so buying more would have changed little.';
  }
  if (answer === 'more') return product.perishable ? 'Fewer shoppers came, so some of what you bought went to waste.' : keptStockReason(now, other);
  if (answer === 'less') return 'You would have run out while shoppers still wanted to buy.';
  return product.perishable ? 'The lost sales and the saved waste almost cancelled out.' : 'Unsold chargers keep their value, so they cost you little.';
}

// Why buying more earned less when nothing spoils.
function keptStockReason(more, fewer) {
  return more.sold > fewer.sold && more.price < more.wholesale
    ? 'You were selling below cost, so every extra sale lost money.'
    : "Today's stock cost more than the chargers you already had, so buying more meant earning less on each sale.";
}
