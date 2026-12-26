import { useEffect, useRef } from 'react';

// One question between planning the day and opening the market. Answering opens it.
export default function Predict({ question, onAnswer, onBack }) {
  const box = useRef(null);
  useEffect(() => {
    box.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);
  return (
    <div className="md-modal-backdrop" onClick={onBack} role="dialog" aria-modal="true" aria-labelledby="md-predict-title">
      <div className="md-modal md-predict" ref={box} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <h2 id="md-predict-title" className="md-title">What do you think?</h2>
        <p>{question.prompt}</p>
        <div className="md-choices">
          {question.options.map((o) => <button key={o.id} className="md-choice" onClick={() => onAnswer(o.id)}>{o.text}</button>)}
        </div>
        <div className="md-predict-foot">
          <button className="md-link" onClick={onBack}>Change my plan</button>
          <button className="md-link" onClick={() => onAnswer(null)}>Skip the question</button>
        </div>
      </div>
    </div>
  );
}
