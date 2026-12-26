import { describe, it, expect } from 'vitest';
import { sendResult } from './save.js';

const game = { productId: 'zobo', seed: 1, history: [{ price: 200, bought: 10, newUpgrades: ['cooler'] }] };
const config = { saveUrl: '/save', csrf: 'token' };
const answer = (status, type = 'application/json', redirected = false) => async () => ({
  status, ok: status < 300, redirected, headers: new Headers({ 'Content-Type': type }),
});

describe('saving a finished game', () => {
  it('sends decisions, not scores', async () => {
    let sent;
    await sendResult(game, config, async (_url, opts) => { sent = JSON.parse(opts.body); return answer(201)(); });
    expect(sent).toEqual({ product: 'zobo', week: 1, seed: 1, days: [{ price: 200, bought: 10, upgrades: ['cooler'], guess: null }], quiz: null });
  });

  it('tells the reasons for a failed save apart', async () => {
    expect(await sendResult(game, config, answer(201))).toBe('saved');
    expect(await sendResult(game, config, answer(200, 'text/html', true))).toBe('refresh');
    expect(await sendResult(game, config, answer(400, 'text/html'))).toBe('refresh');
    expect(await sendResult(game, config, answer(400))).toBe('rejected');
    expect(await sendResult(game, config, answer(502, 'text/html'))).toBe('error');
    expect(await sendResult(game, config, async () => { throw new TypeError('offline'); })).toBe('error');
  });
});
