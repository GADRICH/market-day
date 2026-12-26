// Sends a finished game to the server.
//   'saved'    — stored
//   'refresh'  — the page's sign-in or security token is out of date; reloading fixes it
//   'rejected' — the server replayed the game and could not accept it
//   'error'    — no connection, or the server had a problem; trying again may work

import { decisionsOf } from './engine/replay.js';

export async function sendResult(game, { saveUrl, csrf }, fetchFn = fetch) {
  let res;
  try {
    res = await fetchFn(saveUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf || '' },
      credentials: 'same-origin',
      body: JSON.stringify(decisionsOf(game)),
    });
  } catch {
    return 'error';
  }
  // A signed-out student is redirected to the sign-in page, which answers 200.
  if (res.redirected) return 'refresh';
  if (res.ok) return 'saved';
  if (res.status !== 400) return 'error';
  const isJson = (res.headers.get('Content-Type') || '').includes('application/json');
  return isJson ? 'rejected' : 'refresh';
}
