import { useCallback, useEffect, useState } from 'react';
import { newGame, startDay, runDay } from './engine/market.js';
import { PRODUCTS, GAME_VERSION } from './engine/products.js';
import Intro from './components/Intro.jsx';
import Hud from './components/Hud.jsx';
import Morning from './components/Morning.jsx';
import MarketScene, { stockAndCash } from './components/MarketScene.jsx';
import Evening from './components/Evening.jsx';
import EndScreen from './components/EndScreen.jsx';
import { scrollToTop } from './layout.js';
import { sendResult } from './save.js';
import { loadStage } from './components/Market3D.jsx';
import { AvatarContext, loadAvatar, saveAvatar } from './avatar.js';
import AvatarPicker from './components/AvatarPicker.jsx';

// Phases: intro → morning → market → evening → (morning … ) → end
// The game is saved in the browser after every step, so a refresh never loses progress.

const storageKey = (uid) => `market-day:v1:${uid || 'guest'}`;

function loadGame(uid) {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const g = JSON.parse(raw);
    if (g.version !== GAME_VERSION) return null;
    if (!g.over && !g.today) return startDay(g);
    return g;
  } catch {
    return null;
  }
}

// True if this browser holds an unsaved game from before the rules changed.
function hasOldGame(uid) {
  try {
    const g = JSON.parse(localStorage.getItem(storageKey(uid)));
    return !!g && g.version !== GAME_VERSION && !g.savedAt;
  } catch {
    return false;
  }
}

export default function App({ config }) {
  const [oldGame] = useState(() => hasOldGame(config.userId)); // read before the game below is stored over it
  const [game, setGame] = useState(() => loadGame(config.userId));
  const [phase, setPhase] = useState(() => (game ? (game.over ? 'end' : 'morning') : 'intro'));
  const [pending, setPending] = useState(null); // result of runDay while the market animates
  const [live, setLive] = useState(null); // stock and cash while the market is open
  const [report, setReport] = useState(null);
  const [avatar, setAvatar] = useState(() => loadAvatar(config.userId));
  const [picking, setPicking] = useState(false); // changing character in the middle of a game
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

  const chooseAvatar = (id) => {
    setAvatar(id);
    saveAvatar(config.userId, id);
  };

  const product = game ? PRODUCTS[game.productId] : null;

  useEffect(() => { loadStage(); }, []); // fetch the 3D market before a screen asks for it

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
    setLive(stockAndCash(result.report, 0));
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
    if (!g.savedAt) {
      setSaveStatus('saving');
      const status = await sendResult(g, config);
      if (status !== 'saved') {
        setSaveStatus(status);
        return;
      }
      setGame((cur) => (cur && cur.seed === g.seed ? { ...cur, savedAt: Date.now() } : cur));
    }
    setSaveStatus('saved');
    if (config.leaderboardUrl) {
      try {
        const lb = await fetch(config.leaderboardUrl, { credentials: 'same-origin' });
        if (lb.ok) setLeaderboard(await lb.json());
      } catch {
        /* the game is saved; only the leaderboard is missing */
      }
    }
  }, [config]);

  useEffect(() => {
    if (phase === 'end' && game && saveStatus === null) saveResult(game);
  }, [phase, game, saveStatus, saveResult]);

  if (phase === 'intro' || !game) {
    return (
      <AvatarContext.Provider value={avatar}>
        <div className="md-root"><Intro oldGame={oldGame} userName={config.userName} avatar={avatar} onAvatar={chooseAvatar} onStart={start} /></div>
      </AvatarContext.Provider>
    );
  }

  return (
    <AvatarContext.Provider value={avatar}>
    <div className="md-root">
      <Hud
        game={game}
        live={phase === 'market' ? live : null}
        product={product}
        dayShown={phase === 'end' ? game.days + 1 : phase === 'evening' ? report.day : game.day}
        weather={phase === 'morning' ? game.today?.weather : phase === 'market' ? game.today?.weather : report?.weather}
      />
      {phase === 'morning' && <Morning key={game.day} game={game} product={product} onOpenMarket={openMarket} />}
      {phase === 'market' && pending && <MarketScene report={pending.report} product={product} weather={game.today?.weather} onSold={setLive} onDone={closeMarket} />}
      {phase === 'evening' && report && <Evening report={report} game={game} product={product} onNext={nextDay} />}
      {phase === 'end' && (
        <EndScreen game={game} product={product} saveStatus={saveStatus} leaderboard={leaderboard} onPlayAgain={playAgain} onRetrySave={() => setSaveStatus(null)} />
      )}
      {phase !== 'end' && (
        <div className="md-giveup">
          <button className="md-link" onClick={() => { if (window.confirm('Give up this game and start a new one?')) playAgain(); }}>
            Start a new game
          </button>
          <button className="md-link" onClick={() => setPicking(!picking)} aria-expanded={picking}>Change character</button>
          {picking && <AvatarPicker value={avatar} onChange={chooseAvatar} />}
        </div>
      )}
    </div>
    </AvatarContext.Provider>
  );
}
