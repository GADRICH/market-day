// The check at the end: up to five exam-style questions about things that
// happened in this student's own game. The same game always gives the same
// questions, so the server can mark the answers itself (see replay.js).

import { PRODUCTS, UPGRADES, upgradesFor } from './products.js';
import { EVENTS } from './events.js';
import { rngFor } from './rng.js';
import { naira } from './insights.js';

const LENGTH = 5;
const SUMS = ['margin', 'fixed_costs', 'profit'];

// Week 3 days with other costs or income don't fit the simple sums.
const isBulk = (d) => d.unitCost !== undefined && d.unitCost < d.wholesale;
const hasExtras = (b) => !!b && !!(b.wages || b.offerCost || b.ordered || b.stolen || b.repaid || b.savingsBack);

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
    const d = most(days, (x) => (x.unsold >= x.stockStart * 0.15 && !x.rules?.floor ? x.unsold : 0));
    return d && {
      prompt: `On day ${d.day} you had ${d.stockStart} ${units} and sold ${d.sold}. Which change would most likely have left you with fewer unsold?`,
      options: ['Charging a lower price', 'Charging a higher price', 'Buying more stock'],
      why: 'Unsold goods are a surplus. A lower price brings in more buyers and clears it.',
    };
  },
  margin({ days, unit }) {
    const d = days.find((x) => x.price > x.wholesale && x.sold > 0 && !x.taxPaid && !isBulk(x));
    return d && {
      prompt: `On day ${d.day} each ${unit} cost ${naira(d.wholesale)} and you sold it for ${naira(d.price)}. What was your profit on each one, before the stall fee?`,
      options: [naira(d.price - d.wholesale), naira(d.price), naira(d.price + d.wholesale)],
      why: `Take the cost from the price: ${naira(d.price)} − ${naira(d.wholesale)} = ${naira(d.price - d.wholesale)}. This is called the margin.`,
    };
  },
  fixed_costs({ days, units }) {
    const d = last(days, (x) => x.price > x.wholesale && !x.rules?.tax && !isBulk(x));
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
    const d = most(days, (x) => (x.taxPaid || x.fine || hasExtras(x.business) ? 0 : x.revenue));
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

// Only asked in Week 2, so that Week 1 games keep the questions they always had.
const on = (days, id) => days.find((d) => d.events.includes(id));
const POLICY_MAKERS = {
  elasticity({ days }) {
    const elastic = on(days, 'SUBSTITUTE');
    const d = elastic || on(days, 'FEW_CHOICES');
    if (!d) return null;
    return elastic ? {
      prompt: `On day ${d.day} shoppers could easily buy something similar nearby. If a 10% price rise makes sales fall by 25%, what do we call that demand?`,
      options: ['Elastic', 'Inelastic', 'Fixed'],
      why: 'Sales fall by a bigger share than the price rises, so demand is elastic. Having other choices makes demand more elastic.',
    } : {
      prompt: `On day ${d.day} shoppers had nowhere else to go. If a 10% price rise makes sales fall by only 3%, what do we call that demand?`,
      options: ['Inelastic', 'Elastic', 'Fixed'],
      why: 'Sales fall by a smaller share than the price rises, so demand is inelastic. Having few other choices makes demand less elastic.',
    };
  },
  price_ceiling({ days }) {
    const d = on(days, 'PRICE_CAP');
    return d && {
      prompt: `On day ${d.day} the government set a highest price of ${naira(d.rules.cap)}. What happens when a highest price is below the normal market price?`,
      options: ['A shortage', 'A surplus', 'Nothing changes'],
      why: 'More people want to buy at the low price, but sellers bring less. A highest price set by law is called a price ceiling.',
    };
  },
  price_floor({ days }) {
    const d = on(days, 'PRICE_FLOOR');
    return d && {
      prompt: `On day ${d.day} nobody could charge less than ${naira(d.rules.floor)}. What happens when a lowest price is above the normal market price?`,
      options: ['A surplus', 'A shortage', 'More people buy'],
      why: 'Fewer people buy at the high price, but sellers bring more. A lowest price set by law is called a price floor. A minimum wage is another example.',
    };
  },
  black_market({ days }) {
    const d = days.find((x) => (x.ideas || []).includes('black_market'));
    return d && {
      prompt: `On day ${d.day} a seller broke the price limit. Why do black markets often appear when the government holds a price down?`,
      options: ['Some buyers will pay more than the limit', 'Sellers have too much stock', 'Everyone can buy at the legal price'],
      why: 'The limit causes a shortage. Buyers who miss out will pay more, and some sellers take the risk to earn it.',
    };
  },
  tax({ days, units }) {
    const d = days.find((x) => x.taxPaid);
    return d && {
      prompt: `On day ${d.day} you paid ${naira(d.rules.tax)} tax on each of your ${d.sold} ${units}. When sellers must pay a tax on each sale, who usually ends up paying for it?`,
      options: ['Buyers and sellers share it', 'Only the sellers', 'Only the government'],
      why: 'Sellers raise prices to pass some of it on, but they lose buyers if they pass on too much. So both sides pay a part.',
    };
  },
  subsidy({ days }) {
    const d = on(days, 'SUBSIDY');
    return d && {
      prompt: `On day ${d.day} the government paid part of the cost of your stock. What does a subsidy usually do to a market?`,
      options: ['Price falls and more is sold', 'Price rises and less is sold', 'Price rises and more is sold'],
      why: 'Lower costs let sellers bring more and charge less. Taxes pay for it.',
    };
  },
};

// Only asked in Week 3.
const BUSINESS_MAKERS = {
  diminishing_returns({ days, units }) {
    const d = on(days, 'HELPERS');
    if (!d) return null;
    const c = d.business.capacities;
    return {
      prompt: `Your first helper let you serve ${c[1] - c[0]} more shoppers a day. The second added ${c[2] - c[1]}, and the third only ${c[3] - c[2]}. What is this called?`,
      options: ['Diminishing returns', 'Economies of scale', 'Demand-pull inflation'],
      why: `Each extra helper shares the same small stall, so each one adds fewer ${units} than the one before.`,
    };
  },
  credit({ days }) {
    const d = on(days, 'LOAN');
    if (!d) return null;
    const { amount, owed } = d.business.offer;
    const rate = Math.round((100 * (owed - amount)) / amount);
    return {
      prompt: `On day ${d.day} the bank offered ${naira(amount)}, to be paid back as ${naira(owed)}. What was the interest rate?`,
      options: [`${rate}%`, `${100 + rate}%`, '50%'],
      why: `The interest is ${naira(owed)} − ${naira(amount)} = ${naira(owed - amount)}. As a share of ${naira(amount)}, that is ${rate}%.`,
    };
  },
  scale({ days, unit }) {
    const d = on(days, 'BULK_PRICE');
    return d && {
      prompt: `If you bought at least ${d.business.bulk.min}, each ${unit} cost ${naira(d.business.bulk.price)} instead of ${naira(d.wholesale)}. What do we call it when each unit costs less because a business is bigger?`,
      options: ['Economies of scale', 'Diminishing returns', 'A subsidy'],
      why: 'Buying or making more at once can lower the cost of each unit. That helps big businesses charge less.',
    };
  },
  opportunity_cost({ days, units }) {
    const d = on(days, 'BIG_ORDER');
    return d && {
      prompt: `On day ${d.day} a wedding wanted ${d.business.offer.units} ${units}. If selling to them meant running out in the market, what was the opportunity cost of the order?`,
      options: ['The market sales you gave up', 'The money the wedding paid', 'The stall fee'],
      why: 'Opportunity cost is the best thing you give up when you choose. Here it is what those goods would have earned in the market.',
    };
  },
  insurance({ days }) {
    const d = on(days, 'THIEVES');
    return d && {
      prompt: `On day ${d.day} insurance cost ${naira(d.business.offer.cost)}. Most days nothing is stolen, so why do businesses pay for it?`,
      options: ['To avoid a big loss they could not afford', 'To make more profit every day', 'To stop thieves from coming'],
      why: 'Insurance swaps a big possible loss for a small sure cost. It does not stop bad things happening. It pays you back when they do.',
    };
  },
  advertising({ days }) {
    const d = on(days, 'ADVERT');
    return d && {
      prompt: `On day ${d.day} a radio advert cost ${naira(d.business.offer.cost)}. When is an advert worth paying for?`,
      options: ['When it adds more profit than it costs', 'Whenever more people see your stall', 'Whenever sales go up'],
      why: 'More sales are not enough. The extra profit from them has to be bigger than the cost of the advert.',
    };
  },
};

// Only asked in Week 4.
const ECONOMY_MAKERS = {
  growth({ days }) {
    const d = on(days, 'GROWTH');
    return d && {
      prompt: `On day ${d.day} the economy was growing. Growth is measured with GDP. What does GDP add up?`,
      options: ['The value of everything the country produces', 'All the money in the banks', 'Everything the government spends'],
      why: 'GDP stands for gross domestic product. It is the value of all the goods and services a country produces, usually in one year.',
    };
  },
  inflation({ days }) {
    const first = days[0];
    const d = on(days, 'INFLATION') && [...days].reverse().find((x) => x.marketAvgPrice >= first.marketAvgPrice * 1.06);
    if (!d) {
      return on(days, 'INFLATION') && {
        prompt: 'Prices rise by 10% in a year, but your savings stay the same. What has happened to your savings?',
        options: ['They buy less than before', 'They buy more than before', 'They buy the same as before'],
        why: 'The number of naira is the same, but each naira buys less. That is what inflation does to money.',
      };
    }
    const rate = Math.round((100 * (d.marketAvgPrice - first.marketAvgPrice)) / first.marketAvgPrice);
    return {
      prompt: `The average price in your market was ${naira(first.marketAvgPrice)} on day 1 and ${naira(d.marketAvgPrice)} on day ${d.day}. By about how much did prices rise?`,
      options: [`${rate}%`, `${100 + rate}%`, `${rate * 3}%`],
      why: `The rise is ${naira(d.marketAvgPrice - first.marketAvgPrice)}. As a share of ${naira(first.marketAvgPrice)}, that is about ${rate}%. This is how inflation is worked out.`,
    };
  },
  exchange_rate({ days }) {
    const d = on(days, 'WEAK_NAIRA');
    return d && {
      prompt: `On day ${d.day} the naira lost value against the dollar. What usually happens next?`,
      options: ['Goods from abroad cost more in naira', 'Goods from abroad cost less in naira', 'Goods from abroad cost the same in naira'],
      why: 'Each dollar now costs more naira, so anything priced in dollars costs more here.',
    };
  },
  interest_rates({ days }) {
    const d = on(days, 'RATE_RISE');
    return d && {
      prompt: `On day ${d.day} the central bank raised interest rates. Why does a central bank do this?`,
      options: ['To slow down inflation', 'To make people spend more', 'To raise money for the government'],
      why: 'Higher rates make people save more and borrow less. With less spending, prices rise more slowly.',
    };
  },
  unemployment({ days }) {
    const d = on(days, 'LAYOFFS');
    return d && {
      prompt: `On day ${d.day} a factory closed and workers lost their jobs. Why can this hurt traders who never worked with the factory?`,
      options: ['People without wages spend less', 'Traders must pay the workers', 'Stock becomes more expensive'],
      why: 'One person’s spending is another person’s income. When many people lose wages, demand falls for everyone who sells to them.',
    };
  },
  fiscal_policy({ days }) {
    const d = on(days, 'PUBLIC_WORKS');
    return d && {
      prompt: `On day ${d.day} the government paid workers to build a road. How can this help an economy with many people out of work?`,
      options: ['Workers spend their wages, so demand rises', 'It makes imported goods cheaper', 'It makes people save more'],
      why: 'The workers’ wages become spending in shops and markets. That helps other people keep or find jobs too.',
    };
  },
  trade({ days }) {
    const d = on(days, 'IMPORTS');
    return d && {
      prompt: `On day ${d.day} cheaper supplies came in from another country. Who is most likely to lose from this trade?`,
      options: ['Local makers of the same supplies', 'Sellers who buy the supplies', 'Shoppers who want lower prices'],
      why: 'Buyers gain from lower prices, but local makers now face a cheaper rival. Most trade helps a country overall, but not every person in it.',
    };
  },
};
const NEW_MAKERS = { 2: POLICY_MAKERS, 3: BUSINESS_MAKERS, 4: ECONOMY_MAKERS };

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

  const fresh = NEW_MAKERS[game.week] || {}; // this week's ideas come before the older ones
  const makers = { ...MAKERS, ...fresh };
  const all = shuffle(rng, Object.keys(makers))
    .map((concept) => ({ concept, ...(makers[concept](facts) || null) }))
    .filter((q) => q.prompt)
    .map((q) => {
      const options = shuffle(rng, q.options);
      return { ...q, options, right: options.indexOf(q.options[0]) };
    });
  // Always one sum, then up to two ideas the student guessed wrong, then the rest.
  const sum = all.find((q) => SUMS.includes(q.concept));
  const rest = all.filter((q) => q !== sum);
  const again = rest.filter((q) => missed.has(q.concept)).slice(0, 2);
  const others = rest.filter((q) => !again.includes(q));
  const isNew = (q) => q.concept in fresh;
  const chosen = [...again, ...others.filter(isNew), ...others.filter((q) => !isNew(q))].slice(0, sum ? LENGTH - 1 : LENGTH);
  if (sum) chosen.splice(Math.min(2, chosen.length), 0, sum);
  return chosen;
}
