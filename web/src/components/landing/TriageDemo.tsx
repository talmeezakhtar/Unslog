import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { Bookmark, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Score } from '../ui';

/** Sample jobs for the demo only; the page says so above the stack. */
const SAMPLE = [
  { id: 1, score: 88, title: 'Senior Backend Developer', company: 'Logistics group', city: 'Dubai', why: 'Node.js and PostgreSQL match; visa provided.', tags: ['LinkedIn', 'Visa provided'] },
  { id: 2, score: 84, title: 'Full Stack Engineer', company: 'Fintech startup', city: 'Dubai', why: 'React and TypeScript match your last two roles.', tags: ['Indeed'] },
  { id: 3, score: 79, title: 'Platform Engineer', company: 'Airline group', city: 'Dubai', why: 'AWS and Kubernetes match; 4+ years asked, you have 5.', tags: ['Careers page'] },
  { id: 4, score: 73, title: 'Software Engineer II', company: 'Retail group', city: 'Abu Dhabi', why: 'Strong stack match, but Abu Dhabi is your second city.', tags: ['Bayt'] },
  { id: 5, score: 71, title: 'Node.js Developer', company: 'Agency', city: 'Sharjah', why: 'Good skills match; salary below your floor.', tags: ['Jooble'] },
];

type Verdict = 'save' | 'dismiss';
const THRESHOLD = 110;

function Card({ job, onDecide, top }: { job: (typeof SAMPLE)[number]; onDecide: (v: Verdict) => void; top: boolean }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-14, 14]);
  const saveHint = useTransform(x, [20, THRESHOLD], [0, 1]);
  const dismissHint = useTransform(x, [-THRESHOLD, -20], [1, 0]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const flick = info.offset.x + info.velocity.x * 0.2;
    if (flick > THRESHOLD) onDecide('save');
    else if (flick < -THRESHOLD) onDecide('dismiss');
  };

  return (
    <motion.article
      className="triage-card"
      style={{ x, rotate, zIndex: top ? 2 : 1 }}
      drag={top ? 'x' : false}
      dragSnapToOrigin
      dragElastic={0.6}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.94, y: 14, opacity: 0 }}
      animate={{ scale: top ? 1 : 0.95, y: top ? 0 : 12, opacity: 1 }}
      variants={{ gone: (v: Verdict) => ({ x: v === 'save' ? 420 : -420, rotate: v === 'save' ? 18 : -18, opacity: 0, transition: { duration: 0.28 } }) }}
      exit="gone"
      aria-hidden={!top}
    >
      <motion.span className="triage-stamp triage-stamp-save" style={{ opacity: saveHint }}>
        Save
      </motion.span>
      <motion.span className="triage-stamp triage-stamp-dismiss" style={{ opacity: dismissHint }}>
        Not for me
      </motion.span>
      <div className="triage-card-head">
        <Score value={job.score} />
        <div>
          <h3>{job.title}</h3>
          <div className="meta">
            <span>{job.company}</span>
            <span>{job.city}</span>
          </div>
        </div>
      </div>
      <p className="triage-why">
        <span className="eyebrow">Why it fits</span>
        {job.why}
      </p>
      <div className="tags">
        {job.tags.map((t) => (
          <span key={t} className={`tag ${t === 'Visa provided' ? 'tag-good' : ''}`}>
            {t}
          </span>
        ))}
      </div>
    </motion.article>
  );
}

/** "Clear your morning": flick or drag the top card right to save, left to dismiss, or use the buttons / S and X keys. */
export function TriageDemo() {
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState(0);
  const [verdict, setVerdict] = useState<Verdict>('save');
  const started = useRef<number | null>(null);
  const [took, setTook] = useState<number | null>(null);
  const done = index >= SAMPLE.length;

  const decide = useCallback(
    (v: Verdict) => {
      if (done) return;
      started.current ??= performance.now();
      setVerdict(v);
      if (v === 'save') setSaved((n) => n + 1);
      setIndex((i) => {
        if (i + 1 >= SAMPLE.length && started.current) setTook(Math.max(1, Math.round((performance.now() - started.current) / 1000)));
        return i + 1;
      });
    },
    [done],
  );

  const reset = () => {
    setIndex(0);
    setSaved(0);
    setTook(null);
    started.current = null;
  };

  const region = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = region.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'ArrowRight') decide('save');
      else if (e.key === 'x' || e.key === 'ArrowLeft') decide('dismiss');
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [decide]);

  return (
    <div className="triage" ref={region} tabIndex={0} aria-label="Demo: sort five sample jobs. S or right arrow saves, X or left arrow dismisses.">
      <div className="triage-stack">
        <AnimatePresence custom={verdict}>
          {!done &&
            SAMPLE.slice(index, index + 2)
              .reverse()
              .map((job) => <Card key={job.id} job={job} top={job.id === SAMPLE[index]!.id} onDecide={decide} />)}
        </AnimatePresence>
        {done && (
          <div className="triage-done" role="status">
            <strong className="triage-done-num">{took ?? 0}s</strong>
            <p>
              Morning cleared. {saved} saved to your pipeline, {SAMPLE.length - saved} out of your way.
            </p>
            <button type="button" className="btn btn-small" onClick={reset}>
              <RotateCcw size={14} aria-hidden="true" /> Try again
            </button>
          </div>
        )}
      </div>
      <div className="triage-controls">
        <button type="button" className="btn" onClick={() => decide('dismiss')} disabled={done}>
          <X size={16} aria-hidden="true" /> Not for me
        </button>
        <span className="triage-count tabular" aria-live="polite">
          {Math.min(index + 1, SAMPLE.length)} / {SAMPLE.length}
        </span>
        <button type="button" className="btn btn-primary" onClick={() => decide('save')} disabled={done}>
          <Bookmark size={16} aria-hidden="true" /> Save
        </button>
      </div>
    </div>
  );
}
