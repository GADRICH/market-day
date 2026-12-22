import { useCallback, useEffect, useState } from 'react';
import { newGame, startDay, runDay, finalGrade } from './engine/market.js';
import { PRODUCTS } from './engine/products.js';
import Intro from './components/Intro.jsx';
import Hud from './components/Hud.jsx';
import Morning from './components/Morning.jsx';
import MarketScene from './components/MarketScene.jsx';
import Evening from './components/Evening.jsx';
import EndScreen from './components/EndScreen.jsx';
import { scrollToTop } from './layout.js';

// Phases: intro → morning → market → evening → (morning … ) → end
// The game is saved in the browser after every step, so a refresh never loses progress.

const storageKey = (uid) => `market-day:v1:${uid || 'guest'}`;

function loadGame(uid) {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const g = JSON.parse(raw);
    if (g.version !== 1) return null;
    if (!g.over && !g.today) return startDay(g);
    return g;
  } catch {
    return null;
  }
}

export default function App({ config }) {
  const [game, setGame] = useState(() => loadGame(config.userId));
  const [phase, setPhase] = useState(() => (game ? (game.over ? 'end' : 'morning') : 'intro'));
  const [pending, setPending] = useState(null); // result of runDay while the market animates
  const [report, setReport] = useState(null);
  const [saveStatus, setSaveStatus] = useState(null);
  const [leaderboard, setLeaderboard] = useState(null);

  useEffect(() => {
    try {
      if (game) localStorage.setItem(storageKey(config.userId), JSON.stringify(game));
      else localStorage.removeItem(storageKey(config.userId));
    } catch {
      /* storage full or blocked: the game still works, it just won't survive a refresh */
    }
  }, [game, config.userId]);

  const product = game ? PRODUCTS[game.productId] : null;

  const start = (productId) => {
    setGame(startDay(newGame(productId)));
    setPhase('morning');
    setSaveStatus(null);
    setLeaderboard(null);
    scrollToTop();
  };

  const openMarket = (decision) => {
    const result = runDay(game, decision);
    setPending(result);
    setPhase('market');
    scrollToTop();
  };

  const closeMarket = () => {
    setGame(pending.state);
    setReport(pending.report);
    setPending(null);
    setPhase('evening');
    scrollToTop();
  };

  const nextDay = () => {
    if (game.over) setPhase('end');
    else {
      setGame(startDay(game));
      setPhase('morning');
    }
    scrollToTop();
  };

  const playAgain = () => {
    setGame(null);
    setReport(null);
    setPhase('intro');
    scrollToTop();
  };

  // Save the finished game to the server once, then load the leaderboard.
  const saveResult = useCallback(async (g) => {
    if (!config.saveUrl) {
      setSaveStatus('offline');
      return;
    }
    const headers = { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrf || '' };
    try {
      if (!g.savedAt) {
        setSaveStatus('saving');
        const { grade } = finalGrade(g);
        const res = await fetch(config.saveUrl, {
          method: 'POST',
          headers,
          credentials: 'same-origin',
          body: JSON.stringify({
            product: g.productId,
            seed: g.seed,
            start_cash: g.startCash,
            final_cash: g.cash,
            days_played: g.history.length,
            went_bust: g.bust,
            grade,
            badges: g.badges,
            days: g.history.map((d) => ({
              day: d.day, price: d.price, bought: d.bought, sold: d.sold, spoiled: d.spoiled,
              wholesale: d.wholesale, profit: d.profit, cash: d.cashEnd, events: d.events,
              concepts: (d.insights || []).map((i) => i.concept),
            })),
          }),
        });
        if (!res.ok) throw new Error(`Save failed: ${res.status}`);
        setGame((cur) => (cur && cur.seed === g.seed ? { ...cur, savedAt: Date.now() } : cur));
      }
      setSaveStatus('saved');
      if (config.leaderboardUrl) {
        const lb = await fetch(config.leaderboardUrl, { credentials: 'same-origin' });
        if (lb.ok) setLeaderboard((await lb.json()).entries || []);
      }
    } catch {
      setSaveStatus('error');
    }
  }, [config]);

  useEffect(() => {
    if (phase === 'end' && game && saveStatus === null) saveResult(game);
  }, [phase, game, saveStatus, saveResult]);

  if (phase === 'intro' || !game) {
    return <div className="md-root"><Intro userName={config.userName} onStart={start} /></div>;
  }

  return (
    <div className="md-root">
      <Hud
        game={phase === 'market' ? { ...game, stock: game.stock } : game}
        product={product}
        dayShown={phase === 'end' ? game.days + 1 : phase === 'evening' ? report.day : game.day}
        weather={phase === 'morning' ? game.today?.weather : phase === 'market' ? game.today?.weather : report?.weather}
      />
      {phase === 'morning' && <Morning key={game.day} game={game} product={product} onOpenMarket={openMarket} />}
      {phase === 'market' && pending && <MarketScene report={pending.report} product={product} onDone={closeMarket} />}
      {phase === 'evening' && report && <Evening report={report} game={game} product={product} onNext={nextDay} />}
      {phase === 'end' && (
        <EndScreen game={game} product={product} saveStatus={saveStatus} leaderboard={leaderboard} onPlayAgain={playAgain} />
      )}
      {phase !== 'end' && (
        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <button className="md-btn md-btn-sm md-btn-ghost md-faint" onClick={() => { if (window.confirm('Give up this game and start a new one?')) playAgain(); }}>
            Start a new game
          </button>
        </div>
      )}
    </div>
  );
}
