// Turns one market day into 1–3 short, plain-language explanations.
// Each points to one economics idea (see concepts.js).

import { EVENTS } from './events.js';

export const naira = (n) => `₦${Math.round(n).toLocaleString()}`;

// How many one shopper takes home.
export const wantsText = ({ mostEach: n, unit, units }) => (n === 1 ? `Each shopper buys just one ${unit}.` : `Each shopper buys ${n === 2 ? `1 or 2 ${units}` : `1 to ${n} ${units}`}.`);

export function explainDay(r, prev, product) {
  const out = [];
  const add = (priority, tone, concept, title, text) => out.push({ priority, tone, concept, title, text });
  const unitCost = r.unitCost;
  const b = r.business;
  const people = (n) => `${n} ${n === 1 ? 'shopper' : 'shoppers'}`;
  const units = (n) => `${n} ${n === 1 ? product.unit : product.units}`;
  const s = r.stats;
  const { cap, floor, tax } = r.rules;

  if (r.fine) {
    add(-1, 'bad', 'black_market', `You were fined ${naira(r.fine)}`,
      `An inspector came and found you selling at ${naira(r.price)}. The ${cap ? `highest price allowed was ${naira(cap)}` : `lowest price allowed was ${naira(floor)}`}.`);
  } else if (r.illegal) {
    add(0.5, 'tip', 'black_market', 'You broke the price law and were not caught',
      `No inspector came today. One comes about half the time, and the fine is ${naira(r.stallFee * 2)}. Selling against the law is called a black market.`);
  }
  if (cap && s.emptyHanded > 0) {
    add(0.6, 'tip', 'price_ceiling', `${s.emptyHanded} shoppers found the stalls they visited empty`,
      `At ${naira(cap)} or less, more people wanted to buy, but sellers brought less stock. A price limit can keep goods cheap and still leave people with nothing.`);
  }
  if (floor && r.marketUnsold > 0) {
    add(0.6, 'tip', 'price_floor', `${r.marketUnsold} ${product.units} were left across the market`,
      `Nobody could sell below ${naira(floor)}. Fewer shoppers would pay that, so the market had a surplus.`);
  }
  if (r.taxPaid) {
    add(0.7, 'tip', 'tax', `You paid ${naira(r.taxPaid)} in tax`,
      `That is ${naira(tax)} on each of ${units(r.sold)}. Other sellers paid it too. The more of it they add to their prices, the more of it shoppers pay.`);
  }
  if (r.events.includes('SUBSIDY')) {
    add(1.4, 'good', 'subsidy', 'The subsidy made stock cheaper',
      `Each ${product.unit} cost you ${naira(unitCost)}. The average price in the market was ${naira(r.marketAvgPrice)}, so part of the help reached shoppers.`);
  }

  if (b) {
    if (b.robbed) {
      if (b.stolen) {
        add(-1, 'bad', 'insurance', `Thieves took ${naira(b.stolen)}`,
          `You had no insurance, so half of today's market sales are gone. Insurance would have cost ${naira(b.offer.cost)}.`);
      } else {
        add(0.3, 'good', 'insurance', 'Thieves came, but you were insured',
          `They took ${naira(r.revenue * b.offer.share)}, and the insurance paid it all back. You paid ${naira(b.offerCost)} for that.`);
      }
    } else if (b.offer?.id === 'THIEVES') {
      add(1.2, 'tip', 'insurance', 'No thieves came today', b.deal
        ? `You paid ${naira(b.offerCost)} and needed nothing back. That is how insurance works on most days: you pay a little so that a bad day cannot ruin you.`
        : 'You took the risk and it worked out this time. A risk that turned out well was still a risk.');
    }
    if (b.savingsBack) {
      add(0.4, 'good', 'interest_rates', `Your savings earned ${naira(b.earned)}`,
        `The bank gave back ${naira(b.savingsBack)}. Interest is what the bank pays you for using your money.`);
    }
    if (s.missedQueue >= Math.max(2, s.noticedYou * 0.05)) {
      const more = b.capacities[b.helpers + 1] - b.canServe;
      add(0.8, 'tip', 'diminishing_returns', `${people(s.missedQueue)} got tired of waiting`,
        `${b.helpers ? `You and ${b.helpers} ${b.helpers === 1 ? 'helper' : 'helpers'}` : 'Alone, you'} can serve ${b.canServe} in a day. ${more
          ? `One more helper would serve ${more} more, for ${naira(b.wage)} a day.`
          : 'Your stall is full of helpers now, so a higher price is a better answer than more hands.'}`);
    } else if (b.helpers && s.boughtYou <= b.capacities[b.helpers - 1]) {
      add(1.3, 'tip', 'diminishing_returns', 'You had more helpers than you needed',
        `You served ${people(s.boughtYou)}. With one helper fewer you could still have served ${b.capacities[b.helpers - 1]}, and saved ${naira(b.wage)}.`);
    }
    if (b.ordered) {
      add(1.1, 'tip', 'opportunity_cost', `The wedding took ${units(b.ordered)}`,
        `They paid ${naira(b.offer.price)} each, and your market price was ${naira(r.price)}. ${s.missedSoldOut
          ? `Then you ran out, and ${people(s.missedSoldOut)} went without. Those lost sales are the opportunity cost.`
          : 'You still had enough for the market, so the order cost you few other sales.'}`);
    }
    if (r.bought && r.unitCost < r.wholesale) {
      add(1.4, 'good', 'scale', `Buying in bulk saved you ${naira((r.wholesale - r.unitCost) * r.bought)}`,
        `You bought ${r.bought} at ${naira(r.unitCost)} instead of ${naira(r.wholesale)} each. Bigger buyers often pay less for each one.`);
    }
    if (b.offer?.id === 'ADVERT' && b.deal) {
      add(1.2, 'tip', 'advertising', `${people(s.noticedYou)} noticed your stall`,
        `The advert cost ${naira(b.offerCost)}. ${s.missedQueue || s.missedSoldOut ? 'But some of them left without buying, because you could not serve them all.' : 'It was worth it only if the extra sales earned you more than that.'}`);
    }
    if (b.repaid) {
      add(0.4, 'tip', 'credit', `You paid the bank back ${naira(b.repaid)}`,
        `Of that, ${naira(b.interest)} was interest, the price of using the bank's money. The rest was never yours, so it is not a loss.`);
    }
  }

  if (r.priceLevel) economyToday(r, prev, add);

  if (r.price < unitCost + tax && r.sold > 0 && tax) {
    add(0, 'bad', 'margin', 'You sold below cost',
      `Each ${product.unit} cost you about ${naira(unitCost)}, plus ${naira(tax)} tax, but you sold it for ${naira(r.price)}. Every sale made you poorer.`);
  } else if (r.price < unitCost) {
    add(0, 'bad', 'margin', 'You sold below cost',
      `Each ${product.unit} cost you about ${naira(unitCost)} but you sold it for ${naira(r.price)}. Every sale made you poorer.`);
  }

  if (s.missedSoldOut >= Math.max(3, s.noticedYou * 0.08) && r.stockStart > 0) {
    add(1, 'tip', 'shortage', `Sold out! ${s.missedSoldOut} more shoppers wanted yours`,
      `You ran out ${r.soldOutAt !== null ? `about ${Math.round(r.soldOutAt * 100)}% of the way through the day` : 'early'}. Demand was bigger than your supply. ${cap ? 'You could not charge more by law, so the only answer was more stock.' : 'Buy more stock, or charge more: in a shortage, buyers will pay it.'}`);
  } else if (r.stockStart === 0) {
    add(0, 'bad', 'fixed_costs', 'You had nothing to sell',
      `With no stock you made no sales, but the ${naira(r.stallFee)} stall fee still had to be paid.`);
  }

  if (r.spoiled > 0 && r.spoiled >= r.stockStart * 0.15) {
    add(2, 'bad', 'surplus', `${r.spoiled} ${product.units} went to waste`,
      `You bought more than people wanted at your price, and the leftovers spoiled: ${naira(r.spoiledLoss)} thrown away. That is a surplus. ${floor && r.price <= floor ? 'You could not lower your price by law, so the only answer was less stock.' : 'Buy less, or lower your price to sell more.'}`);
  } else if (!product.perishable && r.carried >= Math.max(3, r.stockStart * 0.4)) {
    add(3, 'tip', 'surplus', `${r.carried} ${product.units} left unsold`,
      `They don't spoil, but your cash is tied up in them. That is a surplus.`);
  }

  if (s.noticedYou > 0 && s.tooExpensive >= s.noticedYou * 0.35) {
    add(2, 'tip', 'demand', `${s.tooExpensive} shoppers said "too expensive"`,
      `They looked at your stall but ${naira(r.price)} was more than they would pay. A lower price would reach more of them, but you would earn less on each sale.`);
  }

  const cheapest = [...r.rivals].sort((a, b) => a.price - b.price)[0];
  if (cheapest && s.choseRival >= Math.max(3, s.noticedYou * 0.25) && cheapest.price < r.price) {
    add(3, 'tip', 'competition', `${s.choseRival} shoppers chose a rival`,
      `They could afford you but found a better deal. ${cheapest.name} was selling at ${naira(cheapest.price)}.`);
  }

  if (r.wholesale >= r.prevWholesale * 1.1) {
    add(2, 'tip', 'costpush', 'Stock got more expensive',
      `Stock cost ${naira(r.wholesale)} today, up from ${naira(r.prevWholesale)}. Every seller faces the same rise, so market prices go up too.`);
  }

  const demandEvent = r.events.map((id) => EVENTS[id]).find((e) => e.kind === 'demand');
  if (demandEvent && demandEvent.concept !== 'elasticity' && s.missedSoldOut === 0 && r.spoiled === 0) {
    add(4, 'good', demandEvent.concept, `You handled the ${demandEvent.title.toLowerCase()} well`,
      `${demandEvent.effect} You matched your stock to it.`);
  }

  if (r.newEntrantToday) {
    add(4, 'tip', 'entry', 'A new seller joined the market',
      'Profits here attracted a newcomer. Expect more competition for shoppers.');
  }

  const margin = r.price - unitCost - tax;
  const fees = r.stallFee + (b ? b.wages + b.offerCost : 0);
  if (r.profit < 0 && margin > 0 && !r.fine && !b?.stolen && r.sold > 0) {
    add(3, 'bad', 'fixed_costs', 'Not enough sales to cover your stall fee',
      `You earned ${naira(margin)} per ${product.unit}, but needed to sell about ${Math.ceil(fees / margin)} just to pay ${fees > r.stallFee ? `the ${naira(fees)} of fees and wages` : `the ${naira(r.stallFee)} fee`}. You sold ${r.sold}.`);
  }

  if (r.newUpgrades.length) {
    add(5, 'tip', 'investment', 'You invested in your stall',
      'That money is gone today, but the upgrade keeps working for the rest of the game. Watch whether it pays for itself.');
  }

  if (r.profit > 0) {
    add(r.profit > r.stallFee * 1.5 ? 1.5 : 6, 'good', 'profit', `Profit of ${naira(r.profit)}`,
      `You sold ${r.sold} ${r.sold === 1 ? product.unit : product.units} at ${naira(r.price)}. After paying for that stock${r.spoiled ? ', the waste' : ''}${r.taxPaid ? ', the tax' : ''}${b?.wages ? ', wages' : ''} and the stall fee, this is what you kept.`);
  }

  out.sort((a, b) => a.priority - b.priority);
  const seen = new Set();
  return out.filter((i) => (seen.has(i.concept) ? false : seen.add(i.concept))).slice(0, 3);
}

// Week 4: what today's news about the economy did to this market.
function economyToday(r, prev, add) {
  const crowd = prev ? `${r.shoppers} shoppers came, and ${prev.shoppers} the day before.` : `${r.shoppers} shoppers came.`;
  const rise = Math.round((r.priceLevel - 1) * 100);
  const tell = (concept, title, text, tone = 'tip') => add(0.6, tone, concept, title, text);
  switch (r.events[0]) {
    case 'GROWTH': return tell('growth', 'A growing economy is good for sellers', `${crowd} When a country produces more, more people have wages to spend.`, 'good');
    case 'INFLATION': return tell('inflation', rise > 0 ? `Prices here are ${rise}% higher than on day 1` : 'Costs are rising faster than prices', rise > 0
      ? `Your ${naira(r.cashEnd)} now buys about what ${naira(r.cashEnd / r.priceLevel)} bought on day 1. That is how inflation shrinks the value of money.`
      : `Stock cost ${naira(r.wholesale)}. Sellers have not passed it all on yet, so they are earning less on each sale.`);
    case 'WEAK_NAIRA': return tell('exchange_rate', 'A weaker naira made your stock dearer', `Stock cost ${naira(r.wholesale)}, and ${naira(r.prevWholesale)} before. Part of what you sell comes from abroad, so it is paid for in dollars.`);
    case 'RATE_RISE': return tell('interest_rates', 'Higher interest rates cooled the market', `${crowd} When saving pays more, some people save instead of spending. That is how a central bank slows inflation.`);
    case 'LAYOFFS': return tell('unemployment', 'Job losses reached your stall', `${crowd} ${r.stats.tooExpensive} of those who saw your stall found ${naira(r.price)} too expensive. Without wages, people spend less.`);
    case 'PUBLIC_WORKS': return tell('fiscal_policy', 'Government spending reached your stall', `${crowd} The road workers spend their wages here, so money spent on a road helps traders too.`, 'good');
    case 'IMPORTS': return tell('trade', 'Trade made your stock cheaper', `Stock cost ${naira(r.wholesale)}, and ${naira(r.prevWholesale)} before. The other sellers pay less too, so shoppers may soon see lower prices.`, 'good');
    default:
  }
}

// One tip for the morning, based on today's news and yesterday's result.
export function morningTip(state, product) {
  const t = state.today;
  const last = state.history[state.history.length - 1];
  const kinds = t.conditions;

  const { cap, floor, tax } = kinds.rules || {};
  if (cap) return `Nobody may charge more than ₦${cap.toLocaleString()}. Lots of shoppers will want to buy at that price, so think about how much to bring.`;
  if (floor) return `Nobody may charge less than ₦${floor.toLocaleString()}. Fewer shoppers will pay that much, so be careful how much you buy.`;
  if (tax) return `You owe ₦${tax.toLocaleString()} tax on each ${product.unit} you sell. Add it to your price and you may lose buyers. Keep your price and you earn less.`;
  if (t.conditions.events.includes('SUBSTITUTE')) return 'Shoppers can easily buy elsewhere today. Even a small price rise may lose a lot of them.';
  if (t.conditions.events.includes('FEW_CHOICES')) return 'Shoppers have few choices today. A higher price will lose fewer of them than usual.';

  const { business } = t;
  switch (business && t.news[0]?.id) {
    case 'HELPERS': return `Alone you can serve ${business.capacities[0]} shoppers. One helper makes that ${business.capacities[1]}, for ₦${business.wage.toLocaleString()} a day. Hire only if you expect that many buyers.`;
    case 'LOAN': return 'Borrow only if you have a use for the money. Would more cash help you buy more stock, and could you sell it?';
    case 'BULK_PRICE': return `Buy ${business.bulk.min} or more and each one costs less. But that only helps if you have enough hands to sell them.`;
    case 'BIG_ORDER': return 'If you say yes, bring extra stock for the order. If you cannot, think about what those goods would earn in the market.';
    case 'THIEVES': return 'Thieves come on about one day in four. Can you afford to lose half of today\'s sales?';
    case 'GROWTH': return 'More people are earning. Think about bringing more stock, or charging a little more.';
    case 'INFLATION': return 'Your costs are up, but shoppers have more money too. If you keep your old price, you earn less on each sale.';
    case 'WEAK_NAIRA': return 'Your stock costs more, but shoppers did not get richer. You may have to choose between fewer sales and a smaller profit on each one.';
    case 'RATE_RISE': return 'Saved money is safe and earns interest, but you cannot use it for stock. Keep enough cash to trade with.';
    case 'LAYOFFS': return 'Shoppers have less money. A lower price or less stock may help you through.';
    case 'PUBLIC_WORKS': return 'Workers have wages again. Expect more shoppers than yesterday, and be ready with stock.';
    case 'IMPORTS': return 'Stock is cheaper for everyone, so the other sellers may cut their prices. Will you?';
    case 'ADVERT': return 'An advert brings more shoppers. Make sure you have the stock and the hands to serve them.';
    default:
  }

  if (t.day === 1) {
    return `Stock costs ₦${t.wholesale.toLocaleString()} per ${product.unit} today. Look at your rivals' prices, pick yours, and buy enough to sell. ${wantsText(product)} Remember the ₦${product.stallFee.toLocaleString()} stall fee!`;
  }
  if (kinds.wholesaleMult >= 1.1) return 'Stock costs more today. Your rivals will raise their prices; you probably should too.';
  if (kinds.wholesaleMult <= 0.9) return 'Stock is cheap today. A good day to keep prices competitive and win shoppers.';
  if (kinds.shopperMult >= 1.3) return 'A big crowd is expected. Make sure you have enough stock!';
  if (kinds.shopperMult <= 0.8) return `Fewer shoppers expected today. Buy less stock so ${product.perishable ? 'you are not left with waste' : 'your cash is not tied up in unsold chargers'}.`;
  if (kinds.wtpMult > 1.1) return 'Shoppers have more money today. They will accept a higher price.';
  if (t.upcoming.length) return `Look ahead: ${t.upcoming[0].title.toLowerCase()} ${t.upcoming[0].inDays === 1 ? 'tomorrow' : `in ${t.upcoming[0].inDays} days`}.`;
  if (last) {
    if (last.stats.missedSoldOut > 2) return 'Yesterday you sold out early. Try buying more, or raising your price a little.';
    if (last.spoiled > last.stockStart * 0.2) return 'Yesterday a lot of stock went to waste. Buy less, or lower your price.';
    if (last.stats.tooExpensive > last.stats.noticedYou * 0.4) return 'Many shoppers found you too expensive yesterday. Try a slightly lower price.';
  }
  return 'Try changing one thing at a time (price or stock) so you can see what it does.';
}
