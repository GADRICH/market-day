import { useMemo, useState } from 'react';
import { upgradesFor, roundPrice } from '../engine/products.js';
import { maxAffordable } from '../engine/market.js';
import { STYLE_LABEL } from '../engine/rivals.js';
import { morningTip } from '../engine/insights.js';
import { naira, plural } from '../format.js';
import { useMedia, WIDE, scrollToTop } from '../layout.js';

function defaultPrice(game, product) {
  const last = game.history[game.history.length - 1];
  return last ? last.price : roundPrice(game.today.wholesale * 1.8, product);
}

function defaultBuy(game, product) {
  const last = game.history[game.history.length - 1];
  const guess = last ? Math.round(last.sold * 1.05) : Math.round(product.shoppers * 0.2);
  return Math.max(0, guess - game.stock);
}

export default function Morning({ game, product, onOpenMarket }) {
  const today = game.today;
  const [price, setPrice] = useState(() => defaultPrice(game, product));
  const [buy, setBuy] = useState(() => Math.min(defaultBuy(game, product), maxAffordable(game)));
  const [chosen, setChosen] = useState([]);
  const [step, setStep] = useState(0);
  const wide = useMedia(WIDE);

  const upgrades = upgradesFor(product);
  const upgradeSpend = chosen.reduce((s, id) => s + upgrades.find((u) => u.id === id).cost, 0);
  const maxBuy = maxAffordable(game, chosen);
  const buyClamped = Math.min(buy, maxBuy);
  const stockSpend = buyClamped * today.wholesale;
  const cashLeft = game.cash - upgradeSpend - stockSpend;
  const margin = price - today.wholesale;
  const breakEven = margin > 0 ? Math.ceil(product.stallFee / margin) : null;
  const toSell = game.stock + buyClamped;

  const rivals = game.rivals.filter((r) => r.active && today.plans[r.id]);
  const rivalPrices = rivals.map((r) => today.plans[r.id].price);
  const avgRival = rivalPrices.length ? Math.round(rivalPrices.reduce((a, b) => a + b, 0) / rivalPrices.length) : null;
  const cheapest = rivalPrices.length ? Math.min(...rivalPrices) : null;

  const sliderMin = product.priceStep;
  const sliderMax = Math.min(product.maxPrice, roundPrice(Math.max(today.wholesale * 4, price * 1.2), product));
  const tip = useMemo(() => morningTip(game, product), [game, product]);

  const setPriceSafe = (v) => setPrice(Math.max(product.priceStep, Math.min(product.maxPrice, roundPrice(Number(v) || 0, product))));
  const setBuySafe = (v) => setBuy(Math.max(0, Math.min(maxBuy, Math.floor(Number(v) || 0))));
  const toggleUpgrade = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const wholesaleChange = today.wholesale - today.prevWholesale;

  const scrollTopSoon = () => setTimeout(scrollToTop, 0);
  const go = (i) => { setStep(i); scrollTopSoon(); };
  const open = () => onOpenMarket({ price, buy: buyClamped, upgrades: chosen });

  // ── Sections (shown all at once on laptops, one step at a time on phones) ──
  const newsCard = (
    <div className="md-card">
      <h3>📰 Morning news · Day {today.day}</h3>
      {today.news.length === 0 && today.marketNews.length === 0 && (
        <div className="md-news"><span className="md-news-icon">😌</span><div><div className="md-news-title">A normal market day</div><div className="md-muted">Nothing unusual is happening.</div></div></div>
      )}
      {today.news.map((n) => (
        <div key={n.id} className={`md-news ${n.kind}`}>
          <span className="md-news-icon">{n.icon}</span>
          <div>
            <div className="md-news-title">{n.title}{!n.startsToday && <span className="md-faint"> (continues)</span>}</div>
            <div className="md-muted">{n.headline}</div>
            <div style={{ fontSize: 13, marginTop: 3 }}><strong>Effect:</strong> {n.effect}</div>
          </div>
        </div>
      ))}
      {today.marketNews.map((n) => (
        <div key={n.title} className="md-news market">
          <span className="md-news-icon">{n.icon}</span>
          <div><div className="md-news-title">{n.title}</div><div className="md-muted">{n.text}</div></div>
        </div>
      ))}
      <div className="md-row" style={{ marginTop: 10, fontSize: 13 }}>
        <span className="md-tag">Crowd: {today.crowd.icon} {today.crowd.label}</span>
        {today.upcoming.map((u) => (
          <span key={u.id} className="md-tag">Coming {u.inDays === 1 ? 'tomorrow' : `in ${u.inDays} days`}: {u.icon} {u.title}</span>
        ))}
      </div>
    </div>
  );

  const rivalsCard = (
    <div className="md-card">
      <h3>🏷️ Other sellers' prices today</h3>
      {rivals.map((r) => (
        <div key={r.id} className="md-rival">
          <span className="md-rival-emoji">{r.emoji}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700 }}>{r.name}</div>
            <div className="md-faint" style={{ fontSize: 12 }}>{STYLE_LABEL[r.style]}{r.joinedDay === today.day && r.joinedDay > 1 ? ' · new today!' : ''}</div>
          </div>
          <span className="md-pricetag md-num">{naira(today.plans[r.id].price)}</span>
        </div>
      ))}
      <p className="md-hint">Shoppers compare the stalls they notice and buy the best deal. Chidi's product is better, so some shoppers will pay extra for it.</p>
    </div>
  );

  const coach = <div className="md-coach"><span style={{ fontSize: 20 }}>🧑🏾‍🏫</span><div><strong>Coach:</strong> {tip}</div></div>;

  const costLine = (
    <div className="md-muted">
      Stock costs <strong className="md-num" style={{ color: 'var(--text-primary)' }}>{naira(today.wholesale)}</strong> per {product.unit}
      {wholesaleChange !== 0 && (
        <span className={wholesaleChange > 0 ? 'md-bad' : 'md-good'}> ({wholesaleChange > 0 ? '▲' : '▼'} {naira(Math.abs(wholesaleChange))})</span>
      )}
    </div>
  );

  const priceField = (
    <div className="md-field">
      <div className="md-field-label"><span>{wide ? '1. ' : ''}Your selling price</span><span className="md-faint" style={{ fontWeight: 400 }}>per {product.unit}</span></div>
      {!wide && (
        <div className="md-rival-strip" aria-label="Other sellers' prices">
          {rivals.map((r) => (
            <span key={r.id} className="md-rival-pill"><span aria-hidden="true">{r.emoji}</span>{r.name.split(' ')[0]} <strong className="md-num">{naira(today.plans[r.id].price)}</strong></span>
          ))}
        </div>
      )}
      <div className="md-stepper">
        <button className="md-btn" onClick={() => setPriceSafe(price - product.priceStep)} aria-label="Lower price">−</button>
        <input type="number" inputMode="numeric" value={price} min={product.priceStep} step={product.priceStep} onChange={(e) => setPrice(Number(e.target.value))} onBlur={(e) => setPriceSafe(e.target.value)} aria-label="Selling price in naira" />
        <button className="md-btn" onClick={() => setPriceSafe(price + product.priceStep)} aria-label="Raise price">+</button>
      </div>
      <input className="md-range" type="range" min={sliderMin} max={sliderMax} step={product.priceStep} value={Math.min(price, sliderMax)} onChange={(e) => setPriceSafe(e.target.value)} aria-label="Price slider" />
      {avgRival && (
        <div className="md-stepper-extra">
          <button className="md-btn md-btn-sm" onClick={() => setPriceSafe(avgRival)}>Match the average ({naira(avgRival)})</button>
        </div>
      )}
      <div className="md-hint">
        {margin > 0
          ? <>You keep <strong className="md-good">{naira(margin)}</strong> on each sale. {cheapest !== null && price > cheapest && <>The cheapest seller charges {naira(cheapest)}.</>}</>
          : <strong className="md-bad">⚠ This price is below what each {product.unit} costs you. Every sale loses {naira(-margin)}.</strong>}
      </div>
    </div>
  );

  const stockStep = product.priceStep >= 50 ? 1 : 10;
  const stockField = (
    <div className="md-field">
      <div className="md-field-label">
        <span>{wide ? '2. ' : ''}How many {product.units} to buy</span>
        {game.stock > 0 && <span className="md-faint" style={{ fontWeight: 400 }}>+ {game.stock} left from yesterday</span>}
      </div>
      <div className="md-stepper">
        <button className="md-btn" onClick={() => setBuySafe(buyClamped - stockStep)} aria-label="Buy fewer">−</button>
        <input type="number" inputMode="numeric" value={buyClamped} min={0} max={maxBuy} onChange={(e) => setBuySafe(e.target.value)} aria-label={`Number of ${product.units} to buy`} />
        <button className="md-btn" onClick={() => setBuySafe(buyClamped + stockStep)} aria-label="Buy more">+</button>
      </div>
      <div className="md-stepper-extra">
        {game.history.length > 0 && <button className="md-btn md-btn-sm" onClick={() => setBuySafe(game.history[game.history.length - 1].sold - game.stock)}>Same as yesterday's sales</button>}
        <button className="md-btn md-btn-sm" onClick={() => setBuySafe(maxBuy)}>Max ({maxBuy})</button>
      </div>
      <div className="md-hint">
        You will have <strong>{plural(toSell, product.unit, product.units)}</strong> to sell, costing <strong className="md-num">{naira(stockSpend)}</strong>.
        {game.history.length > 0 && <> Yesterday you sold {game.history[game.history.length - 1].sold}.</>}
        {product.perishable && <> Anything unsold {game.upgrades.includes('cooler') || chosen.includes('cooler') ? 'mostly keeps in your cool box' : 'spoils tonight'}.</>}
      </div>
    </div>
  );

  const upgradesField = (
    <div className="md-field">
      <div className="md-field-label"><span>{wide ? '3. ' : ''}Invest in your stall <span className="md-faint" style={{ fontWeight: 400 }}>(optional)</span></span></div>
      {upgrades.map((u) => {
        const owned = game.upgrades.includes(u.id);
        const picked = chosen.includes(u.id);
        const affordable = picked || game.cash - upgradeSpend >= u.cost;
        return (
          <button key={u.id} className={`md-upgrade ${owned ? 'owned' : picked ? 'chosen' : ''}`} onClick={() => !owned && (affordable || picked) && toggleUpgrade(u.id)} disabled={owned || (!affordable && !picked)} aria-pressed={picked}>
            <span className="md-upgrade-emoji">{u.emoji}</span>
            <span style={{ flex: 1 }}>
              <strong>{u.name}</strong>
              <span className="md-muted" style={{ display: 'block', fontSize: 12 }}>{u.effect}</span>
            </span>
            <span className="md-num" style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{owned ? '✔ Owned' : picked ? `✔ ${naira(u.cost)}` : naira(u.cost)}</span>
          </button>
        );
      })}
    </div>
  );

  const summary = (
    <>
      <div className="md-summary">
        <div className="md-summary-row"><span>Your price</span><span className="md-num">{naira(price)}</span></div>
        <div className="md-summary-row"><span>Cash now</span><span className="md-num">{naira(game.cash)}</span></div>
        <div className="md-summary-row"><span>Stock: {buyClamped} × {naira(today.wholesale)}</span><span className="md-num md-bad">−{naira(stockSpend)}</span></div>
        {upgradeSpend > 0 && <div className="md-summary-row"><span>Upgrades</span><span className="md-num md-bad">−{naira(upgradeSpend)}</span></div>}
        <div className="md-summary-row total"><span>Cash left when the market opens</span><span className="md-num">{naira(cashLeft)}</span></div>
        <div className="md-summary-row md-muted" style={{ fontSize: 13 }}><span>Stall fee due tonight</span><span className="md-num">{naira(product.stallFee)}</span></div>
        {breakEven !== null && (
          <div className="md-hint">To cover the stall fee you need to sell at least <strong>{plural(breakEven, product.unit, product.units)}</strong> today (break-even).</div>
        )}
      </div>
      {cashLeft < product.stallFee && (
        <div className="md-alert bad">⚠ If you sell nothing, you will not have enough cash for tonight's {naira(product.stallFee)} stall fee and your business will go bust.</div>
      )}
      {toSell === 0 && <div className="md-alert warn">You have nothing to sell. You will still pay the stall fee.</div>}
    </>
  );

  // ── Laptop: everything on one screen ──
  if (wide) {
    return (
      <div className="md-grid-2">
        <div className="md-stack">{newsCard}{rivalsCard}{coach}</div>
        <div className="md-card">
          <div className="md-spread" style={{ marginBottom: 12, alignItems: 'baseline' }}>
            <h2 className="md-title" style={{ fontSize: 22 }}>Plan your day</h2>
            <div style={{ textAlign: 'right' }}>{costLine}</div>
          </div>
          {priceField}
          {stockField}
          {upgradesField}
          {summary}
          <div className="md-actionbar">
            <button className="md-btn md-btn-primary md-btn-big" onClick={open}>Open the market 🛒</button>
          </div>
        </div>
      </div>
    );
  }

  // ── Phone / tablet: one short step at a time ──
  const steps = [
    { label: 'News', icon: '📰', next: 'Set your price →' },
    { label: 'Price', icon: '🏷️', next: 'Buy stock →' },
    { label: 'Stock', icon: '📦', next: 'Check & invest →' },
    { label: 'Check', icon: '✅', next: 'Open the market 🛒' },
  ];
  const last = step === steps.length - 1;

  return (
    <div>
      <div className="md-tabs" role="tablist" aria-label="Plan your day">
        {steps.map((s, i) => (
          <button key={s.label} role="tab" aria-selected={step === i} className={step === i ? 'on' : i < step ? 'done' : ''} onClick={() => go(i)}>
            <span className="n" aria-hidden="true">{i < step ? '✔' : s.icon}</span>{s.label}
          </button>
        ))}
      </div>

      {step === 0 && <div className="md-stack">{newsCard}{rivalsCard}{coach}</div>}
      {step === 1 && <div className="md-card">{costLine}<div style={{ height: 10 }} />{priceField}</div>}
      {step === 2 && <div className="md-card">{costLine}<div style={{ height: 10 }} />{stockField}</div>}
      {step === 3 && <div className="md-stack"><div className="md-card">{upgradesField}</div>{summary}</div>}

      <div className="md-actionbar">
        <div className="md-actionbar-note md-num">
          Price <strong>{naira(price)}</strong> · buying <strong>{buyClamped}</strong> · cash left <strong className={cashLeft < product.stallFee ? 'md-bad' : ''}>{naira(cashLeft)}</strong>
        </div>
        {step > 0 && <button className="md-btn md-btn-big" onClick={() => go(step - 1)} aria-label="Back to the previous step">←</button>}
        <button className="md-btn md-btn-primary md-btn-big" onClick={() => (last ? open() : go(step + 1))}>
          {steps[step].next}
        </button>
      </div>
    </div>
  );
}
