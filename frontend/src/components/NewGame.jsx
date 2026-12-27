import { useContext, useEffect, useRef } from 'react';
import { AvatarContext } from '../avatar.js';
import { Face } from '../art/people.jsx';

// Asks before a game in progress is thrown away. A real <dialog>, so Escape and
// the phone's back button close it and the page behind can't be tapped.
export default function NewGame({ day, days, onKeep, onStart }) {
  const avatar = useContext(AvatarContext);
  const box = useRef(null);
  useEffect(() => { if (!box.current.open) box.current.showModal(); }, []);
  return (
    <dialog ref={box} className="md-ask" aria-labelledby="md-ask-title" aria-describedby="md-ask-text" onClose={onKeep} onClick={(e) => e.target === box.current && onKeep()}>
      <div className="md-modal">
        <div className="md-ask-head">
          <Face who={avatar} size={72} />
          <div>
            <h2 id="md-ask-title" className="md-title">Start a new game?</h2>
            <p id="md-ask-text">You are on day {day} of {days}. If you start again, you lose this game.</p>
          </div>
        </div>
        <div className="md-ask-buttons">
          <button className="md-btn md-btn-big" onClick={onKeep} autoFocus>Keep playing</button>
          <button className="md-btn md-btn-primary md-btn-big" onClick={onStart}>Start a new game</button>
        </div>
      </div>
    </dialog>
  );
}
