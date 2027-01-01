import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { newGame, startDay } from './engine/market.js';
import { playDay } from './engine/predict.js';
import { liveScore } from './engine/replay.js';
import { stockAndCash } from './components/MarketScene.jsx';
import { liveReport, liveReporter } from './live.js';

describe('what is reported', () => {
  it('gives the server the same cash the student sees', () => {
    const game = startDay(newGame('puffpuff', 1));
    expect(liveScore(liveReport(game, null, null)).score).toBe(game.cash);
    const pending = playDay(game, { price: 380, buy: 17, upgrades: [] });
    for (const sold of [0, 1, pending.report.sold]) {
      const live = stockAndCash(pending.report, sold);
      expect(liveScore(liveReport(game, pending, live)).score).toBe(live.cash);
    }
    expect(liveScore(liveReport(pending.state, null, null)).score).toBe(pending.state.cash);
  });
});

describe('when it is reported', () => {
  let calls;
  let page;
  let status;
  const fetchFn = async (_url, { method, body }) => { calls.push(body ? JSON.parse(body).n : method); return { status }; };
  const reporter = () => liveReporter({ liveUrl: '/live' }, fetchFn, page);
  const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
  beforeEach(() => {
    vi.useFakeTimers();
    calls = [];
    status = 204;
    page = Object.assign(new EventTarget(), { hidden: false });
  });
  afterEach(() => vi.useRealTimers());

  it('groups quick changes, then says "still here" now and then', async () => {
    const r = reporter();
    r.update({ n: 1 });
    await wait(10);
    r.update({ n: 2 });
    r.update({ n: 3 });
    await wait(3000);
    expect(calls).toEqual([1, 3]);
    await wait(20000);
    expect(calls).toEqual([1, 3, 3]);
    r.stop();
  });

  it('still sends the last report of a saved game, then stops', async () => {
    const r = reporter();
    r.update({ n: 1 });
    await wait(10);
    r.update({ n: 2 });
    r.update(null);
    await wait(60000);
    expect(calls).toEqual([1, 2]);
  });

  it('goes quiet when the page is hidden or left alone, and comes back', async () => {
    const r = reporter();
    r.update({ n: 1 });
    await wait(10);
    page.hidden = true;
    await wait(60000);
    expect(calls).toEqual([1]);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    await wait(10);
    expect(calls).toEqual([1, 1]);
    await wait(20 * 60000);
    const quiet = calls.length;
    await wait(20 * 60000);
    expect(calls.length).toBe(quiet);
    page.dispatchEvent(new Event('pointerdown'));
    await wait(10);
    expect(calls.length).toBe(quiet + 1);
    r.stop();
  });

  it('tells the server when a game is given up, and tries again after a failure', async () => {
    const r = reporter();
    status = 502;
    r.update({ n: 1 });
    await wait(3010);
    expect(calls).toEqual([1, 1]);
    status = 204;
    await r.quit();
    await wait(60000);
    expect(calls).toEqual([1, 1, 'DELETE']);
  });
});
