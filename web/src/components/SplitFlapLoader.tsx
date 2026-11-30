import { useEffect, useState } from 'react';

/*
 * The loading screen: UNSLOG on split-flap modules, like the Departures board in the room. Each
 * letter flips through the alphabet to its place, left to right, then the caption shimmers until
 * the page is ready. CSS only (no 3D), so it shows at once. It fades in after a beat, so a fast
 * load never flashes it, and it holds still for reduced motion.
 */

const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const WORD = 'UNSLOG';
const STEP_MS = 80;

function Flap({ target, delay }: { target: string; delay: number }) {
  const goal = CHARS.indexOf(target);
  const [index, setIndex] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? goal : Math.max(0, goal - 7)));
  const [prev, setPrev] = useState(index);
  useEffect(() => {
    if (index === goal) {
      // Once the last leaf has landed, settle so nothing stays mid-flip.
      if (prev === index) return;
      const t = window.setTimeout(() => setPrev(index), STEP_MS + 20);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(
      () => {
        setPrev(index);
        setIndex((i) => (i + 1) % CHARS.length);
      },
      index === Math.max(0, goal - 7) && prev === index ? delay : STEP_MS,
    );
    return () => window.clearTimeout(t);
  }, [index, goal, delay, prev]);
  const now = CHARS[index]!;
  const before = CHARS[prev]!;
  const flipping = now !== before;
  return (
    <span className="flap" aria-hidden="true">
      {/* Static halves: the new letter's top, the old letter's bottom until the leaf lands. */}
      <span className="flap-half flap-top"><span className="flap-ch">{now}</span></span>
      <span className="flap-half flap-bottom"><span className="flap-ch">{flipping ? before : now}</span></span>
      {flipping && (
        <span key={index} className="flap-leaf">
          <span className="flap-half flap-top"><span className="flap-ch">{before}</span></span>
          <span className="flap-half flap-bottom flap-back"><span className="flap-ch">{now}</span></span>
        </span>
      )}
    </span>
  );
}

export function SplitFlapLoader({ caption = 'Opening Unslog' }: { caption?: string }) {
  return (
    <div className="flap-loader" data-theme="night" role="status" aria-live="polite">
      <div className="flap-row">
        {[...WORD].map((ch, i) => (
          <Flap key={i} target={ch} delay={120 + i * 90} />
        ))}
      </div>
      <p className="shimmer-text flap-caption">{caption}…</p>
      <span className="visually-hidden">Loading</span>
    </div>
  );
}
