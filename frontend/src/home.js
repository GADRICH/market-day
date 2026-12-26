// The live market at the top of the home page (templates/pages/marketing/landing.html).
// The visitor sets a price, and as they scroll the real game engine decides who
// buys. Without 3D the page keeps its pictures and still reads the same.
import { newGame, startDay, runDay } from './engine/market.js';
import { PRODUCTS } from './engine/products.js';
import { naira } from './format.js';

const root = document.querySelector('[data-tour]');
const $ = (name) => root.querySelector(`[data-${name}]`);
const STOCK = 60;
const SECONDS = 34; // how long a market day lasts
const PEOPLE = 44; // drawn; each stands for a few shoppers
const LOW = 60;
const HIGH = 200;

const product = PRODUCTS.puffpuff;
const game = startDay(newGame('puffpuff', 4));
const names = { tunde: 'Mama Tunde', chidi: 'Chidi', bola: 'Bola' };
const NO = { too_expensive: ['E too cost!', 'Too expensive!', 'Abeg reduce am!', 'I no go buy.'], sold_out: ['Ah, sold out!', 'E don finish?'] };

let price = 105;
let day = null;
let tour = null;
let still = false; // no 3D: nobody walks, so the counts show how the day ends
let sold = {};

// Runs the day at this price and works out what the evening will say.
function plan() {
  const { report } = runDay(game, { price, buy: STOCK, upgrades: [] });
  const count = (stall, outcome) => report.timeline.filter((s) => s.stall === stall && s.outcome === outcome).length;
  const mine = count('you', 'bought');
  const stockCost = STOCK * report.wholesale;
  const best = Object.keys(names).map((id) => ({ id, n: count(id, 'bought'), price: game.today.plans[id].price })).sort((a, b) => b.n - a.n)[0];
  day = { report, mine, stockCost, best, dear: count('you', 'too_expensive'), profit: mine * price - stockCost - product.stallFee };
}

// A fair sample of the day's shoppers, in groups that add up to everyone.
function crowd() {
  const all = day.report.timeline;
  const kinds = {};
  for (const s of all) (kinds[`${s.stall}:${s.outcome}`] ||= []).push(s);
  return Object.values(kinds).flatMap((list) => {
    const n = Math.max(1, Math.round((list.length * PEOPLE) / all.length));
    return Array.from({ length: n }, (_, k) => {
      const s = list[Math.floor(((k + 0.5) * list.length) / n)];
      const stands = Math.floor(((k + 1) * list.length) / n) - Math.floor((k * list.length) / n);
      const words = s.outcome === 'bought' ? (s.stall === 'you' ? `+${stands} packs` : null) : NO[s.outcome]?.[k % NO[s.outcome].length];
      return { ...s, stands, words, arrive: s.t * SECONDS };
    });
  }).sort((a, b) => a.arrive - b.arrive);
}

function sellers() {
  const { plans } = game.today;
  const left = (id, stock) => Math.max(0, stock - (sold[id] || 0)) / STOCK;
  return [
    { id: 'you', look: 'female', name: 'Your stall', price, stock: left('you', STOCK) },
    ...Object.keys(names).map((id) => ({ id, look: id, name: names[id], price: plans[id].price, stock: left(id, plans[id].stock) })),
  ];
}

function write() {
  const yours = still ? day.mine : sold.you || 0;
  for (const el of root.querySelectorAll('[data-price]')) el.textContent = naira(price);
  $('sold').textContent = `${yours} of ${STOCK}`;
  $('money').textContent = naira(yours * price);
  $('less').disabled = price <= LOW;
  $('more').disabled = price >= HIGH;
  const keep = price - game.today.wholesale;
  $('keep').textContent = `Each pack cost you ${naira(game.today.wholesale)}, so you keep ${naira(keep)} on every sale. Mama Tunde is selling at ${naira(game.today.plans.tunde.price)}.`;
  const p = $('profit');
  p.textContent = `${day.profit < 0 ? '−' : '+'}${naira(Math.abs(day.profit))}`;
  p.classList.toggle('loss', day.profit < 0);
  $('why').textContent = `You sold ${day.mine} of ${STOCK} packs at ${naira(price)}. ${day.dear ? `${day.dear} ${day.dear === 1 ? 'shopper' : 'shoppers'} thought that was too much. ` : ''}${names[day.best.id]} sold ${day.best.n} at ${naira(day.best.price)}.`;
  $('sums').textContent = `${naira(day.mine * price)} in sales, less ${naira(day.stockCost)} for stock and ${naira(product.stallFee)} for the stall.`;
}

function show() {
  tour?.show({ view: 'home', product: 'puffpuff', weather: 'sunny', sellers: sellers() });
}

function decide(s) {
  if (s.run !== day || s.outcome !== 'bought') return; // still walking home from before the price changed
  sold[s.stall] = (sold[s.stall] || 0) + s.stands;
  write();
  show();
}

function newDay(first) {
  sold = {};
  write();
  show();
  if (!tour) return;
  const people = crowd().map((s) => ({ ...s, run: day }));
  if (first) tour.startDay(people, decide);
  else tour.more(people);
}

function setPrice(next) {
  price = Math.max(LOW, Math.min(HIGH, next));
  plan();
  newDay(false);
}

// Which stop the page is scrolled to, from 0 to 3.
const stops = [...root.querySelectorAll('[data-stop]')];
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function scrolled() {
  const h = window.innerHeight;
  let at = 0;
  stops.forEach((el, i) => {
    if (!i) return;
    const top = el.getBoundingClientRect().top;
    at += Math.max(0, Math.min(1, 1 - top / h));
  });
  if (calm) at = Math.round(at);
  root.dataset.at = Math.round(at);
  root.style.setProperty('--dusk', Math.max(0, Math.min(1, (at - 2.15) / 0.7)).toFixed(3));
  if (tour) {
    tour.to = at;
    if (calm) tour.at = at;
  }
  document.querySelector('.lp-nav')?.classList.toggle('is-over', root.getBoundingClientRect().bottom > 80 && at < 0.4);
}

plan();
write();
root.classList.add('is-ready');
$('less').addEventListener('click', () => setPrice(price - 5));
$('more').addEventListener('click', () => setPrice(price + 5));
window.addEventListener('scroll', scrolled, { passive: true });
window.addEventListener('resize', scrolled);
scrolled();

async function start() {
  try {
    const fonts = Promise.race([document.fonts.load('800 40px Grandstander'), new Promise((r) => { setTimeout(r, 2500); })]);
    const [{ Tour }] = await Promise.all([import('./world3d/tour.js'), fonts]);
    tour = new Tour();
    window.__tour?.(tour); // for taking the pictures
    tour.attach($('canvas'), $('labels'), () => { // too slow, or the phone took the 3D away
      root.classList.remove('is-live');
      tour.detach();
      tour = null;
      still = true;
      write();
    });
    newDay(true);
    scrolled();
    tour.at = tour.to;
    if (!tour) return;
    const step = tour.step.bind(tour);
    tour.step = (dt) => { // when everyone has been, the next day starts
      step(dt);
      if (tour?.day && !tour.day.queue.length && tour.people.length < 6) newDay(false);
    };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !calm && tour) tour.pointer = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    });
    root.classList.add('is-live');
  } catch {
    tour = null; // no 3D here: the pictures stay
    still = true;
    write();
  }
}
start();
