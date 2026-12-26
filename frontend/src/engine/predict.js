// The question a student answers just before the market opens, and what really
// happened. "What if" answers are never guessed: the same shoppers are run
// again with the other price or stock, so they come from this student's market.

import { runDay, maxAffordable } from './market.js';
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
      const more = Math.min(Math.ceil(buy * 1.4), maxAffordable(state, decision.upgrades));
      if (more >= buy * 1.1 && more > buy) return bring(more, 'demand_shift');
      break;
    }
    default:
      if (state.stock + buy >= 4) return selloutQuestion(state, buy, product);
  }
  return {
    kind: 'profit', concept: 'fixed_costs',
    prompt: `${intro}Tonight you pay ${naira(product.stallFee)} for your stall. Will your sales cover all of today's costs?`,
    options: [{ id: 'yes', text: "Yes, I'll make a profit" }, { id: 'no', text: "No, I'll make a loss" }],
  };
}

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
const count = (n, product) => `${n} ${n === 1 ? product.unit : product.units}`;

// Runs the day and marks the student's answer. `choice` is an option id, or
// nothing if they skipped. The answer goes into the report and the history.
export function playDay(state, decision, choice) {
  const result = runDay(state, decision);
  if (!choice) return result;
  const q = questionFor(state, decision);
  const said = q.options.find((o) => o.id === choice);
  if (!said) throw new Error('not one of the answers');

  const { answers, why } = truth(q, state, decision, result.report);
  const guess = {
    choice, concept: q.concept, prompt: q.prompt, said: said.text,
    answer: q.options.filter((o) => answers.includes(o.id)).map((o) => o.text).join(' or '),
    right: answers.includes(choice), why,
  };
  const history = result.state.history.slice();
  history[history.length - 1] = { ...history[history.length - 1], guess };
  return { state: { ...result.state, history }, report: { ...result.report, guess } };
}

function truth(q, state, decision, report) {
  const product = PRODUCTS[state.productId];
  if (q.kind === 'profit') {
    return {
      answers: [report.profit > 0 ? 'yes' : 'no'],
      why: `Your sales brought in ${naira(report.revenue)}. Stock and waste cost ${naira(report.cogs + report.spoiledLoss)} and the stall cost ${naira(report.stallFee)}, so you ${report.profit > 0 ? 'made' : 'lost'} ${naira(Math.abs(report.profit))}.`,
    };
  }
  if (q.kind === 'sellout') {
    const { unsold, stockStart, stats } = report;
    return {
      answers: [unsold === 0 ? 'none' : unsold > stockStart / 4 ? 'lots' : 'few'],
      why: unsold === 0
        ? `You sold all ${stockStart}${stats.missedSoldOut ? `, and ${stats.missedSoldOut} more shoppers wanted some. That is a shortage` : ''}.`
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

  // What if: the same shoppers, one thing changed.
  const other = runDay(state, { ...decision, ...q.alt }).report;
  const gap = other.profit - report.profit;
  const answer = Math.abs(gap) < product.stallFee * 0.1 ? 'same' : gap > 0 ? 'more' : 'less';
  const change = q.alt.price ? `At ${naira(other.price)}` : `Buying ${other.bought},`;
  const difference = gap === 0 ? 'the same profit' : `${naira(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} profit`;
  const sales = other.sold === report.sold ? `still have sold ${other.sold}` : `have sold ${other.sold} instead of ${report.sold}`;
  return {
    answers: [answer],
    why: `${change} you would ${sales}, and made ${difference}. ${reason(q.kind, answer, report, other, product)}`.trim(),
  };
}

function reason(kind, answer, now, other, product) {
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
    if (answer === 'less') return 'There were not enough buyers for the extra stock, so it would have gone to waste.';
    return product.perishable ? 'The extra sales and the extra waste almost cancelled out.' : 'Extra stock would mostly have waited for tomorrow.';
  }
  if (answer === 'more') return 'Fewer shoppers came, so some of what you bought went to waste.';
  if (answer === 'less') return 'You would have run out while shoppers still wanted to buy.';
  return product.perishable ? 'The lost sales and the saved waste almost cancelled out.' : 'What you did not sell keeps for tomorrow, so it cost you little.';
}
