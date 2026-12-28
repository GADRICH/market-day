import { naira } from '../format.js';
import { WEATHER } from '../engine/events.js';
import { Icon } from '../art/icons.jsx';

// Sticky status bar: the day, the weather, your stock and your cash.
// `live`: { stock, cash } while the market is open, when both change with every sale.
export default function Hud({ game, product, dayShown, weather, live }) {
  const w = weather ? WEATHER[weather] : null;
  const day = Math.min(dayShown, game.days);
  const { stock, cash } = live || game;
  const cashTone = cash >= game.startCash ? 'md-good' : cash < game.startCash * 0.5 ? 'md-bad' : '';
  return (
    <div className={`md-hud ${game.week > 1 ? 'md-hud-later' : ''}`}>
      <div className="md-hud-day">
        <strong>{game.week > 1 && `Week ${game.week}, `}{game.week > 1 ? 'day' : 'Day'} {day}<span className={game.week > 1 ? 'md-wide-only' : ''}> of {game.days}</span></strong>
        <span className="md-dots" aria-hidden="true">
          {Array.from({ length: game.days }, (_, i) => <span key={i} className={i + 1 < dayShown ? 'done' : i + 1 === dayShown ? 'now' : ''} />)}
        </span>
      </div>
      {w && <span className="md-hud-weather"><Icon name={weather} size={30} /><span>{w.label}</span></span>}
      <span className="md-hud-stock">{(live || stock > 0) && <>{stock} {stock === 1 ? product.unit : product.units} left</>}</span>
      <strong className={`md-hud-cash ${cashTone}`}><span className="md-sr">Cash </span>{naira(cash)}</strong>
    </div>
  );
}
