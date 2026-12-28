import { useState } from 'react';
import { PRODUCTS, GAME_DAYS, WEEKS, usualDemand } from '../engine/products.js';
import { naira } from '../format.js';
import AvatarPicker from './AvatarPicker.jsx';
import MorningScene from '../art/MorningScene.jsx';
import { ProductArt } from '../art/market.jsx';
import { STARTING_RIVALS } from '../engine/rivals.js';

export default function Intro({ openWeek, firstWeek, oldGame, userName, avatar, onAvatar, onStart, onHowTo }) {
  const [choice, setChoice] = useState('puffpuff');
  const [week, setWeek] = useState(firstWeek || openWeek);
  const product = PRODUCTS[choice];
  const priceAt = (markup) => Math.round((product.wholesale * markup) / product.priceStep) * product.priceStep;
  return (
    <div>
      <MorningScene
        product={product} price={priceAt(1.8)} stock={Math.round(usualDemand(product) * 0.3)} weather="sunny"
        rivals={STARTING_RIVALS.map((r) => ({ id: r.id, name: r.name, price: priceAt(r.markup), stock: Math.round(usualDemand(product) * 0.2) }))}
      />
      <div className="md-body">
        <h1 className="md-title md-title-xl">{userName ? `${userName}, open your stall` : 'Open your stall'}</h1>
        <p className="md-lede">
          You have {naira(WEEKS[week].startCash)} and {GAME_DAYS} market days. Each morning you set a price and buy stock.
          Then shoppers choose between you and the other sellers. Each evening you find out why.
        </p>
        {onHowTo && <button className="md-btn md-howto" onClick={onHowTo}><span aria-hidden="true">▶</span> Watch how to play</button>}
        {oldGame && <p className="md-lede"><strong>The rules of the game have changed, so your earlier game can't be continued. Start a new one here.</strong></p>}
        <h2 className="md-h2 md-section">Choose your week</h2>
        <div className="md-weeks">
          {Object.entries(WEEKS).map(([n, w]) => {
            const locked = Number(n) > openWeek;
            return (
              <button key={n} className={`md-week ${week === Number(n) ? 'selected' : ''}`} onClick={() => setWeek(Number(n))} aria-pressed={week === Number(n)} disabled={locked}>
                <strong>Week {n}: {w.title}</strong>
                <span>{locked ? `Finish Week ${n - 1} without going bust to open this one.` : w.blurb}</span>
              </button>
            );
          })}
        </div>
        <h2 className="md-h2 md-section">Choose your character</h2>
        <AvatarPicker value={avatar} onChange={onAvatar} />
        <h2 className="md-h2 md-section">Choose what to sell</h2>
        <div className="md-products">
          {Object.values(PRODUCTS).map((p) => (
            <button key={p.id} className={`md-product ${choice === p.id ? 'selected' : ''}`} onClick={() => setChoice(p.id)} aria-pressed={choice === p.id}>
              <span className="md-product-art"><ProductArt product={p.id} size={150} /></span>
              <span className="md-product-text">
                <span className="md-product-name">{p.name}</span>
                <span className="md-product-level">{p.difficulty}</span>
                <span className="md-product-blurb">{p.blurb}</span>
                <span className="md-product-cost">Costs about {naira(p.wholesale)} per {p.unit}. The stall fee is {naira(p.stallFee)} a day.</span>
              </span>
            </button>
          ))}
        </div>
        <div className="md-actionbar md-actionbar-center">
          <button className="md-btn md-btn-primary md-btn-big" onClick={() => onStart(choice, week)}>
            Open my {product.name.toLowerCase()} stall
          </button>
        </div>
      </div>
    </div>
  );
}
