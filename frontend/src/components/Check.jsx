import { useEffect, useMemo, useRef, useState } from 'react';
import { quizFor } from '../engine/quiz.js';
import { scrollToTop } from '../layout.js';
import { ConceptChip, ConceptModal } from './Concept.jsx';

// A few exam-style questions about the game that just ended, one at a time.
// onDone gets the chosen option for each question, or null if they were skipped.
export default function Check({ game, onDone }) {
  const questions = useMemo(() => quizFor(game), [game]);
  const [answers, setAnswers] = useState([]);
  const [at, setAt] = useState(0);
  const [concept, setConcept] = useState(null);
  const q = questions[at];
  const chosen = answers[at];
  const answered = chosen !== undefined;
  const last = at === questions.length - 1;
  const why = useRef(null);
  useEffect(() => { if (answered) why.current?.scrollIntoView({ block: 'end' }); }, [answered, at]); // on phones it is below the options
  const next = () => {
    if (last) onDone(answers);
    else {
      setAt(at + 1);
      scrollToTop();
    }
  };
  return (
    <div className="md-body md-check">
      <div>
        <div className="md-label">Question {at + 1} of {questions.length}</div>
        {at === 0 && !answered && <h1 className="md-title">What did you learn?</h1>}
      </div>
      <div className="md-card">
        <p className="md-check-q">{q.prompt}</p>
        <div className="md-choices">
          {q.options.map((text, i) => (
            <button key={text} className={`md-choice ${answered && i === q.right ? 'right' : answered && i === chosen ? 'wrong' : ''}`} disabled={answered} onClick={() => setAnswers([...answers, i])}>
              {text}
              {answered && i === q.right && <span>{i === chosen ? 'Correct' : 'Right answer'}</span>}
              {answered && i === chosen && i !== q.right && <span>Your answer</span>}
            </button>
          ))}
        </div>
        <div role="status" ref={why} className="md-check-why">
          {answered && (
            <div className={`md-insight ${chosen === q.right ? 'good' : 'tip'}`}>
              <div className="md-muted">{q.why}</div>
              <ConceptChip id={q.concept} onOpen={setConcept} />
            </div>
          )}
        </div>
      </div>
      <div className="md-actionbar">
        {answered
          ? <button className="md-btn md-btn-primary md-btn-big" onClick={next}>{last ? 'See your final results' : 'Next question'}</button>
          : <button className="md-link" onClick={() => onDone(null)}>Skip to my results</button>}
      </div>
      {concept && <ConceptModal id={concept} onClose={() => setConcept(null)} />}
    </div>
  );
}
