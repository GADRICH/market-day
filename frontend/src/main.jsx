import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { preloadRecordings } from './recordings.js';
import './styles.css';

// Flask renders <div id="market-day-root" data-...> and this mounts the game into it.
const el = document.getElementById('market-day-root');
if (el) {
  createRoot(el).render(
    <App
      config={{
        userId: el.dataset.userId,
        userName: el.dataset.userName,
        openWeek: Number(el.dataset.openWeek) || 1,
        csrf: el.dataset.csrf,
        saveUrl: el.dataset.saveUrl,
        liveUrl: el.dataset.liveUrl,
        leaderboardUrl: el.dataset.leaderboardUrl,
        howToVideo: el.dataset.howToVideo,
        howToPoster: el.dataset.howToPoster,
      }}
    />,
  );
  preloadRecordings();
}
