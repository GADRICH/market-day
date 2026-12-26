import { useContext, useEffect, useRef, useState } from 'react';
import { AvatarContext } from '../avatar.js';

// Loads the 3D market once, the first time a screen needs it. Resolves to null
// where 3D isn't available, and those screens show `fallback` instead.
let loading = null;
export function loadStage() {
  loading ||= (async () => {
    try {
      const fonts = document.fonts?.load('800 40px Grandstander'); // painted on the shop signs
      const [{ getStage }] = await Promise.all([
        import('../world3d/stage.js'),
        Promise.race([
          fonts,
          new Promise((r) => {
            setTimeout(r, 2500);
          }),
        ]).catch(() => {}),
      ]);
      return getStage();
    } catch {
      loading = null; // no WebGL, or the file didn't download: the next screen tries again
      return null;
    }
  })();
  return loading;
}

export default function Market3D({ view, sellers, product, weather, crowd, speed = 1, onDecide, label, fallback }) {
  const avatar = useContext(AvatarContext);
  const box = useRef(null);
  const labels = useRef(null);
  const [stage, setStage] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    let mine = null;
    loadStage().then((s) => {
      if (!live) return;
      if (!s || s.failed) {
        setFailed(true);
        return;
      }
      mine = s;
      s.attach(box.current, labels.current, () => setFailed(true));
      setStage(s);
    });
    return () => {
      live = false;
      mine?.detach();
    };
  }, []);

  useEffect(() => {
    if (!stage || failed) return;
    stage.show({ view, product: product.id, weather, sellers: sellers.map((s) => ({ ...s, look: s.id === 'you' ? avatar : s.id })) });
  });
  useEffect(() => {
    if (stage && crowd && !failed) stage.startDay(crowd, onDecide);
  }, [stage, crowd, onDecide, failed]);
  useEffect(() => {
    if (stage) stage.speed = speed;
  }, [stage, speed]);

  if (failed) return fallback;
  return (
    <div ref={box} className={`md-3d md-3d-${view}`} role="img" aria-label={label}>
      <div ref={labels} className="md-3d-labels" aria-hidden="true" />
    </div>
  );
}
