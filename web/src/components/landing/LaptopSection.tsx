import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { canRender3d, useStage } from '../three/stage';

const LaptopScene = lazy(() => import('./LaptopScene'));

/*
 * 08:00, right after the sunrise: a closed laptop on a desk. As you scroll the lid opens and the
 * camera moves in until the screen, a sample morning shortlist, fills the view. Pinned for two
 * screens of scrolling. Phones, low-power or reduced-motion visitors skip it: the live demo just
 * below shows the same morning, and the laptop model is a 1.3 MB download.
 */
export function LaptopSection() {
  const [show] = useState(() => canRender3d() && window.innerWidth >= 780);
  const section = useRef<HTMLElement>(null);
  const progress = useRef(0);
  useStage(show);

  useEffect(() => {
    const el = section.current;
    if (!show || !el) return;
    const on = () => {
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      progress.current = p;
      el.style.setProperty('--p', p.toFixed(3));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [show]);

  if (!show) return null;
  return (
    <section ref={section} data-theme="morning" className="reveal" aria-labelledby="reveal-h">
      <div className="reveal-sticky">
        <div className="reveal-copy">
          <p className="eyebrow">08:00 · open the lid</p>
          <h2 id="reveal-h">The night's work is already done.</h2>
          <p className="block-intro">Five jobs worth your time, scored against your profile, each with a draft ready. You decide what goes out. (A sample morning; yours is built from your own profile.)</p>
        </div>
        <div className="reveal-canvas" aria-hidden="true">
          <Suspense fallback={null}>
            <LaptopScene progress={progress} className="reveal-view" />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
