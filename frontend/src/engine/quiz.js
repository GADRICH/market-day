// The check at the end: up to five exam-style questions about things that
// happened in this student's own game. The same game always gives the same
// questions, so the server can mark the answers itself (see replay.js).

import { PRODUCTS, UPGRADES, upgradesFor } from './products.js';
import { EVENTS } from './events.js';
import { rngFor } from './rng.js';
import { naira } from './insights.js';

const LENGTH = 5;
const SUMS = ['margin', 'fixed_costs', 'profit'];

// Each maker returns { prompt, options, why } with the right option first, or
// nothing if that idea never came up. Options are shuffled later.
const MAKERS = {
  demand({ days }) {
    const d = most(days, (x) => x.stats.tooExpensive);
    return d && {
      prompt: `On day ${d.day}, ${d.stats.tooExpensive} ${d.stats.tooExpensive === 1 ? 'shopper' : 'shoppers'} found your price of ${naira(d.price)} too high. If you raise a price and nothing else changes, how many people will buy?`,
      options: ['Fewer people', 'More people', 'The same number'],
      why: 'When the price goes up, fewer people are willing to pay it. That is the law of demand.',
    };
  },
  shortage({ days, units }) {
    const d = most(days, (x) => (x.unsold === 0 ? x.stats.missedSoldOut : 0));
    return d && {
      prompt: `On day ${d.day} you sold all ${d.sold} ${units}, and ${d.stats.missedSoldOut} more ${d.stats.missedSoldOut === 1 ? 'shopper' : 'shoppers'} wanted some. What is this called?`,
      options: ['A shortage', 'A surplus', 'Inflation'],
      why: 'A shortage is when people want to buy more than there is to sell at that price.',
    };
  },
  surplus({ days, units }) {
    const d = most(days, (x) => (x.unsold >= x.stockStart * 0.15 ? x.unsold : 0));
    return d && {
      prompt: `On day ${d.day} you had ${d.stockStart} ${units} and sold ${d.sold}. Which change would most likely have left you with fewer unsold?`,
      options: ['Charging a lower price', 'Charging a higher price', 'Buying more stock'],
      why: 'Unsold goods are a surplus. A lower price brings in more buyers and clears it.',
    };
  },
  margin({ days, unit }) {
    const d = days.find((x) => x.price > x.wholesale && x.sold > 0);
    return d && {
      prompt: `On day ${d.day} each ${unit} cost ${naira(d.wholesale)} and you sold it for ${naira(d.price)}. What was your profit on each one, before the stall fee?`,
      options: [naira(d.price - d.wholesale), naira(d.price), naira(d.price + d.wholesale)],
      why: `Take the cost from the price: ${naira(d.price)} − ${naira(d.wholesale)} = ${naira(d.price - d.wholesale)}. This is called the margin.`,
    };
  },
  fixed_costs({ days, units }) {
    const d = last(days, (x) => x.price > x.wholesale);
    if (!d) return null;
    const margin = d.price - d.wholesale;
    const need = Math.ceil(d.stallFee / margin);
    return {
      prompt: `On day ${d.day} you kept ${naira(margin)} on each sale, and the stall fee was ${naira(d.stallFee)}. How many ${units} did you need to sell to cover the fee?`,
      options: [need, Math.max(1, Math.floor(need / 2)) === need ? need + 1 : Math.max(1, Math.floor(need / 2)), need * 2 + 1].map(String),
      why: `${naira(d.stallFee)} ÷ ${naira(margin)} means at least ${need}. This is your break-even point. The fee is a fixed cost, because you pay it whatever you sell.`,
    };
  },
  profit({ days }) {
    const d = most(days, (x) => x.revenue);
    if (!d) return null;
    const stock = d.cogs + d.spoiledLoss;
    const money = (n) => (n < 0 ? `A loss of ${naira(-n)}` : naira(n));
    const options = [money(d.profit), money(d.revenue), money(d.revenue - stock)];
    return new Set(options).size === 3 && {
      prompt: `On day ${d.day} your sales came to ${naira(d.revenue)}. Stock${d.spoiledLoss ? ' and waste' : ''} cost ${naira(stock)} and the stall fee was ${naira(d.stallFee)}. What was your profit?`,
      options,
      why: `Profit is what is left after every cost: ${naira(d.revenue)} − ${naira(stock)} − ${naira(d.stallFee)}.`,
    };
  },
  costpush({ days }) {
    const d = days.find((x) => x.events.includes('FUEL_SPIKE'));
    return d && {
      prompt: `On day ${d.day} the fuel price went up, and stock cost every seller more. When rising costs push up prices across a market, what is it called?`,
      options: ['Cost-push inflation', 'Demand-pull inflation', 'Deflation'],
      why: 'The push comes from costs. In demand-pull inflation, prices rise because people want to buy more than there is.',
    };
  },
  income({ days }) {
    const d = days.find((x) => x.events.includes('SALARY_DAY'));
    return d && {
      prompt: `On day ${d.day} workers had just been paid. How does a rise in income usually affect demand for goods like yours?`,
      options: ['Demand rises', 'Demand falls', 'Only supply changes'],
      why: 'With more money to spend, people buy more at every price. Goods like this are called normal goods.',
    };
  },
  demand_shift({ days }) {
    const d = days.find((x) => x.events.some((e) => EVENTS[e].concept === 'demand_shift'));
    if (!d) return null;
    const event = EVENTS[d.events.find((e) => EVENTS[e].concept === 'demand_shift')];
    return {
      prompt: `Day ${d.day} news: “${event.title}”. It changed how many people wanted to buy, whatever the price. What is this called?`,
      options: ['A shift of the demand curve', 'A movement along the demand curve', 'A change in supply'],
      why: 'Only a change in price moves you along the curve. Anything else that changes demand shifts the whole curve.',
    };
  },
  competition({ days }) {
    const d = most(days, (x) => x.stats.choseRival);
    return d && {
      prompt: `On day ${d.day}, ${d.stats.choseRival} ${d.stats.choseRival === 1 ? 'shopper' : 'shoppers'} could afford your price but bought from someone else. What is the best explanation?`,
      options: ['Another stall offered a better deal', 'They had no money', 'Your stall fee was too high'],
      why: 'Shoppers compare price and quality. When sellers compete, the better deal wins the sale.',
    };
  },
  entry({ game }) {
    const r = game.rivals.find((x) => x.joinedDay > 1);
    return r && {
      prompt: `${r.name} opened a stall on day ${r.joinedDay}. What attracts new sellers to a market?`,
      options: ['Sellers there are making good profits', 'Sellers there are making losses', 'There are too few shoppers'],
      why: 'Profits attract new sellers. More sellers then means more competition.',
    };
  },
  exit({ game }) {
    const r = game.rivals.find((x) => !x.active);
    return r && {
      prompt: `${r.name} closed down after day ${r.exitDay}. Why do sellers leave a market?`,
      options: ['They keep making losses', 'They are making too much profit', 'Their prices are the same as everyone else’s'],
      why: 'A seller who cannot cover costs for long has to leave. The sellers who stay then face less competition.',
    };
  },
  investment({ days, product }) {
    const d = days.find((x) => x.newUpgrades.length);
    if (!d) return null;
    const u = upgradesFor(product).find((x) => x.id === d.newUpgrades[0]) || UPGRADES[0];
    return {
      prompt: `On day ${d.day} you paid ${naira(u.cost)} for “${u.name}”. When has an investment like this paid for itself?`,
      options: [`When it has added ${naira(u.cost)} of extra profit`, 'On the day you buy it', `When you have sold ${naira(u.cost)} of goods`],
      why: 'Sales are not enough. Only the extra profit it brings in pays back what it cost.',
    };
  },
};

function most(days, score) {
  const best = days.reduce((a, d) => (!a || score(d) > score(a) ? d : a), null);
  return best && score(best) > 0 ? best : null;
}
const last = (days, test) => [...days].reverse().find(test);

function shuffle(rng, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// [{ concept, prompt, options: [text], right: index, why }]
export function quizFor(game) {
  const product = PRODUCTS[game.productId];
  const rng = rngFor(game.seed, 0, 55);
  const facts = { game, product, days: game.history, unit: product.unit, units: product.units };
  const missed = new Set(game.history.filter((d) => d.guess && !d.guess.right).map((d) => d.guess.concept));

  const all = shuffle(rng, Object.keys(MAKERS))
    .map((concept) => ({ concept, ...(MAKERS[concept](facts) || null) }))
    .filter((q) => q.prompt)
    .map((q) => {
      const options = shuffle(rng, q.options);
      return { ...q, options, right: options.indexOf(q.options[0]) };
    });
  // Always one sum, then up to two ideas the student guessed wrong, then the rest.
  const sum = all.find((q) => SUMS.includes(q.concept));
  const rest = all.filter((q) => q !== sum);
  const again = rest.filter((q) => missed.has(q.concept)).slice(0, 2);
  const chosen = [...again, ...rest.filter((q) => !again.includes(q))].slice(0, sum ? LENGTH - 1 : LENGTH);
  if (sum) chosen.splice(Math.min(2, chosen.length), 0, sum);
  return chosen;
}
