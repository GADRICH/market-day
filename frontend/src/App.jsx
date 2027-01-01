import { useCallback, useEffect, useRef, useState } from 'react';
import { newGame, startDay } from './engine/market.js';
import { playDay, isShortage } from './engine/predict.js';
import { quizFor } from './engine/quiz.js';
import { PRODUCTS, GAME_VERSION, WEEKS } from './engine/products.js';
import Intro from './components/Intro.jsx';
import Hud from './components/Hud.jsx';
import Morning from './components/Morning.jsx';
import MarketScene, { stockAndCash } from './components/MarketScene.jsx';
import Evening from './components/Evening.jsx';
import Check from './components/Check.jsx';
import EndScreen from './components/EndScreen.jsx';
import { scrollToTop } from './layout.js';
import { sendResult } from './save.js';
import { liveReporter, liveReport } from './live.js';
import { loadStage } from './components/Market3D.jsx';
import { AvatarContext, loadAvatar, saveAvatar } from './avatar.js';
import AvatarPicker from './components/AvatarPicker.jsx';
import HowToPlay from './components/HowToPlay.jsx';
import NewGame from './components/NewGame.jsx';

// Phases: intro → morning → market → evening → (morning … ) → check → end
// The game is saved in the browser after every step, so a refresh never loses progress.

const storageKey = (uid) => `market-day:v1:${uid || 'guest'}`;

function loadGame(uid) {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const g = JSON.parse(raw);
    if (g.version !== GAME_VERSION) return null;
    // Games begun before 28 December 2026 called a shortage a surplus. The server would not agree.
    for (const d of g.history) if (d.guess?.concept === 'surplus' && isShortage(d)) d.guess.concept = 'shortage';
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

// Games saved before the check existed go straight to the results.
const needsCheck = (g) => !g.quiz && !g.checkDone && !(g.savedAt && !g.history.some((d) => d.ideas)) && quizFor(g).length > 0;

export default function App({ config }) {
  const [oldGame] = useState(() => hasOldGame(config.userId)); // read before the game below is stored over it
  const [game, setGame] = useState(() => loadGame(config.userId));
  const [phase, setPhase] = useState(() => (game ? (!game.over ? 'morning' : needsCheck(game) ? 'check' : 'end') : 'intro'));
  const [pending, setPending] = useState(null); // result of runDay while the market animates
  const [live, setLive] = useState(null); // stock and cash while the market is open
  const [report, setReport] = useState(null);
  const [avatar, setAvatar] = useState(() => loadAvatar(config.userId));
  const [picking, setPicking] = useState(false); // changing character in the middle of a game
  const [howTo, setHowTo] = useState(false); // watching the how-to-play video
  const [quitting, setQuitting] = useState(false); // asked for a new game before this one is over
  const [saveStatus, setSaveStatus] = useState(null);
  const [leaderboard, setLeaderboard] = useState(null);
  const [introWeek, setIntroWeek] = useState(null); // the week to show first on the start screen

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

  // Finishing a week without going bust opens the next one, even before the page is loaded again.
  const [openWeek, setOpenWeek] = useState(config.openWeek || 1);
  useEffect(() => {
    if (game?.over && !game.bust) setOpenWeek((w) => Math.max(w, Math.min((game.week || 1) + 1, Object.keys(WEEKS).length)));
  }, [game]);

  const start = (productId, week) => {
    setGame(startDay(newGame(productId, undefined, week)));
    setPhase('morning');
    setSaveStatus(null);
    setLeaderboard(null);
    scrollToTop();
  };

  const openMarket = (decision, guess) => {
    const result = playDay(game, decision, guess);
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
    if (game.over) {
      setSaveStatus(null);
      setPhase(needsCheck(game) ? 'check' : 'end');
    }
    else {
      setGame(startDay(game));
      setPhase('morning');
    }
    scrollToTop();
  };

  // The answers go to the server with the game, so its result is saved again with them.
  const finishCheck = (quiz) => {
    setGame({ ...game, checkDone: true, ...(quiz && { quiz, savedAt: null }) });
    setSaveStatus(null);
    setPhase('end');
    scrollToTop();
  };

  const playAgain = (week) => {
    if (game && !game.over) reporter.current?.quit();
    setQuitting(false);
    setIntroWeek(week || game?.week || 1);
    setGame(null);
    setReport(null);
    setPhase('intro');
    scrollToTop();
  };

  // Save the finished game as soon as it is over, and once more with the answers to
  // the check. One at a time, so the server never sees the same game twice at once.
  const saving = useRef(Promise.resolve());
  const saveResult = useCallback((g) => {
    if (!config.saveUrl) {
      setSaveStatus('offline');
      return;
    }
    setSaveStatus(g.savedAt ? 'saved' : 'saving');
    saving.current = saving.current.then(async () => {
      const status = g.savedAt ? 'saved' : await sendResult(g, config);
      // Answers given while this was on its way still have to be sent.
      if (status === 'saved') setGame((cur) => (cur && cur.seed === g.seed && cur.quiz === g.quiz ? { ...cur, savedAt: cur.savedAt || Date.now() } : cur));
      setSaveStatus(status);
    });
  }, [config]);

  // Tell the back office's live chart how this game is going.
  const reporter = useRef(null);
  useEffect(() => {
    if (!config.liveUrl) return undefined;
    reporter.current = liveReporter(config);
    return () => reporter.current.stop();
  }, [config]);
  useEffect(() => {
    reporter.current?.update(game && !game.savedAt ? liveReport(game, pending, live) : null);
  }, [game, pending, live]);

  const loadLeaderboard = useCallback(async (week) => {
    try {
      const lb = await fetch(`${config.leaderboardUrl}?week=${week}`, { credentials: 'same-origin' });
      if (lb.ok) setLeaderboard(await lb.json());
    } catch {
      /* the game is saved; only the leaderboard is missing */
    }
  }, [config]);

  useEffect(() => {
    if ((phase === 'check' || phase === 'end') && game && saveStatus === null) saveResult(game);
    if (phase === 'end' && saveStatus === 'saved' && config.leaderboardUrl) loadLeaderboard(game.week || 1);
  }, [phase, game?.seed, saveStatus, saveResult, loadLeaderboard, config]); // eslint-disable-line react-hooks/exhaustive-deps

  const showHowTo = config.howToVideo ? () => setHowTo(true) : null;
  const closeHowTo = useCallback(() => setHowTo(false), []);
  const howToPlay = howTo && <HowToPlay video={config.howToVideo} poster={config.howToPoster} onClose={closeHowTo} />;

  if (phase === 'intro' || !game) {
    return (
      <AvatarContext.Provider value={avatar}>
        <div className="md-root"><Intro openWeek={openWeek} firstWeek={introWeek} oldGame={oldGame} userName={config.userName} avatar={avatar} onAvatar={chooseAvatar} onStart={start} onHowTo={showHowTo} />{howToPlay}</div>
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
        dayShown={phase === 'end' || phase === 'check' ? game.days + 1 : phase === 'evening' ? report.day : game.day}
        weather={phase === 'morning' ? game.today?.weather : phase === 'market' ? game.today?.weather : report?.weather}
      />
      {phase === 'morning' && <Morning key={game.day} game={game} product={product} onOpenMarket={openMarket} />}
      {phase === 'market' && pending && <MarketScene report={pending.report} product={product} weather={game.today?.weather} paused={quitting} onSold={setLive} onDone={closeMarket} />}
      {phase === 'evening' && report && <Evening report={report} game={game} product={product} onNext={nextDay} />}
      {phase === 'check' && <Check game={game} onDone={finishCheck} />}
      {phase === 'end' && (
        <EndScreen game={game} product={product} saveStatus={saveStatus} leaderboard={leaderboard} openWeek={openWeek} onPlayAgain={playAgain} onRetrySave={() => setSaveStatus(null)} />
      )}
      {phase !== 'end' && phase !== 'check' && (
        <div className="md-giveup">
          <button className="md-link" onClick={() => setQuitting(true)}>
            Start a new game
          </button>
          {showHowTo && phase !== 'market' && <button className="md-link" onClick={showHowTo}>How to play</button>}
          <button className="md-link" onClick={() => setPicking(!picking)} aria-expanded={picking}>Change character</button>
          {picking && <AvatarPicker value={avatar} onChange={chooseAvatar} />}
          {quitting && <NewGame day={phase === 'evening' ? report.day : game.day} days={game.days} onKeep={() => setQuitting(false)} onStart={() => playAgain()} />}
        </div>
      )}
      {howToPlay}
    </div>
    </AvatarContext.Provider>
  );
}
