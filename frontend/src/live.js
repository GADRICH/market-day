// Reports how a game is going, so the back office can show a live chart of
// everyone playing. Nothing here may get in the way of the game: if a report
// fails, the next one makes up for it.

import { decisionsOf } from './engine/replay.js';

const SOONEST = 3000; // between reports while shoppers are buying
const STILL_HERE = 20000; // between reports when nothing changes (LiveGame.GONE_AFTER allows for a few lost ones)
const AWAY = 5 * 60000; // nobody has touched the game for this long: a page left open is not a player

// pending: today's result while the market is open. live: the stock and cash on screen.
export function liveReport(game, pending, live) {
  const { product, week, seed, days } = decisionsOf(pending ? pending.state : game);
  return {
    product, week, seed,
    days: days.map(({ guess, ...d }) => d), // answers don't change the score
    sold: pending && live ? pending.report.stockOpen - live.stock : null,
  };
}

export function liveReporter({ liveUrl, csrf }, fetchFn = (...a) => fetch(...a), page = document) {
  let body = null; // the newest report, as text
  let sent = null; // the last one that was answered
  let over = false; // nothing more to report once the newest one is in
  let timer = null;
  let last = -Infinity; // when a report last went out
  let touched = Date.now();
  let queue = Promise.resolve(); // one request at a time, so they arrive in order

  const request = (method, text) => {
    queue = queue.then(async () => {
      try {
        const res = await fetchFn(liveUrl, {
          method,
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf || '' },
          credentials: 'same-origin',
          body: text,
        });
        if (res.status < 500 && text) sent = text; // one the server refuses is not worth hurrying to repeat
      } catch {
        /* no connection */
      }
    });
    return queue;
  };

  const plan = () => {
    clearTimeout(timer);
    if (!body || (over && body === sent)) return;
    timer = setTimeout(send, Math.max(0, last + (body === sent ? STILL_HERE : SOONEST) - Date.now()));
  };
  const send = async () => {
    if (!body || page.hidden || Date.now() - touched > AWAY) return; // starts again on the next touch
    last = Date.now();
    await request('POST', body);
    plan();
  };

  const back = () => {
    if (page.hidden) return;
    touched = Date.now();
    plan();
  };
  const signs = ['pointerdown', 'keydown', 'visibilitychange'];
  signs.forEach((s) => page.addEventListener(s, back));

  return {
    update(report) {
      // No report: the game is saved. Its last one may still be waiting to go.
      over = !report;
      if (over) return;
      const text = JSON.stringify(report);
      if (text === body) return;
      body = text;
      touched = Date.now();
      plan();
    },
    quit() {
      body = null;
      sent = null;
      clearTimeout(timer);
      return request('DELETE');
    },
    stop() {
      clearTimeout(timer);
      body = null;
      signs.forEach((s) => page.removeEventListener(s, back));
    },
  };
}
