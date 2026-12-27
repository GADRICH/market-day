import { useEffect, useRef } from 'react';

// The video that explains the game, over the page. It starts by itself, because
// the player has just asked for it.
export default function HowToPlay({ video, poster, onClose }) {
  const close = useRef(null);
  const film = useRef(null);
  useEffect(() => {
    close.current?.focus();
    film.current?.play()?.catch(() => {}); // if the browser won't start it, the play button is there
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="md-modal-backdrop md-video-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="How to play">
      <div className="md-video" onClick={(e) => e.stopPropagation()}>
        <video ref={film} src={video} poster={poster} width="720" height="1280" controls playsInline />
        <button ref={close} className="md-btn md-btn-primary md-btn-big md-btn-block" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
