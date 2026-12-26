import { useEffect } from 'react';
import { CONCEPTS } from '../engine/concepts.js';
import { Icon } from '../art/icons.jsx';

export function ConceptChip({ id, onOpen }) {
  const c = CONCEPTS[id];
  if (!c) return null;
  return (
    <button className="md-concept-chip" onClick={() => onOpen(id)} title="What does this mean?">
      <Icon name="idea" size={22} />{c.term}
    </button>
  );
}

export function ConceptModal({ id, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const c = CONCEPTS[id];
  if (!c) return null;
  return (
    <div className="md-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="md-concept-title">
      <div className="md-modal" onClick={(e) => e.stopPropagation()}>
        <Icon name="idea" size={64} />
        <h2 id="md-concept-title" className="md-title" style={{ fontSize: 28, margin: '8px 0 6px' }}>{c.term}</h2>
        <p style={{ fontWeight: 700, margin: '0 0 8px' }}>{c.short}</p>
        <p className="md-muted" style={{ margin: 0 }}>{c.text}</p>
        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <button className="md-btn md-btn-primary" onClick={onClose}>Got it</button>
        </div>
      </div>
    </div>
  );
}
