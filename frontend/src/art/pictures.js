// Still pictures of the 3D characters, stalls and goods: faces in lists, the
// products, and the whole market on devices without 3D. `npm run pictures`
// makes them from src/world3d. They live in frontend/public/pictures and are
// served by Flask from app/static/game/pictures.
export const picture = (name) => `/static/game/pictures/${name}.webp`;
