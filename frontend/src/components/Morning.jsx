import { useMemo, useState } from 'react';
import { upgradesFor, roundPrice, usualDemand } from '../engine/products.js';
import { maxAffordable, isIllegal, fineFor } from '../engine/market.js';
import { cashToSpend, unitCostOf, MAX_HELPERS } from '../engine/business.js';
import { STYLE_LABEL } from '../engine/rivals.js';
import { morningTip, wantsText } from '../engine/insights.js';
import { naira, plural } from '../format.js';
import { useMedia, WIDE, scrollToTop } from '../layout.js';
import MorningScene from '../art/MorningScene.jsx';
import { Face } from '../art/people.jsx';
import { Icon } from '../art/icons.jsx';
import { playTap } from '../sound.js';
import { questionFor } from '../engine/predict.js';
import { ConceptChip, ConceptModal } from './Concept.jsx';
import Predict from './Predict.jsx';

const rulesOf = (game) => game.today.conditions.rules || { cap: null, floor: null, tax: 0 };

// Yesterday's price, moved inside the law if there is a new limit.
function defaultPrice(game, product) {
  const last = game.history[game.history.length - 1];
  const { cap, floor } = rulesOf(game);
  const price = last ? last.price : roundPrice(game.today.wholesale * 1.8, product);
  return Math.max(floor || 0, Math.min(cap || Infinity, price));
}

function defaultBuy(game, product) {
  const last = game.history[game.history.length - 1];
  const guess = last ? Math.round(last.sold * 1.05) : Math.round(usualDemand(product) * 0.2);
  return Math.max(0, guess - game.stock);
}

const helpersText = (n) => (n === 0 ? 'nobody to help' : `${n} ${n === 1 ? 'helper' : 'helpers'}`);

// Week 3: what the offer of the day says, and what saying yes means.
function offerText(offer, product) {
  switch (offer.id) {
    case 'LOAN': return { text: <>You would get <strong>{naira(offer.amount)}</strong> now and pay back <strong>{naira(offer.owed)}</strong> on day {offer.dueDay}.</>, yes: 'Borrow it', no: 'No loan' };
    case 'BIG_ORDER': return { text: <>They will pay <strong>{naira(offer.price)}</strong> each for <strong>{plural(offer.units, product.unit, product.units)}</strong>. You can buy extra stock for them.</>, yes: 'Take the order', no: 'Say no' };
    case 'RATE_RISE': return { text: <>Put <strong>{naira(offer.save)}</strong> in the bank today and get <strong>{naira(offer.pays)}</strong> back on day {offer.dueDay}.</>, yes: 'Save it', no: 'Keep my cash' };
    case 'THIEVES': return { text: <>It happens about one day in four, and they take half your sales. Insurance costs <strong>{naira(offer.cost)}</strong>.</>, yes: 'Insure', no: 'Take the risk' };
    default: return { text: <>It costs <strong>{naira(offer.cost)}</strong>, and more shoppers will notice you today.</>, yes: 'Pay for it', no: 'No advert' };
  }
}

function quickStepper({ value, minus, plus, naira: money, label, ...input }) {
  return (
    <div className="md-stepper">
      <button className="md-round" onClick={minus[1]} aria-label={minus[0]}>−</button>
      <label>{money && <span className="md-naira" aria-hidden="true">₦</span>}<input type="number" inputMode="numeric" value={value} aria-label={label} style={{ width: `${Math.max(2, String(value).length) + 0.4}ch` }} {...input} /></label>
      <button className="md-round" onClick={plus[1]} aria-label={plus[0]}>+</button>
    </div>
  );
}

export default function Morning({ game, product, onOpenMarket }) {
  const today = game.today;
  const [price, setPrice] = useState(() => defaultPrice(game, product));
  const [buy, setBuy] = useState(() => Math.min(defaultBuy(game, product), maxAffordable(game)));
  const [chosen, setChosen] = useState([]);
  const [helpers, setHelpers] = useState(() => game.history[game.history.length - 1]?.business?.helpers || 0);
  const [deal, setDeal] = useState(false); // yes to today's offer
  const [step, setStep] = useState(0);
  const [asking, setAsking] = useState(false);
  const [concept, setConcept] = useState(null);
  const wide = useMedia(WIDE);

  const upgrades = upgradesFor(product);
  const upgradeSpend = chosen.reduce((s, id) => s + upgrades.find((u) => u.id === id).cost, 0);
  const { business } = today; // Weeks 3 and 4
  const hiring = !!business?.capacities; // Week 3
  const maxBuy = maxAffordable(game, chosen, deal);
  const buyClamped = Math.min(buy, maxBuy);
  const unitCost = unitCostOf(today, buyClamped);
  const stockSpend = buyClamped * unitCost;
  const cashLeft = cashToSpend(game, deal) - upgradeSpend - stockSpend;
  const rules = rulesOf(game);
  const illegal = isIllegal(price, rules);
  const margin = price - unitCost - rules.tax;
  const wages = business ? helpers * business.wage : 0;
  const nightFees = product.stallFee + wages; // paid whatever you sell
  const breakEven = margin > 0 ? Math.ceil((nightFees + (deal ? business.offer.cost : 0)) / margin) : null;
  const canServe = hiring ? business.capacities[helpers] : null;
  const ordered = deal && business.offer.id === 'BIG_ORDER' ? business.offer.units : 0;
  const toSell = game.stock + buyClamped;
  const unsoldNote = product.perishable
    ? `Anything unsold ${game.upgrades.includes('cooler') || chosen.includes('cooler') ? 'mostly keeps in your cool box' : 'spoils tonight'}.`
    : game.day < game.days
      ? `Unsold ${product.units} keep for tomorrow.`
      : `This is the last day. Unsold ${product.units} count in your final total at the price you paid.`;

  const rivals = game.rivals.filter((r) => r.active && today.plans[r.id]);
  const rivalPrices = rivals.map((r) => today.plans[r.id].price);
  const avgRival = rivalPrices.length ? Math.round(rivalPrices.reduce((a, b) => a + b, 0) / rivalPrices.length) : null;
  const cheapest = rivalPrices.length ? Math.min(...rivalPrices) : null;

  const sliderMin = product.priceStep;
  const sliderMax = Math.min(product.maxPrice, roundPrice(Math.max(today.wholesale * 4, price * 1.2), product));
  const tip = useMemo(() => morningTip(game, product), [game, product]);

  const setPriceSafe = (v) => setPrice(Math.max(product.priceStep, Math.min(product.maxPrice, roundPrice(Number(v) || 0, product))));
  // The buttons and the slider make a sound. Typing a number doesn't.
  const choosePrice = (v) => { playTap(v >= price); setPriceSafe(v); };
  const setBuySafe = (v) => setBuy(Math.max(0, Math.min(maxBuy, Math.floor(Number(v) || 0))));
  const chooseBuy = (v) => { playTap(v >= buyClamped); setBuySafe(v); };
  const toggleUpgrade = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const wholesaleChange = unitCost < today.wholesale ? 0 : today.wholesale - today.prevWholesale;

  const scrollTopSoon = () => setTimeout(scrollToTop, 0);
  const go = (i) => { setStep(i); scrollTopSoon(); };
  const decision = { price, buy: buyClamped, upgrades: chosen, ...(business && { helpers, deal }) };
  const open = () => setAsking(true);
  const popups = (
    <>
      {asking && <Predict question={questionFor(game, decision)} onAnswer={(choice) => onOpenMarket(decision, choice)} onBack={() => setAsking(false)} />}
      {concept && <ConceptModal id={concept} onClose={() => setConcept(null)} />}
    </>
  );

  const offerCost = business?.offer?.cost || 0;
  const needed = offerCost + (business?.offer?.save || 0);
  const cannotPay = !deal && game.cash - upgradeSpend < needed;
  const sayNo = () => {
    setDeal(false);
    if (upgradeSpend > game.cash) setChosen([]); // they were going to be paid for with the loan
  };
  const offerButtons = business?.offer && (
    <div className="md-offer" role="group" aria-label="Your answer">
      <button aria-pressed={deal} disabled={cannotPay} onClick={() => setDeal(true)}>{offerText(business.offer, product).yes}</button>
      <button aria-pressed={!deal} onClick={sayNo}>{offerText(business.offer, product).no}</button>
      {cannotPay && <span>You don't have {naira(needed)} to spare.</span>}
    </div>
  );
  const helperNote = hiring && (
    <>
      You can serve <strong>{canServe}</strong> shoppers{product.mostEach > 1 && <>, about {Math.round((canServe * (1 + product.mostEach)) / 2)} {product.units}</>}.{' '}
      {helpers > 0 ? <>Wages tonight: {naira(wages)}.</> : <>A helper costs {naira(business.wage)} a day.</>}
    </>
  );
  const setHelpersSafe = (n) => setHelpers(Math.max(0, Math.min(MAX_HELPERS, n)));
  const chooseHelpers = (n) => { playTap(n >= helpers); setHelpersSafe(n); };

  // ── Sections (shown all at once on laptops, one step at a time on phones) ──
  const law = rules.cap ? <>By law, nobody may charge more than <strong>{naira(rules.cap)}</strong> today.</>
    : rules.floor ? <>By law, nobody may charge less than <strong>{naira(rules.floor)}</strong> today.</>
      : rules.tax ? <>You owe the government <strong>{naira(rules.tax)}</strong> on each {product.unit} you sell today.</> : null;
  const lawAlert = illegal && (
    <p className="md-alert bad" role="status">{naira(price)} is against the law. An inspector comes about half the time, and the fine is {naira(fineFor(product))}.</p>
  );

  const quiet = today.news.length === 0 && today.marketNews.length === 0;
  const news = (
    <section className="md-newsboard" aria-label="Morning news">
      {quiet && (
        <div className="md-news"><Icon name="calm" size={52} /><div><h3>A normal market day</h3><p>Nothing unusual is happening.</p></div></div>
      )}
      {today.news.map((n) => (
        <div key={n.id} className="md-news">
          <Icon name={n.id} size={52} />
          <div>
            <h3>{n.title}{!n.startsToday && ' (continues)'}</h3>
            {n.kind === 'rule' || n.id === 'TAX'
              ? <p>{n.startsToday && n.headline} {law}</p>
              : <p>{n.headline} {n.id === 'BULK_PRICE'
                ? <strong>Buy {business.bulk.min} or more and each {product.unit} costs {naira(business.bulk.price)} instead of {naira(today.wholesale)}.</strong>
                : business?.offer?.id === n.id ? offerText(business.offer, product).text : <strong>{n.effect}</strong>}</p>}
            {business?.offer?.id === n.id && offerButtons}
            {n.startsToday && <ConceptChip id={n.concept} onOpen={setConcept} />}
          </div>
        </div>
      ))}
      {today.marketNews.map((n) => (
        <div key={n.title} className="md-news"><Icon name={n.concept} size={52} /><div><h3>{n.title}</h3><p>{n.text}</p><ConceptChip id={n.concept} onOpen={setConcept} /></div></div>
      ))}
      <p className="md-crowd">
        Crowd today: <strong>{today.crowd.label.toLowerCase()}</strong>.
        {business?.owed > 0 && <> You owe the bank <strong>{naira(business.owed)}</strong> on day {game.loan.dueDay}.</>}
        {game.savings && <> The bank will pay you <strong>{naira(game.savings.pays)}</strong> on day {game.savings.dueDay}.</>}
        {today.upcoming.map((u) => <span key={u.id}> Coming {u.inDays === 1 ? 'tomorrow' : `in ${u.inDays} days`}: <strong>{u.title.toLowerCase()}</strong>.</span>)}
      </p>
    </section>
  );

  const sellersList = (
    <section aria-label="Other sellers' prices today">
      <h2 className="md-h2">What the others charge</h2>
      <ul className="md-sellers">
        {rivals.map((r) => (
          <li key={r.id}>
            <Face who={r.id} size={48} />
            <span><strong>{r.name}</strong><span className="md-muted">{STYLE_LABEL[r.style]}{r.joinedDay === today.day && r.joinedDay > 1 ? ', new today' : ''}</span></span>
            <span className="md-board">{naira(today.plans[r.id].price)}</span>
          </li>
        ))}
      </ul>
      <p className="md-hint">Shoppers compare the stalls they notice and buy the best deal. {wantsText(product)}{rivals.some((r) => r.id === 'chidi') && " Chidi's product is better, so some shoppers will pay extra for it."}</p>
    </section>
  );

  const coach = <div className="md-coach"><Icon name="coach" size={52} /><p><strong>Tip:</strong> {tip}</p></div>;

  const costLine = (
    <p className="md-cost">
      Today each {product.unit} costs you <strong>{naira(unitCost)}</strong>{unitCost < today.wholesale && ', the bulk price'}
      {wholesaleChange !== 0 && <span className={wholesaleChange > 0 ? 'md-bad' : 'md-good'}>, {naira(Math.abs(wholesaleChange))} {wholesaleChange > 0 ? 'more' : 'less'} than before</span>}.{rules.tax > 0 && <> You also pay {naira(rules.tax)} tax on each one you sell.</>}
      {business?.bulk && unitCost === today.wholesale && <> Buy {business.bulk.min} or more and it is {naira(business.bulk.price)}.</>}
    </p>
  );

  const priceField = (
    <section className="md-field">
      <h2 className="md-h2">What will you charge?</h2>
      <div className="md-stepper">
        <button className="md-round" onClick={() => choosePrice(price - product.priceStep)} aria-label="Lower price">−</button>
        <label><span className="md-naira" aria-hidden="true">₦</span><input type="number" inputMode="numeric" value={price} min={product.priceStep} step={product.priceStep} onChange={(e) => setPrice(Number(e.target.value))} onBlur={(e) => setPriceSafe(e.target.value)} aria-label="Selling price in naira" style={{ width: `${Math.max(3, String(price).length) + 0.6}ch` }} /></label>
        <button className="md-round" onClick={() => choosePrice(price + product.priceStep)} aria-label="Raise price">+</button>
      </div>
      <p className="md-unit">for one {product.unit}</p>
      <input className="md-range" type="range" min={sliderMin} max={sliderMax} step={product.priceStep} value={Math.min(price, sliderMax)} onChange={(e) => choosePrice(Number(e.target.value))} aria-label="Price slider" />
      <p className="md-hint">
        {margin > 0
          ? <>You keep <strong>{naira(margin)}</strong> on each {product.unit}. {cheapest !== null && price > cheapest && <>The cheapest seller charges {naira(cheapest)}.</>}</>
          : <strong className="md-bad">This is below what each {product.unit} costs you. You lose {naira(-margin)} on each one.</strong>}
      </p>
      {!rules.tax && law && <p className="md-hint">{law}</p>}
      {lawAlert}
      {avgRival && <button className="md-pill" onClick={() => choosePrice(avgRival)}>Match the average, {naira(avgRival)}</button>}
    </section>
  );

  const lastSold = game.history.length ? game.history[game.history.length - 1].sold : null;
  const stockField = (
    <section className="md-field">
      <h2 className="md-h2">How many {product.units}?</h2>
      <div className="md-stepper">
        <button className="md-round" onClick={() => chooseBuy(buyClamped - 1)} aria-label="Buy fewer">−</button>
        <label><input type="number" inputMode="numeric" value={buyClamped} min={0} max={maxBuy} onChange={(e) => setBuySafe(e.target.value)} aria-label={`Number of ${product.units} to buy`} style={{ width: `${Math.max(3, String(buyClamped).length) + 0.6}ch` }} /></label>
        <button className="md-round" onClick={() => chooseBuy(buyClamped + 1)} aria-label="Buy more">+</button>
      </div>
      <p className="md-unit">to buy this morning{product.packOf && `, with ${product.packOf} ${product.name.toLowerCase()}s in each`}{game.stock > 0 && `, plus ${game.stock} left from yesterday`}</p>
      <p className="md-hint">
        That costs <strong>{naira(stockSpend)}</strong>. You will have {plural(toSell, product.unit, product.units)} to sell.
        {lastSold !== null && <> Yesterday you sold {lastSold}.</>}
        {' '}{unsoldNote}
      </p>
      <div className="md-row">
        {lastSold !== null && <button className="md-pill" onClick={() => chooseBuy(lastSold - game.stock)}>Same as yesterday's sales</button>}
        <button className="md-pill" onClick={() => chooseBuy(maxBuy)}>All I can afford, {maxBuy}</button>
      </div>
    </section>
  );

  // Phones: price and stock together, small enough to see both under the stall.
  const quickSet = (
    <section className="md-quick" aria-label="Your price and stock">
      <div>
        <h2>Price</h2>
        {quickStepper({ value: price, minus: ['Lower price', () => choosePrice(price - product.priceStep)], plus: ['Raise price', () => choosePrice(price + product.priceStep)], naira: true, label: 'Selling price in naira', onChange: (e) => setPrice(Number(e.target.value)), onBlur: (e) => setPriceSafe(e.target.value) })}
        <p>
          {illegal
            ? <strong className="md-bad">{rules.cap ? `Over the legal limit of ${naira(rules.cap)}` : `Under the legal limit of ${naira(rules.floor)}`}. If caught, you pay {naira(fineFor(product))}.</strong>
            : margin > 0
              ? <>{rules.tax > 0 ? <>Cost {naira(today.wholesale)}, tax {naira(rules.tax)}</> : <>Costs you {naira(unitCost)}{unitCost < today.wholesale && ' in bulk'}</>}. You keep <strong>{naira(margin)}</strong> on each.</>
              : <strong className="md-bad">Costs you {naira(unitCost)}. You {margin < 0 ? `lose ${naira(-margin)}` : 'make nothing'} on each.</strong>}
        </p>
      </div>
      <div>
        <h2>{product.units[0].toUpperCase() + product.units.slice(1)}{product.packOf && <small>{product.packOf} {product.name.toLowerCase()}s each</small>}</h2>
        {quickStepper({ value: buyClamped, minus: ['Buy fewer', () => chooseBuy(buyClamped - 1)], plus: ['Buy more', () => chooseBuy(buyClamped + 1)], label: `Number of ${product.units} to buy`, onChange: (e) => setBuySafe(e.target.value) })}
        <p>
          {game.stock > 0 && <>{toSell} to sell with yesterday's {game.stock}. </>}
          Costs {naira(stockSpend)}. Cash left <strong className={cashLeft < nightFees ? 'md-bad' : ''}>{naira(cashLeft)}</strong>.
        </p>
      </div>
      {hiring && (
        <div>
          <h2>Helpers</h2>
          {quickStepper({ value: helpers, minus: ['Fewer helpers', () => chooseHelpers(helpers - 1)], plus: ['More helpers', () => chooseHelpers(helpers + 1)], label: 'Number of helpers today', onChange: (e) => setHelpersSafe(Math.floor(Number(e.target.value) || 0)) })}
          <p>{helperNote}</p>
        </div>
      )}
    </section>
  );

  // Laptops: helpers sit above the price and stock.
  const helpersField = hiring && (
    <section>
      <h2 className="md-h2">Helpers today</h2>
      <div className="md-offer" role="group" aria-label="Helpers today">
        {business.capacities.map((n, i) => (
          <button key={n} aria-pressed={helpers === i} onClick={() => chooseHelpers(i)}>{i === 0 ? 'Nobody' : helpersText(i)}: serve {n}</button>
        ))}
      </div>
      <p className="md-hint">{helperNote}</p>
    </section>
  );

  const upgradesField = (
    <section>
      <h2 className="md-h2">Improve your stall <span className="md-muted">if you want to</span></h2>
      <div className="md-upgrades">
        {upgrades.map((u) => {
          const owned = game.upgrades.includes(u.id);
          const picked = chosen.includes(u.id);
          const affordable = picked || cashToSpend(game, deal) - upgradeSpend >= u.cost;
          return (
            <button key={u.id} className={`md-upgrade ${owned ? 'owned' : picked ? 'chosen' : ''}`} onClick={() => !owned && (affordable || picked) && toggleUpgrade(u.id)} disabled={owned || (!affordable && !picked)} aria-pressed={picked}>
              <Icon name={u.id === 'quality' && product.id === 'chargers' ? 'packaging' : u.id} size={56} />
              <span className="md-upgrade-text"><strong>{u.name}</strong>{u.effect}</span>
              <span className="md-upgrade-cost">{owned ? 'Yours' : picked ? 'Added' : naira(u.cost)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  const alerts = (
    <>
      {cashLeft < nightFees && (
        <p className="md-alert bad">If you sell nothing, you will not have enough cash for tonight's {naira(nightFees)} {wages ? 'stall fee and wages' : 'stall fee'}, and your business will go bust.</p>
      )}
      {!wide && lawAlert}
      {ordered > toSell && <p className="md-alert">The wedding wants {ordered}, but you will only have {toSell}. They will take what you have.</p>}
      {toSell === 0 && <p className="md-alert">You have nothing to sell. You will still pay the stall fee.</p>}
    </>
  );
  const summary = (
    <section>
      <h2 className="md-h2">Ready?</h2>
      <dl className="md-sums">
        <div><dt>Cash now</dt><dd>{naira(game.cash)}</dd></div>
        <div><dt>{buyClamped} {buyClamped === 1 ? product.unit : product.units} at {naira(unitCost)}</dt><dd>−{naira(stockSpend)}</dd></div>
        {upgradeSpend > 0 && <div><dt>Improvements</dt><dd>−{naira(upgradeSpend)}</dd></div>}
        {deal && business.offer.save && <div><dt>Into savings</dt><dd>−{naira(business.offer.save)}</dd></div>}
        {deal && business.offer.amount && <div><dt>Bank loan</dt><dd>{naira(business.offer.amount)}</dd></div>}
        {deal && offerCost > 0 && <div><dt>{business.offer.id === 'THIEVES' ? 'Insurance' : 'Advert'}</dt><dd>−{naira(offerCost)}</dd></div>}
        <div className="total"><dt>Left when the market opens</dt><dd>{naira(cashLeft)}</dd></div>
      </dl>
      <p className="md-hint">
        Tonight's stall fee is {naira(product.stallFee)}{wages > 0 && <>, and wages are {naira(wages)}</>}.
        {breakEven !== null && <> Sell at least <strong>{plural(breakEven, product.unit, product.units)}</strong> to cover it. That is your break-even.</>}
      </p>
      {alerts}
    </section>
  );

  const scene = (
    <MorningScene product={product} price={price} stock={toSell} weather={today.weather} rivals={rivals.map((r) => ({ id: r.id, name: r.name, price: today.plans[r.id].price, stock: today.plans[r.id].stock }))} />
  );

  // ── Laptop: everything on one screen ──
  if (wide) {
    return (
      <div>
        {scene}
        <div className="md-body">
          <div className="md-cols md-cols-news">{news}{coach}</div>
          {costLine}
          {helpersField}
          <div className="md-cols md-cols-3">
            {priceField}
            {stockField}
            <div>
              {summary}
              <button className="md-btn md-btn-primary md-btn-big md-btn-block" onClick={open}>Open the market</button>
            </div>
          </div>
          <div className="md-section">{upgradesField}</div>
          <div className="md-section">{sellersList}</div>
        </div>
        {popups}
      </div>
    );
  }

  // ── Phone / tablet: one short step at a time ──
  const steps = [
    { label: 'News', next: 'Next: price and stock' },
    { label: 'Price and stock', next: 'Next: check' },
    { label: 'Check', next: 'Open the market' },
  ];
  const last = step === steps.length - 1;

  return (
    <div>
      {(step === 0 || (step === 1 && !hiring)) && scene /* Week 3 needs the room for helpers */}
      <div className="md-tabs" role="tablist" aria-label="Plan your day">
        {steps.map((s, i) => (
          <button key={s.label} role="tab" aria-selected={step === i} className={step === i ? 'on' : i < step ? 'done' : ''} onClick={() => go(i)}>{s.label}</button>
        ))}
      </div>
      <div className="md-body">
        {step === 0 && <div className="md-stack">{news}{coach}{sellersList}</div>}
        {step === 1 && (
          <>
            {quickSet}
            {illegal ? <p className="md-hint md-quick-hint">An inspector comes about half the time.</p> : !rules.tax && law && <p className="md-hint md-quick-hint">{law}</p>}
            <p className="md-hint md-quick-hint">
              {wages > 0 ? <>Tonight you pay {naira(nightFees)} for your stall and wages.</> : <>Tonight's stall fee is {naira(product.stallFee)}.</>}
              {breakEven !== null && <> Sell at least <strong>{plural(breakEven, product.unit, product.units)}</strong> to cover it.</>}
              {lastSold !== null && <> Yesterday you sold {lastSold}.</>}
              {' '}{unsoldNote}
            </p>
            <div className="md-row md-quick-pills">
              {avgRival && <button className="md-pill" onClick={() => choosePrice(avgRival)}>Match the average, {naira(avgRival)}</button>}
              {lastSold !== null && <button className="md-pill" onClick={() => chooseBuy(lastSold - game.stock)}>Buy yesterday's sales</button>}
              <button className="md-pill" onClick={() => chooseBuy(maxBuy)}>Buy all I can, {maxBuy}</button>
            </div>
            <ul className="md-strip" aria-label="Other sellers' prices">
              {rivals.map((r) => <li key={r.id}><Face who={r.id} size={36} /><span>{r.name.replace(' Deluxe', '')}<strong>{naira(today.plans[r.id].price)}</strong></span></li>)}
            </ul>
            {costLine}
          </>
        )}
        {step === 2 && <div className="md-stack">{upgradesField}{summary}</div>}
      </div>

      <div className="md-actionbar">
        {step > 0 && <button className="md-btn md-btn-big" onClick={() => go(step - 1)}>Back</button>}
        <button className="md-btn md-btn-primary md-btn-big" onClick={() => (last ? open() : go(step + 1))}>{steps[step].next}</button>
      </div>
      {popups}
    </div>
  );
}
