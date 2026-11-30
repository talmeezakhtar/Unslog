import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Copy, Filter, Gauge, Inbox, PenLine, type LucideIcon } from 'lucide-react';
import { canRender3d, useStage } from './three/stage';

const PipelineScene = lazy(() => import('./PipelineScene'));

export type Step = { icon: LucideIcon; label: string; time: string; body: string };

/** What happens overnight, in the order the pipeline really runs it (README, pipeline/src/stages). */
export const NIGHT_SHIFT: Step[] = [
  { icon: Inbox, label: 'Collect', time: '03:00', body: 'Your job-alert emails from LinkedIn, Indeed, Bayt and Naukrigulf, Jooble listings and company careers pages, pulled in together.' },
  { icon: Copy, label: 'Dedupe', time: '04:00', body: 'The same job posted on three sites becomes one card, so you never read it twice.' },
  { icon: Filter, label: 'Filter', time: '05:00', body: 'Your cities, experience and visa status rule jobs out before any AI runs. "UAE residents only" stops at the gate if you are on a visit visa.' },
  { icon: Gauge, label: 'Score', time: '06:00', body: 'A free AI model rates each survivor 0 to 100 against your profile, with the reasons why.' },
  { icon: PenLine, label: 'Draft', time: '07:00', body: 'A cover note and an outreach message for each top match, ready for you to edit and send.' },
];

/** The pipeline told as pinned scroll chapters beside a 3D scene. Without WebGL or with reduced
 *  motion, `fallback` renders instead and three.js is never downloaded. */
export function PipelineStory({ steps, fallback, id = 'how-it-works', title = 'The night shift' }: { steps: Step[]; fallback: ReactNode; id?: string; title?: string }) {
  const [can3d] = useState(canRender3d);
  const section = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const [chapter, setChapter] = useState(0);

  useStage(can3d);

  useEffect(() => {
    const el = section.current;
    if (!can3d || !el) return;
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight)));
      progress.current = p;
      setChapter(Math.min(steps.length - 1, Math.floor(p * steps.length)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [can3d, steps.length]);

  if (!can3d) return <>{fallback}</>;

  return (
    <section ref={section} id={id} data-theme="night" className="story" aria-labelledby={`${id}-h`} style={{ height: `${(steps.length + 1) * 100}dvh` }}>
      <div className="story-sticky">
        <div className="story-copy">
          <p className="eyebrow">How it works</p>
          <h2 id={`${id}-h`}>{title}</h2>
          <ol className="story-steps">
            {steps.map((s, i) => (
              <li key={s.label} className={i === chapter ? 'is-active' : undefined} aria-current={i === chapter ? 'step' : undefined}>
                <span className="story-num">{s.time}</span>
                <div>
                  <h3>{s.label}</h3>
                  <p className="small muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="story-canvas" aria-hidden="true">
          <Suspense fallback={null}>
            <PipelineScene progress={progress} className="story-view" />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
