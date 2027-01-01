// The market simulation. Pure functions: state in, new state out.
//
// One game = GAME_DAYS market days. Each day has two halves:
//   startDay(state)          — morning: news, today's stock price, rivals post prices
//   runDay(state, decision)  — the market opens: shoppers arrive one by one
//
// How shoppers decide (this is where the economics comes from):
//   • Every shopper has their own budget: the most they would pay (willingness to pay).
//     Budgets vary from person to person, so a lower price always reaches more people.
//     Add those people up and you get a real demand curve.
//   • Every shopper also wants a certain number: up to 4 packs of puff-puff, 2 bottles
//     of zobo or 1 charger. If the stall has fewer left, they take what there is.
//   • A shopper only notices some stalls (markets are busy!). Among the stalls they
//     notice that still have stock, they pick the best deal: value = budget × quality − price.
//   • If even the best deal costs more than they would pay, they walk away.
//   • Stock is limited, so early shoppers can empty a stall and later ones miss out.

import { rngFor, normal, pick, shuffle } from './rng.js';
import { PRODUCTS, GAME_DAYS, GAME_VERSION, UPGRADES, WEEKS, roundPrice, usualDemand, upgradeCost as costOf } from './products.js';
import { buildSchedule, conditionsFor, upcomingNews, EVENTS } from './events.js';
import { STARTING_RIVALS, NEWCOMERS, newRival, planRival, NO_RULES } from './rivals.js';
import { businessToday, cashToSpend, unitCostOf, MAX_HELPERS } from './business.js';
import { explainDay } from './insights.js';
import { awardBadges } from './badges.js';

const BASE_NOTICE = 0.55;
const SIGNBOARD_NOTICE = 0.7;
const ADVERT_NOTICE = 0.2;
const QUALITY_BOOST = 1.08;

function wholesaleStep(product) {
  return product.wholesale >= 200 ? 10 : 1;
}

export function newGame(productId, seed = Math.floor(Math.random() * 1e9), week = 1) {
  const product = PRODUCTS[productId];
  if (!product) throw new Error(`Unknown product: ${productId}`);
  if (!WEEKS[week]) throw new Error(`Unknown week: ${week}`);
  return {
    version: GAME_VERSION,
    seed,
    productId,
    week,
    day: 1,
    days: GAME_DAYS,
    startCash: WEEKS[week].startCash,
    cash: WEEKS[week].startCash,
    stock: 0,
    stockAvgCost: 0,
    upgrades: [],
    rivals: STARTING_RIVALS.map((r) => newRival(r, product)),
    lastPrices: [],
    pendingEntrant: null,
    schedule: buildSchedule(seed, productId, week),
    history: [],
    badges: [],
    over: false,
    bust: false,
    today: null,
  };
}

// ── Morning ───────────────────────────────────────────────────────────────────
export function startDay(state) {
  if (state.over) return state;
  const product = PRODUCTS[state.productId];
  const rng = rngFor(state.seed, state.day, 2);
  const conditions = conditionsFor(state.schedule, state.day, product);

  const step = wholesaleStep(product);
  const wholesale = Math.max(
    step,
    Math.round((product.wholesale * conditions.wholesaleMult * (0.96 + rng() * 0.08)) / step) * step,
  );

  // New seller arrives?
  let rivals = state.rivals.map((r) => ({ ...r }));
  const marketNews = [];
  if (state.pendingEntrant) {
    const def = NEWCOMERS.find((n) => n.id === state.pendingEntrant);
    if (def) {
      rivals.push({ ...newRival(def, product), joinedDay: state.day });
      marketNews.push({
        title: `${def.name} opens a new stall`,
        text: `${def.name} saw traders making good money here and decided to join the market. More sellers means more competition.`,
        concept: 'entry',
      });
    }
  }
  for (const r of rivals) {
    if (!r.active && r.exitDay === state.day - 1) {
      marketNews.push({
        title: `${r.name} has closed down`,
        text: `After several days of losses, ${r.name} could not keep paying for stock and the stall fee, and left the market.`,
        concept: 'exit',
      });
    }
  }

  const active = rivals.filter((r) => r.active);
  const expectedDemand = usualDemand(product) * conditions.shopperMult;
  const plans = {};
  const news = conditions.events.map((id) => ({ ...EVENTS[id], startsToday: !state.schedule[state.day - 1]?.events.includes(id) }));

  // The second day of a price limit: one seller starts to break it.
  const { rules } = conditions;
  const breaker = rules.cap && !news.some((n) => n.startsToday)
    ? active.find((r) => r.style === 'follower') || active[active.length - 1] : null;
  for (const r of active) {
    const others = state.lastPrices.filter((p) => p.id !== r.id).map((p) => p.price);
    plans[r.id] = planRival(r, {
      product,
      wholesale,
      othersYesterday: others,
      expectedDemand,
      sellerCount: active.length + 1,
      rng,
      rules,
      sellsAbove: r === breaker,
    });
  }
  if (breaker) {
    marketNews.push({
      title: `${breaker.name} is breaking the price limit`,
      text: `${breaker.name} is quietly charging ₦${plans[breaker.id].price.toLocaleString()}. An inspector may come today.`,
      concept: 'black_market',
    });
  }

  return {
    ...state,
    rivals,
    today: {
      day: state.day,
      weather: conditions.weather,
      conditions,
      wholesale,
      prevWholesale: state.history.length ? state.history[state.history.length - 1].wholesale : product.wholesale,
      plans,
      news,
      ...(state.week >= 3 && { business: businessToday(state, product, wholesale) }),
      marketNews,
      upcoming: upcomingNews(state.schedule, state.day, state.days),
      crowd: crowdLabel(conditions.shopperMult),
    },
  };
}

function crowdLabel(mult) {
  if (mult >= 1.35) return { label: 'Very busy' };
  if (mult >= 1.08) return { label: 'Busy' };
  if (mult >= 0.85) return { label: 'Normal' };
  return { label: 'Quiet' };
}

// Is this price against today's law?
export function isIllegal(price, { cap, floor }) {
  return (!!cap && price > cap) || (!!floor && price < floor);
}
export const fineFor = (product) => product.stallFee * 2;

// How much a decision costs before the market opens.
export function decisionCost(state, decision) {
  const upgradeCost = (decision.upgrades || [])
    .filter((id) => !state.upgrades.includes(id))
    .reduce((sum, id) => sum + costOf(id, PRODUCTS[state.productId]), 0);
  const stockCost = Math.max(0, decision.buy | 0) * state.today.wholesale;
  return { upgradeCost, stockCost, total: upgradeCost + stockCost };
}

// `deal`: whether the student says yes to today's offer (Week 3).
export function maxAffordable(state, upgradeIds = [], deal = false) {
  const { upgradeCost } = decisionCost(state, { buy: 0, upgrades: upgradeIds });
  return stockFor(state.today, cashToSpend(state, deal) - upgradeCost);
}
function stockFor(today, cash) {
  const { bulk } = today.business || {};
  if (bulk && cash >= bulk.min * bulk.price) return Math.floor(cash / bulk.price);
  return Math.max(0, Math.floor(cash / today.wholesale));
}

// ── The market opens ─────────────────────────────────────────────────────────
export function runDay(state, decision) {
  if (state.over || !state.today) throw new Error('Call startDay() first');
  const product = PRODUCTS[state.productId];
  const today = state.today;
  const rng = rngFor(state.seed, state.day, 1);

  // Week 3: helpers, and the yes-or-no offer of the day.
  const { business } = today;
  const helpers = business?.capacities ? Math.max(0, Math.min(MAX_HELPERS, Math.floor(decision.helpers) || 0)) : 0;
  const deal = !!(decision.deal && business?.offer && cashToSpend(state, true) >= 0);
  const offer = deal ? business.offer : null; // only if they said yes
  const budgetToday = cashToSpend(state, deal);

  // Validate the decision against what the player can afford.
  // Upgrades the player cannot afford are skipped.
  const newUpgrades = [];
  let upgradeCost = 0;
  for (const id of decision.upgrades || []) {
    const valid = !state.upgrades.includes(id) && !newUpgrades.includes(id) && UPGRADES.some((u) => u.id === id);
    if (valid && upgradeCost + costOf(id, product) <= budgetToday) {
      newUpgrades.push(id);
      upgradeCost += costOf(id, product);
    }
  }
  const upgrades = [...state.upgrades, ...newUpgrades];
  const price = Math.min(product.maxPrice, roundPrice(Number(decision.price) || product.priceStep, product));
  const buy = Math.max(0, Math.min(Math.floor(decision.buy) || 0, stockFor(today, budgetToday - upgradeCost)));
  const unitCost = unitCostOf(today, buy);
  const purchases = buy * unitCost;

  const stockStart = state.stock + buy;
  const avgCost = stockStart > 0 ? (state.stock * state.stockAvgCost + purchases) / stockStart : 0;

  // A big order leaves before the market opens.
  const ordered = offer?.id === 'BIG_ORDER' ? Math.min(offer.units, stockStart) : 0;
  const orderRevenue = ordered * (offer?.price || 0);

  // Stalls
  const you = {
    id: 'you',
    price,
    quality: upgrades.includes('quality') ? QUALITY_BOOST : 1,
    notice: (upgrades.includes('signboard') ? SIGNBOARD_NOTICE : BASE_NOTICE) + (offer?.id === 'ADVERT' ? ADVERT_NOTICE : 0),
    stock: stockStart - ordered,
    sold: 0,
  };
  const activeRivals = state.rivals.filter((r) => r.active);
  const rivalStalls = activeRivals.map((r) => ({
    id: r.id,
    price: today.plans[r.id].price,
    quality: r.quality,
    notice: BASE_NOTICE,
    stock: today.plans[r.id].stock,
    sold: 0,
  }));
  const stalls = [you, ...rivalStalls];
  stalls.forEach((s, k) => {
    const order = rngFor(state.seed, state.day, 5 + k);
    const round = Array.from({ length: product.mostEach }, (_, n) => n + 1);
    s.served = 0; // shoppers who bought here
    s.wants = shuffle(order, round);
  });
  // Every four buyers of puff-puff at a stall want 1, 2, 3 and 4 packs, in an order that
  // changes from day to day. So one lucky run of big buyers can't decide a day.
  const wantsOf = (s) => s.wants[s.served % s.wants.length];
  const canServe = business?.capacities ? business.capacities[helpers] : Infinity;
  const open = (s) => s.stock > 0 && (s !== you || you.served < canServe);

  // Shoppers
  const c = today.conditions;
  const { rules = NO_RULES, spreadMult = 1 } = c; // missing from a day begun before Week 2 existed
  // In Week 4 luck doesn't move the crowd, so that students can see what the economy does to it.
  const shopperCount = Math.max(1, Math.round(product.shoppers * c.shopperMult * (state.week === 4 ? 1 : 0.9 + rng() * 0.2)));
  const stats = { noticedYou: 0, boughtYou: 0, tooExpensive: 0, choseRival: 0, missedSoldOut: 0, leftMarket: 0, emptyHanded: 0, ...(business?.capacities && { missedQueue: 0 }) };
  const timeline = [];
  let spends;
  let sees;
  let soldOutAt = null;

  for (let i = 0; i < shopperCount; i++) {
    // Shoppers come in pairs of opposites: a big spender with a small one, and one who
    // passes a stall with one who sees it. With few shoppers, this keeps luck from
    // hiding what the student's own choices did.
    const second = i % 2 === 1;
    if (!second) {
      spends = normal(rng, 0, 1);
      sees = stalls.map(() => rng());
    }
    const budget = Math.max(1, (product.wtpMean + product.wtpSd * spreadMult * (second ? -spends : spends)) * c.wtpMult);
    let noticed = stalls.filter((s, k) => (second ? 1 - sees[k] : sees[k]) < s.notice);
    if (noticed.length === 0) noticed = [pick(rng, stalls)];

    const value = (s) => budget * s.quality - s.price;
    let bestAny = null;
    let bestOpen = null;
    for (const s of noticed) {
      if (!bestAny || value(s) > value(bestAny)) bestAny = s;
      if (open(s) && (!bestOpen || value(s) > value(bestOpen))) bestOpen = s;
    }

    let outcome;
    let stallId;
    let units = 0;
    if (bestOpen && value(bestOpen) >= 0) {
      units = Math.min(wantsOf(bestOpen), bestOpen.stock);
      bestOpen.stock -= units;
      bestOpen.sold += units;
      bestOpen.served += 1;
      outcome = 'bought';
      stallId = bestOpen.id;
      if (bestOpen === you && you.stock === 0 && soldOutAt === null) soldOutAt = i / shopperCount;
    } else {
      const gaveUp = bestAny === you && you.stock > 0 && !open(you) && value(you) >= 0; // your queue was too long
      outcome = gaveUp ? 'queue' : bestAny && value(bestAny) >= 0 ? 'sold_out' : 'too_expensive';
      // Someone who finds nothing left is at the empty stall, not at one they can't afford.
      stallId = (gaveUp || outcome === 'sold_out' ? bestAny : bestOpen || bestAny).id;
      stats.leftMarket += 1;
      if (outcome === 'sold_out') stats.emptyHanded += 1; // could pay, but nothing was left
    }

    if (noticed.includes(you)) {
      stats.noticedYou += 1;
      if (outcome === 'bought' && stallId === 'you') stats.boughtYou += 1;
      else if (you.stock === 0 && bestAny === you && value(you) >= 0) stats.missedSoldOut += 1;
      else if (business?.capacities && !open(you) && you.stock > 0 && bestAny === you && value(you) >= 0) stats.missedQueue += 1;
      else if (value(you) < 0) stats.tooExpensive += 1;
      else stats.choseRival += 1;
    }

    timeline.push({ i, t: (i + rng() * 0.8) / shopperCount, stall: stallId, outcome, budget: Math.round(budget), units });
  }

  // Your accounts
  const sold = you.sold;
  const unsold = stockStart - ordered - sold;
  const spoiled = product.perishable ? (upgrades.includes('cooler') ? Math.ceil(unsold / 3) : unsold) : 0;
  const carried = unsold - spoiled;
  const revenue = sold * price;
  const cogs = Math.round((sold + ordered) * avgCost);
  const spoiledLoss = Math.round(spoiled * avgCost);
  const inspected = !!(rules.cap || rules.floor) && rngFor(state.seed, state.day, 3)() < 0.5;
  const illegal = isIllegal(price, rules) && sold > 0;
  const fine = illegal && inspected ? fineFor(product) : 0;
  const taxPaid = sold * rules.tax;
  // Week 3
  const wages = helpers * (business?.wage || 0);
  const robbed = business?.offer?.id === 'THIEVES' && rngFor(state.seed, state.day, 4)() < business.offer.chance;
  const stolen = robbed && !deal ? Math.round(revenue * business.offer.share) : 0;
  const loan = offer?.id === 'LOAN' ? { amount: offer.amount, owed: offer.owed, dueDay: offer.dueDay } : state.loan || null;
  const repaid = loan && state.day === loan.dueDay ? loan.owed : 0;
  const interest = repaid ? loan.owed - loan.amount : 0;
  const savings = offer?.id === 'RATE_RISE' ? { amount: offer.save, pays: offer.pays, dueDay: offer.dueDay } : state.savings || null;
  const savingsBack = savings && state.day === savings.dueDay ? savings.pays : 0;
  const earned = savingsBack ? savings.pays - savings.amount : 0; // interest from the bank
  const offerCost = offer?.cost || 0;

  const dayCosts = product.stallFee + taxPaid + fine + wages + stolen;
  const profit = revenue + orderRevenue - cogs - spoiledLoss - dayCosts - offerCost - interest + earned;
  const cashOpen = budgetToday - upgradeCost - purchases + orderRevenue; // when the market opens
  const cashEnd = cashOpen + revenue - dayCosts - repaid + savingsBack;

  // Rivals' accounts and reactions
  const rivals = state.rivals.map((r) => {
    if (!r.active) return r;
    const stall = rivalStalls.find((s) => s.id === r.id);
    const plan = today.plans[r.id];
    const rUnsold = stall.stock;
    const rSpoiled = product.perishable ? rUnsold : 0;
    const rProfit = stall.sold * (stall.price - today.wholesale - rules.tax) - rSpoiled * today.wholesale - product.stallFee
      - (inspected && stall.sold > 0 && isIllegal(stall.price, rules) ? fineFor(product) : 0);
    const lossStreak = rProfit < 0 ? r.lossStreak + 1 : 0;
    return {
      ...r,
      price: stall.price,
      lastStock: plan.stock,
      lastSold: stall.sold,
      carried: product.perishable ? 0 : rUnsold,
      lossStreak,
      profits: [...r.profits, rProfit],
      todayProfit: rProfit,
    };
  });

  // Exits: a rival who loses money three days running quits (one always stays).
  let activeCount = rivals.filter((r) => r.active).length;
  for (const r of rivals) {
    if (r.active && r.lossStreak >= 3 && activeCount > 1) {
      r.active = false;
      r.exitDay = state.day;
      activeCount -= 1;
    }
  }

  // Entry: after a good day for sellers, a newcomer arrives tomorrow. Nobody
  // joins on the last day, when there is no time left to compete.
  const tradedToday = new Set(rivalStalls.map((s) => s.id));
  const todayProfits = [profit, ...rivals.filter((r) => tradedToday.has(r.id)).map((r) => r.todayProfit)];
  const avgSellerProfit = todayProfits.reduce((a, b) => a + b, 0) / todayProfits.length;
  const prevReport = state.history[state.history.length - 1];
  const usedIds = new Set(state.rivals.map((r) => r.id));
  const nextNewcomer = NEWCOMERS.find((n) => !usedIds.has(n.id));
  let pendingEntrant = null;
  const goodTimes = avgSellerProfit > product.stallFee;
  const nearMonopoly = activeCount <= 1 && profit > product.stallFee;
  if (nextNewcomer && state.day <= state.days - 2 && activeCount < 4 && (goodTimes || nearMonopoly)) {
    pendingEntrant = nextNewcomer.id;
  }

  const rivalResults = rivalStalls.map((s) => {
    const r = rivals.find((x) => x.id === s.id);
    return { id: s.id, name: r.name, color: r.color, style: r.style, price: s.price, stock: s.stock + s.sold, sold: s.sold, profit: r.todayProfit, leaving: !r.active };
  });
  const allPrices = [{ id: 'you', price }, ...rivalStalls.map((s) => ({ id: s.id, price: s.price }))];
  const marketAvgPrice = Math.round(allPrices.reduce((a, p) => a + p.price, 0) / allPrices.length);
  const totalSold = stalls.reduce((a, s) => a + s.sold, 0);

  const report = {
    day: state.day,
    weather: today.weather,
    events: today.conditions.events,
    wholesale: today.wholesale,
    prevWholesale: today.prevWholesale,
    price,
    bought: buy,
    stockStart,
    sold,
    unsold,
    spoiled,
    carried,
    revenue,
    cogs,
    spoiledLoss,
    stallFee: product.stallFee,
    rules,
    inspected,
    illegal,
    fine,
    taxPaid,
    unitCost,
    stockOpen: stockStart - ordered,
    cashOpen,
    ...(business && {
      business: { helpers, canServe: business.capacities && canServe, wage: business.wage, wages, bulk: business.bulk, offer: business.offer, deal, offerCost, ordered, orderRevenue, robbed, stolen, interest, repaid, savingsBack, earned, owed: repaid ? 0 : loan?.owed || 0, capacities: business.capacities },
    }),
    purchases,
    upgradeCost,
    newUpgrades,
    profit,
    cashStart: state.cash,
    cashEnd,
    shoppers: shopperCount,
    stats,
    soldOutAt,
    rivals: rivalResults,
    marketAvgPrice,
    // How prices compare with day 1, for the week about inflation.
    ...(state.week === 4 && { priceLevel: marketAvgPrice / (state.history[0]?.marketAvgPrice || marketAvgPrice) }),
    marketShare: totalSold ? sold / totalSold : 0,
    marketSold: totalSold,
    marketUnsold: stalls.reduce((a, s) => a + s.stock, 0),
    topSeller: rivalStalls.every((s) => sold >= s.sold) && sold > 0,
    avgSellerProfit,
    ideas: [...new Set([...today.news, ...today.marketNews].map((n) => n.concept).filter(Boolean))], // met in this morning's news
    newEntrantToday: today.marketNews.some((n) => n.concept === 'entry'),
    timeline,
  };
  report.insights = explainDay(report, prevReport, product);

  const bust = cashEnd < 0;
  const over = bust || state.day >= state.days;
  const { timeline: _omit, ...summary } = report;
  const history = [...state.history, summary];
  const next = {
    ...state,
    day: state.day + 1,
    cash: cashEnd,
    stock: carried,
    stockAvgCost: carried > 0 ? avgCost : 0,
    upgrades,
    rivals,
    lastPrices: allPrices,
    ...(business && { loan: repaid ? null : loan, savings: savingsBack ? null : savings }),
    pendingEntrant,
    history,
    over,
    bust,
    today: null,
  };
  const badges = awardBadges(state.badges, report, { over, bust, total: finalTotal(next), startCash: state.startCash, upgrades });
  next.badges = badges.all;
  return { state: next, report: { ...report, newBadges: badges.earned } };
}

// ── Final score ──────────────────────────────────────────────────────────────
// Stock that never spoils still belongs to the trader when the game ends, so it
// counts at the price they paid. A stall that went bust has only its debts.
export function stockValue(state) {
  return state.bust ? 0 : costOfStock(state.productId, state.stock, state.stockAvgCost);
}
export const costOfStock = (productId, units, unitCost) => (PRODUCTS[productId].perishable ? 0 : Math.round(units * unitCost));
export const finalTotal = (state) => state.cash + stockValue(state);

export function finalGrade(state) {
  const ratio = finalTotal(state) / state.startCash;
  if (state.bust) return { grade: 'F', label: 'Went bust', ratio };
  if (ratio >= 1.8) return { grade: 'A', label: 'Market legend', ratio };
  if (ratio >= 1.5) return { grade: 'B', label: 'Sharp trader', ratio };
  if (ratio >= 1.25) return { grade: 'C', label: 'Solid business', ratio };
  if (ratio >= 1.0) return { grade: 'D', label: 'Just survived', ratio };
  return { grade: 'E', label: 'Lost money', ratio };
}
