import { AVATARS } from '../avatar.js';
import { Face } from '../art/people.jsx';

export default function AvatarPicker({ value, onChange }) {
  return (
    <div className="md-avatars" role="group" aria-label="Your character">
      {AVATARS.map((a) => (
        <button key={a.id} type="button" className={`md-avatar ${value === a.id ? 'selected' : ''}`} onClick={() => onChange(a.id)} aria-pressed={value === a.id}>
          <Face who={a.id} size={84} />{a.label}
        </button>
      ))}
    </div>
  );
}
