// Replays a finished game from the player's decisions alone. The server runs
// this (see app/services/game_replay.py) so that scores are worked out there,
// never taken from the browser.

import { newGame, startDay, finalGrade, stockValue } from './market.js';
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

export function replayGame({ product, seed, days, week = 1, quiz = null }) {
  let game = newGame(product, seed, week);
  for (const d of days) {
    if (game.over) throw new Error('too many days');
    game = playDay(startDay(game), { price: d.price, buy: d.bought, upgrades: d.upgrades, helpers: d.helpers, deal: d.deal }, d.guess).state;
    // The engine trims choices the player could not make; a real game never needs that.
    const played = game.history[game.history.length - 1];
    if (played.price !== d.price || played.bought !== d.bought || played.newUpgrades.length !== d.upgrades.length
      || (played.business && (played.business.helpers !== (d.helpers || 0) || played.business.deal !== !!d.deal))) {
      throw new Error('impossible decision');
    }
  }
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
