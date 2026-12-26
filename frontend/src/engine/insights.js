// Turns one market day into 1–3 short, plain-language explanations.
// Each points to one economics idea (see concepts.js).

import { EVENTS } from './events.js';

export const naira = (n) => `₦${Math.round(n).toLocaleString()}`;

export function explainDay(r, prev, product) {
  const out = [];
  const add = (priority, tone, concept, title, text) => out.push({ priority, tone, concept, title, text });
  const unitCost = r.wholesale;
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
      `That is ${naira(tax)} on each of ${r.sold} sales. Other sellers paid it too. The more of it they add to their prices, the more of it shoppers pay.`);
  }
  if (r.events.includes('SUBSIDY')) {
    add(1.4, 'good', 'subsidy', 'The subsidy made stock cheaper',
      `Each ${product.unit} cost you ${naira(unitCost)}. The average price in the market was ${naira(r.marketAvgPrice)}, so part of the help reached shoppers.`);
  }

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
      `They will keep until tomorrow, but your cash is tied up in them. That is a surplus.`);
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
  if (r.profit < 0 && margin > 0 && !r.fine && r.sold > 0) {
    add(3, 'bad', 'fixed_costs', 'Not enough sales to cover your stall fee',
      `You earned ${naira(margin)} per ${product.unit}, but needed to sell about ${Math.ceil(r.stallFee / margin)} just to pay the ${naira(r.stallFee)} fee. You sold ${r.sold}.`);
  }

  if (r.newUpgrades.length) {
    add(5, 'tip', 'investment', 'You invested in your stall',
      'That money is gone today, but the upgrade keeps working for the rest of the game. Watch whether it pays for itself.');
  }

  if (r.profit > 0) {
    add(r.profit > r.stallFee * 1.5 ? 1.5 : 6, 'good', 'profit', `Profit of ${naira(r.profit)}`,
      `You sold ${r.sold} ${r.sold === 1 ? product.unit : product.units} at ${naira(r.price)}. After paying for that stock${r.spoiled ? ', the waste' : ''}${r.taxPaid ? ', the tax' : ''} and the stall fee, this is what you kept.`);
  }

  out.sort((a, b) => a.priority - b.priority);
  const seen = new Set();
  return out.filter((i) => (seen.has(i.concept) ? false : seen.add(i.concept))).slice(0, 3);
}

// One tip for the morning, based on today's news and yesterday's result.
export function morningTip(state, product) {
  const t = state.today;
  const last = state.history[state.history.length - 1];
  const kinds = t.conditions;

  const { cap, floor, tax } = kinds.rules || {};
  if (cap) return `Nobody may charge more than ₦${cap.toLocaleString()}. Lots of shoppers will want to buy at that price, so think about how much to bring.`;
  if (floor) return `Nobody may charge less than ₦${floor.toLocaleString()}. Fewer shoppers will pay that much, so be careful how much you buy.`;
  if (tax) return `You owe ₦${tax.toLocaleString()} tax on each sale. Add it to your price and you may lose buyers. Keep your price and you earn less.`;
  if (t.conditions.events.includes('SUBSTITUTE')) return 'Shoppers can easily buy elsewhere today. Even a small price rise may lose a lot of them.';
  if (t.conditions.events.includes('FEW_CHOICES')) return 'Shoppers have few choices today. A higher price will lose fewer of them than usual.';

  if (t.day === 1) {
    return `Stock costs ₦${t.wholesale.toLocaleString()} per ${product.unit} today. Look at your rivals' prices, pick yours, and buy enough to sell. Remember the ₦${product.stallFee.toLocaleString()} stall fee!`;
  }
  if (kinds.wholesaleMult >= 1.1) return 'Stock costs more today. Your rivals will raise their prices; you probably should too.';
  if (kinds.wholesaleMult <= 0.9) return 'Stock is cheap today. A good day to keep prices competitive and win shoppers.';
  if (kinds.shopperMult >= 1.3) return 'A big crowd is expected. Make sure you have enough stock!';
  if (kinds.shopperMult <= 0.8) return 'Fewer shoppers expected today. Buy less stock so you are not left with waste.';
  if (kinds.wtpMult > 1.1) return 'Shoppers have more money today. They will accept a higher price.';
  if (t.upcoming.length) return `Look ahead: ${t.upcoming[0].title.toLowerCase()} ${t.upcoming[0].inDays === 1 ? 'tomorrow' : `in ${t.upcoming[0].inDays} days`}.`;
  if (last) {
    if (last.stats.missedSoldOut > 5) return 'Yesterday you sold out early. Try buying more, or raising your price a little.';
    if (last.spoiled > last.stockStart * 0.2) return 'Yesterday a lot of stock went to waste. Buy less, or lower your price.';
    if (last.stats.tooExpensive > last.stats.noticedYou * 0.4) return 'Many shoppers found you too expensive yesterday. Try a slightly lower price.';
  }
  return 'Try changing one thing at a time (price or stock) so you can see what it does.';
}
