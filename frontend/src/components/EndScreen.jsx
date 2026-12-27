import { useEffect, useState } from 'react';
import { finalGrade, finalTotal, stockValue } from '../engine/market.js';
import { ideasOf, markQuiz } from '../engine/replay.js';
import { BADGES } from '../engine/badges.js';
import { EVENTS, WEATHER } from '../engine/events.js';
import { PRODUCTS, WEEKS } from '../engine/products.js';
import { naira, signedNaira, plural } from '../format.js';
import { scrollToTop } from '../layout.js';
import { PriceSalesChart, CashChart } from './Charts.jsx';
import { ConceptChip, ConceptModal } from './Concept.jsx';
import { Icon } from '../art/icons.jsx';
import { ProductArt } from '../art/market.jsx';

function Board({ entries }) {
  return (
    <div className="md-scroll-x"><table className="md-table">
      <thead><tr><th>#</th><th>Player</th><th>Sold</th><th className="r">Finished with</th><th className="r">Grade</th></tr></thead>
      <tbody>
        {entries.map((e, i) => (
          <tr key={`${e.name}-${i}`} className={e.is_you ? 'you' : ''}>
            <td>{i + 1}</td>
            <td>{e.name}{e.is_you ? ' (you)' : ''}</td>
            <td>{PRODUCTS[e.product] && <span title={PRODUCTS[e.product].name}><ProductArt product={e.product} size={58} rows={4} /><span className="md-sr">{PRODUCTS[e.product].name}</span></span>}</td>
            <td className="r md-num">{naira(e.total)}</td>
            <td className="r">{e.grade}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

export default function EndScreen({ game, product, saveStatus, leaderboard, openWeek, onPlayAgain, onRetrySave }) {
  const [concept, setConcept] = useState(null);
  const { grade, label, ratio } = finalGrade(game);
  const total = finalTotal(game);
  const kept = stockValue(game); // unsold chargers
  const profit = total - game.startCash;
  const learned = [...new Set(game.history.flatMap(ideasOf))];
  const marks = game.quiz && markQuiz(game, game.quiz);
  const guesses = game.history.filter((d) => d.guess);
  const level = game.history[game.history.length - 1]?.priceLevel; // Week 4
  const best = [...game.history].sort((a, b) => b.profit - a.profit)[0];

  useEffect(() => scrollToTop(), []);

  const week = game.week || 1;
  const next = !game.bust && WEEKS[week + 1] && openWeek > week ? week + 1 : null;
  const buttons = (
    <>
      <button className={`md-btn md-btn-big ${next ? '' : 'md-btn-primary'}`} onClick={() => onPlayAgain()}>Play again</button>
      {next && <button className="md-btn md-btn-primary md-btn-big" onClick={() => onPlayAgain(next)}>Play Week {next}</button>}
    </>
  );

  return (
    <div className="md-body md-stack">
      <div className="md-card md-endhead">
        <div className={`md-grade ${grade}`} aria-label={`Grade ${grade}`}>{grade}</div>
        <div style={{ minWidth: 0 }}>
          <div className="md-label">
            {game.bust ? `Went bust on day ${game.history.length}` : `Week ${week} complete`}
          </div>
          <h1 className="md-title">{label}</h1>
        </div>
        <div className="md-wide-only">
          {buttons}
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <div className="md-muted" style={{ fontSize: 16 }}>
            You started with {naira(game.startCash)} and finished with <strong style={{ color: 'var(--text-primary)' }}>{naira(total)}</strong>
            {' '}(<span className={profit >= 0 ? 'md-good' : 'md-bad'}>{signedNaira(profit)}, {Math.round((ratio - 1) * 100)}%</span>).
            {kept > 0 && <> That is {naira(game.cash)} in cash, plus {plural(game.stock, product.unit, product.units)} you still own, worth the {naira(kept)} you paid.</>}
          </div>
          {level > 1.02 && (
            <div className="md-muted" style={{ fontSize: 16, marginTop: 4 }}>
              Prices in the market rose {Math.round((level - 1) * 100)}% over the week, so your cash buys about what <strong style={{ color: 'var(--text-primary)' }}>{naira(game.cash / level)}</strong> bought on day 1.
            </div>
          )}
          {(marks || guesses.length > 0) && (
            <div className="md-muted" style={{ fontSize: 16, marginTop: 4 }}>
              {marks && <>You got <strong style={{ color: 'var(--text-primary)' }}>{marks.filter((m) => m.right).length} of {marks.length}</strong> questions right. </>}
              {guesses.length > 0 && <>Before the market opened, you guessed right on {guesses.filter((d) => d.guess.right).length} of {guesses.length} days.</>}
            </div>
          )}
          {best && <div className="md-faint" style={{ marginTop: 4 }}>Best day: day {best.day}, {signedNaira(best.profit)} at {naira(best.price)}.</div>}
        </div>
      </div>

      <div className="md-grid-charts">
        <div className="md-card">
          <h3>Your demand curve</h3>
          <PriceSalesChart history={game.history} product={product} />
          <p className="md-hint">Each dot is a day. When you charged more, you usually sold fewer: the law of demand, in your own data.</p>
        </div>
        <div className="md-card">
          <h3>Your cash, day by day</h3>
          <CashChart history={game.history} startCash={game.startCash} />
        </div>
      </div>

      <div className="md-grid-charts">
        <div className="md-card">
          <h3>Ideas you met in the market</h3>
          {learned.length === 0 && <p className="md-muted">Play a few days to discover economics ideas.</p>}
          <div className="md-row">
            {learned.map((id) => (
              <ConceptChip key={id} id={id} onOpen={setConcept} />
            ))}
          </div>
          <p className="md-hint">Tap an idea to read what it means.</p>
        </div>
        <div className="md-card">
          <h3>Class leaderboard</h3>
          {saveStatus === 'saving' && <p className="md-muted">Saving your result…</p>}
          {saveStatus === 'error' && (
            <div className="md-row">
              <p className="md-bad">Couldn't save your result. Check your connection and try again.</p>
              <button className="md-btn md-btn-sm" onClick={onRetrySave}>Try again</button>
            </div>
          )}
          {saveStatus === 'refresh' && (
            <div className="md-row">
              <p className="md-bad">Your result isn't saved yet. Refresh the page to save it. You may need to sign in again.</p>
              <button className="md-btn md-btn-sm" onClick={() => window.location.reload()}>Refresh and save</button>
            </div>
          )}
          {saveStatus === 'rejected' && <p className="md-bad">This game couldn't be checked, so it wasn't saved. Play again to get on the board.</p>}
          {saveStatus === 'offline' && <p className="md-muted">Leaderboard is available when you play from your class account.</p>}
          {leaderboard?.entries.length > 0 && <Board entries={leaderboard.entries} />}
          {leaderboard?.entries.length === 0 && <p className="md-muted">You're the first on the board!</p>}
          {leaderboard?.old_entries?.length > 0 && (
            <details className="md-hint">
              <summary>Scores from the older 12-day game</summary>
              <Board entries={leaderboard.old_entries} />
            </details>
          )}
        </div>
      </div>

      <div className="md-card">
        <h3>Badges</h3>
        <div className="md-badges">
          {Object.entries(BADGES).map(([id, b]) => (
            <div key={id} className={`md-badge ${game.badges.includes(id) ? '' : 'locked'}`} title={b.text}>
              <div className="md-badge-icon"><Icon name={id} size={60} /></div>
              <div style={{ fontWeight: 800 }}>{b.name}</div>
              <div className="md-badge-text">{b.text}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="md-card">
        <h3>Day by day</h3>
        <div className="md-daycards md-narrow-only">
          {game.history.map((d) => (
            <div key={d.day} className="md-daycard">
              <span className="md-daycard-title">Day {d.day} <Icon name={d.weather} size={24} />{d.events.map((e) => <Icon key={e} name={e} size={24} />)}</span>
              <span className={`md-num ${d.profit >= 0 ? 'md-good' : 'md-bad'}`} style={{ fontWeight: 800 }}>{signedNaira(d.profit)}</span>
              <span className="md-daycard-meta md-num">
                Price {naira(d.price)} (cost {naira(d.wholesale)}) · sold {d.sold} of {d.stockStart ?? d.bought}{d.spoiled ? ` · ${d.spoiled} wasted` : ''} · cash {naira(d.cashEnd)}
              </span>
            </div>
          ))}
        </div>
        <div className="md-scroll-x md-wide-only"><table className="md-table sticky-first">
          <thead>
            <tr><th>Day</th><th>News</th><th className="r">Stock cost</th><th className="r">Your price</th><th className="r">Bought</th><th className="r">Sold</th><th className="r">Wasted</th><th className="r">Profit</th><th className="r">Cash</th></tr>
          </thead>
          <tbody>
            {game.history.map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td>
                <td>{[WEATHER[d.weather].label, ...d.events.map((e) => EVENTS[e].title)].join(', ')}</td>
                <td className="r md-num">{naira(d.wholesale)}</td>
                <td className="r md-num">{naira(d.price)}</td>
                <td className="r md-num">{d.bought}</td>
                <td className="r md-num">{d.sold}</td>
                <td className="r md-num">{d.spoiled}</td>
                <td className={`r md-num ${d.profit >= 0 ? 'md-good' : 'md-bad'}`}>{signedNaira(d.profit)}</td>
                <td className="r md-num">{naira(d.cashEnd)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="md-actionbar">
        {buttons}
      </div>

      {concept && <ConceptModal id={concept} onClose={() => setConcept(null)} />}
    </div>
  );
}
