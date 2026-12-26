// The small drawings used by the Flask pages (see scripts/art.mjs).
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from './icons.jsx';

export function render() {
  const art = { stall: 'calm', calendar: 'survivor', board: 'coach' };
  return Object.fromEntries(Object.entries(art).map(([file, name]) => [file, renderToStaticMarkup(<Icon name={name} size={96} />)]));
}
