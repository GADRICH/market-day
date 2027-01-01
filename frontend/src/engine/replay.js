// Replays a finished game from the player's decisions alone. The server runs
// this (see app/services/game_replay.py) so that scores are worked out there,
// never taken from the browser.

import { newGame, startDay, finalGrade, finalTotal, costOfStock, stockValue } from './market.js';
import { playDay } from './predict.js';
import { quizFor } from './quiz.js';

// What the server needs to replay a game: the seed, the product, each day's choices and
// guess, and the answers to the questions at the end (null until they are answered).
export function decisionsOf(game) {
  return {
    product: game.productId,
    week: game.week || 1, // games begun before Week 2 existed don't say
    seed: game.seed,
    days: game.history.map((d) => ({ price: d.price, bought: d.bought, upgrades: d.newUpgrades || [], guess: d.guess?.choice ?? null, ...(d.business && { helpers: d.business.helpers, deal: d.business.deal }) })),
    quiz: game.quiz || null,
  };
}

// Plays the days again. Also returns the last day's report, and the game as it was before that day.
function replayDays({ product, seed, days, week = 1 }) {
  let game = newGame(product, seed, week);
  let report = null;
  let before = null;
  for (const d of days) {
    if (game.over) throw new Error('too many days');
    before = game;
    ({ state: game, report } = playDay(startDay(game), { price: d.price, buy: d.bought, upgrades: d.upgrades, helpers: d.helpers, deal: d.deal }, d.guess));
    // The engine trims choices the player could not make; a real game never needs that.
    const played = game.history[game.history.length - 1];
    if (played.price !== d.price || played.bought !== d.bought || played.newUpgrades.length !== d.upgrades.length
      || (played.business && (played.business.helpers !== (d.helpers || 0) || played.business.deal !== !!d.deal))) {
      throw new Error('impossible decision');
    }
  }
  return { game, report, before };
}

// The score of a game that is still being played, for the admin's live chart.
// `sold`: how many were sold so far today, or null when the market is closed.
// While it is open, the last of `days` is today.
export function liveScore({ product, seed, days, week = 1, sold = null }) {
  const { game, report, before } = replayDays({ product, seed, days, week });
  const open = sold !== null;
  if (open && !report) throw new Error('the market has not opened yet');
  let score = finalTotal(game);
  if (open) {
    const sales = Math.min(sold, report.sold);
    const unitCost = report.stockStart && (before.stock * before.stockAvgCost + report.purchases) / report.stockStart;
    score = report.cashOpen + sales * report.price + costOfStock(product, report.stockOpen - sales, unitCost);
  }
  return {
    week,
    score,
    start_cash: game.startCash,
    day: open ? report.day : Math.min(game.day, game.days),
    game_days: game.days,
    closes: game.history.slice(0, open ? -1 : undefined).map((d) => d.cashEnd), // cash at the end of each day
    finished: game.over && !open, // the last day counts once its market has closed
    went_bust: game.bust && !open,
    grade: game.over && !open ? finalGrade(game).grade : null,
  };
}

export function replayGame({ product, seed, days, week = 1, quiz = null }) {
  const { game } = replayDays({ product, seed, days, week });
  if (!game.over) throw new Error('game is not finished');

  return {
    week,
    start_cash: game.startCash,
    final_cash: game.cash,
    stock_value: stockValue(game), // unsold chargers, which count towards the score
    game_days: game.days, // how long the game was; days_played is less if you went bust
    days_played: game.history.length,
    went_bust: game.bust,
    grade: finalGrade(game).grade,
    badges: game.badges,
    days: game.history.map((d) => ({
      day: d.day, price: d.price, bought: d.bought, sold: d.sold, spoiled: d.spoiled,
      wholesale: d.wholesale, profit: d.profit, cash: d.cashEnd, events: d.events,
      concepts: ideasOf(d),
      ...(d.guess && { guess: { concept: d.guess.concept, right: d.guess.right } }),
    })),
    quiz: quiz && markQuiz(game, quiz),
  };
}

// Every idea a day showed the student: in the news, in their guess or in the evening.
export const ideasOf = (d) => [...new Set([...(d.ideas || []), ...(d.guess ? [d.guess.concept] : []), ...d.insights.map((i) => i.concept)])];

// answers: the position of the option chosen for each question.
export function markQuiz(game, answers) {
  const questions = quizFor(game);
  if (answers.length !== questions.length || !answers.every((a, i) => Number.isInteger(a) && questions[i].options[a] !== undefined)) {
    throw new Error('answers do not fit the questions');
  }
  return questions.map((q, i) => ({ concept: q.concept, right: answers[i] === q.right }));
}
