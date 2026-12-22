import { useEffect, useState } from 'react';

// Breakpoints shared with styles.css (mobile first: these are min-widths).
export const WIDE = '(min-width: 980px)';
export const TABLET = '(min-width: 640px)';

export function useMedia(query) {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}

// In the Flask page the scrolling element is <main id="main-content">, not the window.
export function scrollToTop() {
  const main = typeof document !== 'undefined' && document.getElementById('main-content');
  if (main) main.scrollTo?.({ top: 0 });
  if (typeof window !== 'undefined') window.scrollTo?.({ top: 0 });
}
