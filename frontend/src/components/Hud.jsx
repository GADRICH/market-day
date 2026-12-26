import { naira } from '../format.js';
import { WEATHER } from '../engine/events.js';
import { Icon } from '../art/icons.jsx';

// Sticky status bar: the day, the weather, your stock and your cash.
export default function Hud({ game, product, dayShown, weather }) {
  const w = weather ? WEATHER[weather] : null;
  const day = Math.min(dayShown, game.days);
  const cashTone = game.cash >= game.startCash ? 'md-good' : game.cash < game.startCash * 0.5 ? 'md-bad' : '';
  return (
    <div className="md-hud">
      <div className="md-hud-day">
        <strong>Day {day} of {game.days}</strong>
        <span className="md-dots" aria-hidden="true">
          {Array.from({ length: game.days }, (_, i) => <span key={i} className={i + 1 < dayShown ? 'done' : i + 1 === dayShown ? 'now' : ''} />)}
        </span>
      </div>
      {w && <span className="md-hud-weather"><Icon name={weather} size={30} /><span>{w.label}</span></span>}
      <span className="md-hud-stock">{game.stock} {game.stock === 1 ? product.unit : product.units}<span className="md-wide-only"> in stock</span></span>
      <strong className={`md-hud-cash ${cashTone}`}><span className="md-sr">Cash </span>{naira(game.cash)}</strong>
    </div>
  );
}
