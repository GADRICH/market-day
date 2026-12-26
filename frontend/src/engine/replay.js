// Replays a finished game from the player's decisions alone. The server runs
// this (see app/services/game_replay.py) so that scores are worked out there,
// never taken from the browser.

import { newGame, startDay, runDay, finalGrade } from './market.js';

// What the server needs to replay a game: the seed, the product and each day's choices.
export function decisionsOf(game) {
  return {
    product: game.productId,
    seed: game.seed,
    days: game.history.map((d) => ({ price: d.price, bought: d.bought, upgrades: d.newUpgrades || [] })),
  };
}

export function replayGame({ product, seed, days }) {
  let game = newGame(product, seed);
  for (const d of days) {
    if (game.over) throw new Error('too many days');
    game = runDay(startDay(game), { price: d.price, buy: d.bought, upgrades: d.upgrades }).state;
    // The engine trims choices the player could not make; a real game never needs that.
    const played = game.history[game.history.length - 1];
    if (played.price !== d.price || played.bought !== d.bought || played.newUpgrades.length !== d.upgrades.length) {
      throw new Error('impossible decision');
    }
  }
  if (!game.over) throw new Error('game is not finished');

  return {
    start_cash: game.startCash,
    final_cash: game.cash,
    game_days: game.days, // how long the game was; days_played is less if you went bust
    days_played: game.history.length,
    went_bust: game.bust,
    grade: finalGrade(game).grade,
    badges: game.badges,
    days: game.history.map((d) => ({
      day: d.day, price: d.price, bought: d.bought, sold: d.sold, spoiled: d.spoiled,
      wholesale: d.wholesale, profit: d.profit, cash: d.cashEnd, events: d.events,
      concepts: d.insights.map((i) => i.concept),
    })),
  };
}
