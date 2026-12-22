import { useState } from 'react';
import { PRODUCTS, START_CASH, GAME_DAYS } from '../engine/products.js';
import { naira } from '../format.js';

export default function Intro({ userName, onStart }) {
  const [choice, setChoice] = useState('puffpuff');
  return (
    <div>
      <div className="md-hero">
        <div style={{ fontSize: 46 }}>🏪</div>
        <h1 className="md-title">Market <span>Day</span></h1>
        <p className="md-muted" style={{ fontSize: 16, maxWidth: 560, margin: '10px auto 0' }}>
          {userName ? `${userName}, you` : 'You'} have {naira(START_CASH)} and a stall in a busy market.
          Beat your rivals, read the news, and grow your money over {GAME_DAYS} market days.
        </p>
      </div>

      <div className="md-steps">
        <div className="md-step">
          <div className="md-step-num" aria-hidden="true">🌅</div>
          <div><strong>Morning: plan</strong>
          <p className="md-muted">Read the news, check the other sellers' prices, set your price and buy stock.</p></div>
        </div>
        <div className="md-step">
          <div className="md-step-num" aria-hidden="true">🛒</div>
          <div><strong>Market: watch</strong>
          <p className="md-muted">Every shopper has their own budget. They pick the best deal, or walk away if it's too expensive.</p></div>
        </div>
        <div className="md-step">
          <div className="md-step-num" aria-hidden="true">🌙</div>
          <div><strong>Evening: learn</strong>
          <p className="md-muted">See your profit, where your shoppers went, and why. Then do better tomorrow.</p></div>
        </div>
      </div>

      <h2 className="md-title" style={{ fontSize: 20, marginBottom: 10 }}>What will you sell?</h2>
      <div className="md-products">
        {Object.values(PRODUCTS).map((p) => (
          <button key={p.id} className={`md-product ${choice === p.id ? 'selected' : ''}`} onClick={() => setChoice(p.id)} aria-pressed={choice === p.id}>
            <span className="md-product-emoji" aria-hidden="true">{p.emoji}</span>
            <div className="md-spread" style={{ marginTop: 2 }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{p.name}</span>
              <span className="md-tag">{p.difficulty}</span>
            </div>
            <p className="md-muted" style={{ margin: '4px 0 8px' }}>{p.blurb}</p>
            <div className="md-faint" style={{ fontSize: 12 }}>
              Costs about {naira(p.wholesale)} per {p.unit} · Stall fee {naira(p.stallFee)}/day
            </div>
          </button>
        ))}
      </div>

      <div className="md-actionbar md-actionbar-center">
        <button className="md-btn md-btn-primary md-btn-big" onClick={() => onStart(choice)}>
          Open my {PRODUCTS[choice].name.toLowerCase()} stall →
        </button>
      </div>
    </div>
  );
}
