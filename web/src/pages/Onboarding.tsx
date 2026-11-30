import { ArrowLeft, ArrowRight, Sunrise } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Logo } from '../components/Logo';
import { canRender3d, useStage } from '../components/three/stage';
import { ChipInput, ErrorBox } from '../components/ui';
import { saveProfile } from '../lib/api';
import { useAction } from '../lib/hooks';
import type { Profile } from '../lib/types';
import { EMPTY } from './Settings';

const OnboardingScene = lazy(() => import('../components/OnboardingScene'));

type Draft = Omit<Profile, 'user_id'>;

const STEPS: Array<{ time: string; title: string; intro: string; ready: (d: Draft) => string | null }> = [
  { time: '04:00', title: "Who's job hunting?", intro: 'Your name goes on your drafts. Your visa status decides which postings reach you at all.', ready: (d) => (d.full_name?.trim() ? null : 'Add your name to continue.') },
  { time: '05:00', title: 'What are you looking for?', intro: 'Job titles to aim for and the cities you would work in. Everything else is filtered out before any AI runs.', ready: (d) => (d.target_titles.length && d.cities.length ? null : 'Add at least one job title and one city.') },
  { time: '06:00', title: 'What do you bring?', intro: 'Your skills are what each job is scored against. The one-liner opens every draft.', ready: (d) => (d.skills.length ? null : 'Add at least one skill.') },
  { time: '07:00', title: 'Paste your CV (optional)', intro: 'It sharpens the scores and the drafts. You can skip this and add it later in Settings.', ready: () => null },
];

/** How filled-in the profile is, 0..1: drives the sunrise behind the form. */
function completeness(d: Draft, step: number): number {
  const checks = [!!d.full_name?.trim(), d.target_titles.length > 0, d.cities.length > 0, d.skills.length > 0, !!d.headline?.trim(), !!d.cv_text?.trim()];
  const filled = checks.filter(Boolean).length / checks.length;
  return Math.min(1, 0.15 + step * 0.17 + filled * 0.25);
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="xs muted">{hint}</span>}
    </div>
  );
}

/** First sign-in: four short steps instead of the full Settings form. Each step brightens the sky;
 *  finishing it is sunrise. Everything here can be changed later in Settings. */
export function Onboarding({ initial, onDone }: { initial: Partial<Draft> | null; onDone: () => void }) {
  const [can3d] = useState(canRender3d);
  useStage(can3d);
  const [d, setD] = useState<Draft>({ ...EMPTY, ...initial });
  const [step, setStep] = useState(0);
  const [nudge, setNudge] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const save = useAction();
  const progress = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  progress.current = finished ? 1 : completeness(d, step);
  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;

  useEffect(() => heading.current?.focus(), [step]);

  const next = async (e: FormEvent) => {
    e.preventDefault();
    const problem = current.ready(d);
    if (problem) return setNudge(problem);
    setNudge(null);
    if (!last) return setStep(step + 1);
    const ok = await save.run(() => saveProfile(d));
    if (!ok) return;
    setFinished(true);
    window.setTimeout(onDone, 1400);
  };

  return (
    <div className="onboard" data-theme="night">
      {can3d && (
        <Suspense fallback={null}>
          <OnboardingScene progress={progress} className="onboard-view" />
        </Suspense>
      )}
      <div className="hero-scrim" aria-hidden="true" />
      <header className="signin-top">
        <span className="brand">
          <Logo />
          <span className="brand-name">Unslog</span>
        </span>
        <span className="onboard-clock tabular" aria-hidden="true">
          {finished ? '08:00' : current.time}
        </span>
      </header>

      <main className="signin-card onboard-card">
        {finished ? (
          <div className="onboard-done" role="status">
            <Sunrise size={32} className="signin-icon" aria-hidden="true" />
            <h1>You're set, {d.full_name?.split(' ')[0]}.</h1>
            <p className="muted">The night shift starts on its own. Your first shortlist arrives after the next morning run.</p>
          </div>
        ) : (
          <form onSubmit={next} noValidate>
            <ol className="onboard-steps" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
              {STEPS.map((s, i) => (
                <li key={s.time} className={i < step ? 'is-done' : i === step ? 'is-current' : undefined} />
              ))}
            </ol>
            <p className="eyebrow">
              Step {step + 1} of {STEPS.length}
            </p>
            <h1 ref={heading} tabIndex={-1}>
              {current.title}
            </h1>
            <p className="muted">{current.intro}</p>

            <div className="onboard-fields">
              {step === 0 && (
                <>
                  <Field id="ob-name" label="Full name">
                    <input id="ob-name" className="input" autoComplete="name" value={d.full_name ?? ''} onChange={(e) => set('full_name', e.target.value)} />
                  </Field>
                  <div className="form-grid">
                    <Field id="ob-visa" label="Visa status">
                      <select id="ob-visa" className="input" value={d.visa_status} onChange={(e) => set('visa_status', e.target.value as Profile['visa_status'])}>
                        <option value="visit">Visit visa (need a sponsor)</option>
                        <option value="resident">UAE residence visa</option>
                        <option value="needs_sponsorship">Outside the UAE, need sponsorship</option>
                      </select>
                    </Field>
                    <Field id="ob-years" label="Years of experience">
                      <input id="ob-years" className="input" type="number" min={0} max={40} value={d.years_experience} onChange={(e) => set('years_experience', Number(e.target.value))} />
                    </Field>
                  </div>
                </>
              )}
              {step === 1 && (
                <>
                  <Field id="ob-titles" label="Job titles" hint="Press Enter after each one.">
                    <ChipInput id="ob-titles" values={d.target_titles} onChange={(v) => set('target_titles', v)} placeholder="Backend developer, Full stack developer" />
                  </Field>
                  <Field id="ob-cities" label="Cities">
                    <ChipInput id="ob-cities" values={d.cities} onChange={(v) => set('cities', v)} placeholder="Dubai" />
                  </Field>
                </>
              )}
              {step === 2 && (
                <>
                  <Field id="ob-skills" label="Skills" hint="Press Enter after each one.">
                    <ChipInput id="ob-skills" values={d.skills} onChange={(v) => set('skills', v)} placeholder="Node.js, React, PostgreSQL…" />
                  </Field>
                  <Field id="ob-headline" label="One line about you (optional)">
                    <input id="ob-headline" className="input" placeholder="Backend developer with 4 years in Node.js" value={d.headline ?? ''} onChange={(e) => set('headline', e.target.value)} />
                  </Field>
                </>
              )}
              {step === 3 && (
                <Field id="ob-cv" label="CV text">
                  <textarea id="ob-cv" className="input" rows={7} value={d.cv_text ?? ''} onChange={(e) => set('cv_text', e.target.value)} />
                </Field>
              )}
            </div>

            {nudge && (
              <p className="error" role="alert">
                {nudge}
              </p>
            )}
            <ErrorBox error={save.error} />

            <div className="onboard-actions">
              {step > 0 ? (
                <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
                  <ArrowLeft size={16} aria-hidden="true" /> Back
                </button>
              ) : (
                <span />
              )}
              <button type="submit" className="btn btn-primary btn-hero" disabled={save.busy}>
                {last ? (save.busy ? <span className="shimmer-text shimmer-on-action">Saving…</span> : d.cv_text?.trim() ? 'Finish' : 'Skip and finish') : 'Continue'} <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
