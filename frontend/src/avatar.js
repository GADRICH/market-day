import { createContext } from 'react';

// The character the student plays as. It only changes the drawing, so it is
// kept apart from the saved game and can be changed at any time.
export const AVATARS = [{ id: 'female', label: 'Female' }, { id: 'male', label: 'Male' }];
export const AvatarContext = createContext(AVATARS[0].id);

const key = (uid) => `market-day:avatar:${uid || 'guest'}`;

export function loadAvatar(uid) {
  try {
    const saved = localStorage.getItem(key(uid));
    return AVATARS.some((a) => a.id === saved) ? saved : AVATARS[0].id;
  } catch {
    return AVATARS[0].id;
  }
}

export function saveAvatar(uid, id) {
  try {
    localStorage.setItem(key(uid), id);
  } catch {
    /* storage blocked: the choice still holds until the page is closed */
  }
}
