import { naira } from '../format.js';
import { WEATHER } from '../engine/events.js';

// Sticky status bar. Phones show day, stock and cash; tablets and up add weather and badges.
export default function Hud({ game, product, dayShown, weather }) {
  const w = weather ? WEATHER[weather] : null;
  const cashTone = game.cash >= game.startCash ? 'md-good' : game.cash < game.startCash * 0.5 ? 'md-bad' : '';
  return (
    <div className="md-hud">
      <div className="md-hud-id">
        <span className="md-hud-emoji" aria-hidden="true">{product.emoji}</span>
        <div className="md-hud-stat">
          <span className="md-hud-label">Day</span>
          <span className="md-hud-value md-num">{Math.min(dayShown, game.days)}<span className="md-faint" style={{ fontSize: 13 }}>/{game.days}</span></span>
        </div>
      </div>
      <div className="md-hud-stats">
        {w && (
          <div className="md-hud-stat md-hud-extra">
            <span className="md-hud-label">Weather</span>
            <span className="md-hud-value" style={{ fontSize: 16 }}>{w.icon} {w.label}</span>
          </div>
        )}
        {w && <span className="md-narrow-only" style={{ fontSize: 22, alignSelf: 'center' }} title={w.label} aria-label={`Weather: ${w.label}`}>{w.icon}</span>}
        <div className="md-hud-stat md-hud-extra">
          <span className="md-hud-label">Badges</span>
          <span className="md-hud-value">🏅 {game.badges.length}</span>
        </div>
        <div className="md-hud-stat r">
          <span className="md-hud-label">In stock</span>
          <span className="md-hud-value md-num">{game.stock}</span>
        </div>
        <div className="md-hud-stat r">
          <span className="md-hud-label">Cash</span>
          <span className={`md-hud-value md-num ${cashTone}`}>{naira(game.cash)}</span>
        </div>
      </div>
      <div className="md-pips" aria-hidden="true">
        {Array.from({ length: game.days }, (_, i) => (
          <span key={i} className={`md-pip ${i + 1 < dayShown ? 'done' : i + 1 === dayShown ? 'now' : ''}`} />
        ))}
      </div>
    </div>
  );
}
