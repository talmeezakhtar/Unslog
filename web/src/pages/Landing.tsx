import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { ArrowDown, ArrowRight, ChevronRight, Code, KeyRound, Lock, Send, Sparkles } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '../components/Logo';
import { NIGHT_SHIFT, PipelineStory } from '../components/PipelineStory';
import { canRender3d, useStage } from '../components/three/stage';
import { BOARD_SAMPLE, LANES, type BoardCard } from '../components/landing/board';
import { CITIES } from '../components/landing/cities';
import { HERO_SAMPLES } from '../components/landing/heroSamples';
import { LaptopSection } from '../components/landing/LaptopSection';


const HeroScene = lazy(() => import('../components/landing/HeroScene'));
const TriageDemo = lazy(() => import('../components/landing/TriageDemo').then((m) => ({ default: m.TriageDemo })));
const BoardScene = lazy(() => import('../components/landing/BoardScene'));
const MapScene = lazy(() => import('../components/landing/MapScene'));

const GITHUB = 'https://github.com/talmeezakhtar/Unslog';

const CHAPTERS = [
  { id: 'top', label: '03:00' },
  { id: 'how-it-works', label: 'Night shift' },
  { id: 'morning', label: '08:00' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'market', label: 'Market' },
  { id: 'control', label: 'Control' },
  { id: 'faq', label: 'FAQ' },
];

/** Page clock, tied to the story: 03:00 over the hero, running to 07:30 through the night
 *  shift, 08:00 at sunrise, then a slow morning (to 08:30) while you read the rest. */
function useScrollClock() {
  const [time, setTime] = useState('03:00');
  useEffect(() => {
    const top = (sel: string) => (document.querySelector(sel) as HTMLElement | null)?.offsetTop ?? 0;
    const on = () => {
      const story = document.querySelector('#how-it-works') as HTMLElement | null;
      const sunrise = document.querySelector('.sunrise') as HTMLElement | null;
      if (!story || !sunrise) return;
      const y = window.scrollY + window.innerHeight / 2;
      const storyStart = top('#how-it-works');
      const sunStart = sunrise.offsetTop;
      const sunEnd = sunStart + sunrise.offsetHeight;
      const end = document.documentElement.scrollHeight;
      const lerp = (a: number, b: number, from: number, to: number) => a + (b - a) * Math.min(1, Math.max(0, (y - from) / Math.max(1, to - from)));
      const minutes =
        y < storyStart ? 180 : y < sunStart ? lerp(180, 450, storyStart, sunStart) : y < sunEnd ? lerp(450, 480, sunStart, sunEnd) : lerp(480, 510, sunEnd, end);
      const m = Math.round(minutes / 5) * 5;
      setTime(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, []);
  return time;
}

/** Weighted, smooth scrolling for the story page (not the app). Off when reduced motion is on;
 *  in-page links glide too, stopping clear of the sticky nav. */
function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: { offset: -72 } });
    // Dev only: lets browser tests jump straight to a scroll position.
    if (import.meta.env.DEV) (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
    return () => lenis.destroy();
  }, []);
}

function useActiveChapter() {
  const [active, setActive] = useState('top');
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-45% 0px -45% 0px' });
    CHAPTERS.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return active;
}

function Rail() {
  const active = useActiveChapter();
  const time = useScrollClock();
  return (
    <>
      <div className="clock" aria-hidden="true">
        <span className="clock-dot" />
        <span className="tabular">{time}</span>
        <span className="clock-zone">Dubai</span>
      </div>
      <nav className="rail" aria-label="Sections">
        {CHAPTERS.map((c) => (
          <a key={c.id} href={`#${c.id}`} aria-current={active === c.id ? 'true' : undefined}>
            <span className="rail-label">{c.label}</span>
            <span className="rail-dot" />
          </a>
        ))}
      </nav>
    </>
  );
}

function Hero({ onStart, can3d, cta }: { onStart: () => void; can3d: boolean; cta: string }) {
  const [picked, setPicked] = useState<{ i: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!picked) return;
    const t = window.setTimeout(() => setPicked(null), 3400);
    return () => window.clearTimeout(t);
  }, [picked]);
  const sample = picked ? HERO_SAMPLES[picked.i % HERO_SAMPLES.length]! : null;
  const rect = box.current?.getBoundingClientRect();

  return (
    <section id="top" ref={box} data-theme="night" className="hero" aria-labelledby="hero-h">
      {can3d && (
        <Suspense fallback={null}>
          <HeroScene className="hero-view" onPick={(i, x, y) => setPicked({ i, x, y })} />
        </Suspense>
      )}
      <div className="hero-scrim" aria-hidden="true" />
      <div className="hero-copy">
        <p className="eyebrow">Free job-hunt copilot for the UAE</p>
        <h1 id="hero-h">While Dubai sleeps, Unslog finds your next job.</h1>
        <p className="hero-sub">
          Every night it reads your job alerts and UAE job boards, drops the duplicates and the jobs your visa rules out, scores the rest against your profile and drafts the note. You wake up to the few worth sending.
        </p>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-hero" onClick={onStart}>
            {cta} <ArrowRight size={18} aria-hidden="true" />
          </button>
          <a className="btn btn-hero btn-ghost" href="#how-it-works">
            Watch the night shift <ArrowDown size={18} aria-hidden="true" />
          </a>
        </div>
        {can3d && <p className="hero-hint">Tip: catch a falling posting to read it.</p>}
      </div>
      {sample && rect && (
        <div className="hero-pick" role="status" style={{ left: Math.min(picked!.x - rect.left + 14, rect.width - 280), top: Math.max(picked!.y - rect.top - 40, 80) }}>
          <span className="score-chip tabular">{sample[2]}</span>
          <div>
            <strong>{sample[0]}</strong>
            <span>{sample[1]} · sample posting</span>
          </div>
        </div>
      )}
      <a className="scroll-cue" href="#how-it-works" aria-label="Scroll to how it works">
        <span>Scroll</span>
        <ArrowDown size={16} aria-hidden="true" />
      </a>
    </section>
  );
}

function StepsGrid() {
  return (
    <section id="how-it-works" data-theme="night" className="steps-flat" aria-labelledby="flat-h">
      <p className="eyebrow">How it works</p>
      <h2 id="flat-h">The night shift</h2>
      <ol className="steps-flat-grid">
        {NIGHT_SHIFT.map((s) => (
          <li key={s.label}>
            <span className="story-num">{s.time}</span>
            <s.icon size={20} aria-hidden="true" />
            <h3>{s.label}</h3>
            <p className="small muted">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Sunrise() {
  return (
    <div className="sunrise" aria-hidden="true">
      <div className="sun" />
      <span className="sunrise-time tabular">08:00</span>
    </div>
  );
}

/** Renders children only once the visitor scrolls within a screen of them, so below-the-fold
 *  code (and its libraries) doesn't compete with the hero for the first load. */
function WhenNear({ children, minHeight }: { children: ReactNode; minHeight: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: '100% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ minHeight, width: '100%', display: 'grid', justifyItems: 'center' }}>
      {near && <Suspense fallback={null}>{children}</Suspense>}
    </div>
  );
}

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <section id={id} data-theme="morning" className="block" aria-labelledby={`${id}-h`}>
      <div className="block-head">
        <p className="eyebrow">{eyebrow}</p>
        <h2 id={`${id}-h`}>{title}</h2>
        <p className="block-intro">{intro}</p>
      </div>
      {children}
    </section>
  );
}

function Board({ can3d: canGl }: { can3d: boolean }) {
  // Cards on a phone-width 3D board are too small to grab with a thumb: phones get the flat board.
  const [can3d] = useState(() => canGl && window.innerWidth >= 780);
  const [cards, setCards] = useState<BoardCard[]>(BOARD_SAMPLE);
  const [burst, setBurst] = useState(0);
  const [said, setSaid] = useState('');
  const move = (id: number, lane: number) => {
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, lane } : c)));
    const card = cards.find((c) => c.id === id);
    if (card && card.lane !== lane) {
      setSaid(`${card.title} moved to ${LANES[lane]}.`);
      if (lane === LANES.length - 1) setBurst((b) => b + 1);
    }
  };
  return (
    <div className="board">
      {can3d ? (
        <Suspense fallback={<div className="board-view" />}>
          <BoardScene className="board-view" cards={cards} onMove={move} burst={burst} />
        </Suspense>
      ) : null}
      <div className={can3d ? 'board-flat visually-hidden' : 'board-flat'}>
        {LANES.map((l, li) => (
          <div key={l} className="board-flat-lane">
            <h3 className="eyebrow">{l}</h3>
            {cards
              .filter((c) => c.lane === li)
              .map((c) => (
                <div key={c.id} className="board-flat-card">
                  <span>{c.title}</span>
                  {li < LANES.length - 1 && (
                    <button type="button" className="btn btn-small" onClick={() => move(c.id, li + 1)}>
                      Move to {LANES[li + 1]} <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
          </div>
        ))}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {said}
      </p>
    </div>
  );
}

function Market({ can3d }: { can3d: boolean }) {
  const [active, setActive] = useState(0);
  const city = CITIES[active]!;
  return (
    <div className="market">
      {can3d && (
        <Suspense fallback={<div className="market-view" />}>
          <MapScene className="market-view" active={active} onHover={setActive} />
        </Suspense>
      )}
      <div className="market-panel">
        <p className="eyebrow">Sample week</p>
        <h3>{city.name}</h3>
        <p className="market-num tabular">{city.jobs}</p>
        <p className="small muted">new jobs in this example</p>
        <div className="tags">
          {city.skills.map((s) => (
            <span key={s} className="tag">
              {s}
            </span>
          ))}
        </div>
        <ul className="market-list">
          {CITIES.map((c, i) => (
            <li key={c.name}>
              <button type="button" aria-pressed={i === active} onClick={() => setActive(i)}>
                <span>{c.name}</span>
                <span className="market-bar" style={{ ['--w' as string]: `${(c.jobs / CITIES[0]!.jobs) * 100}%` }} />
                <span className="tabular">{c.jobs}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const CONTROL = [
  { icon: Send, title: 'You send everything', body: 'Unslog drafts; you edit and send. It never applies, emails or messages anyone on your behalf.' },
  { icon: Lock, title: 'Your data stays yours', body: 'Each account is walled off with database row-level security. Keys you add are encrypted at rest.' },
  { icon: KeyRound, title: 'Free, with or without AI', body: 'Runs on free tiers. Bring a free Gemini or Groq key, or skip AI and use the built-in scoring and templates.' },
  { icon: Code, title: 'Open source', body: 'Every line is on GitHub under the MIT licence. Read it, run it yourself, or send a fix.' },
];

const FAQ = [
  ['Is it really free?', 'Yes. Unslog runs on free tiers (GitHub Actions, Supabase, Vercel, and the free Gemini and Groq AI tiers). There is no paid plan.'],
  ['Where do the jobs come from?', 'The job-alert emails you already get from LinkedIn, Indeed, Bayt and Naukrigulf, the Jooble API, and the public job lists companies publish on their careers pages. It does not scrape job boards or log in to your accounts.'],
  ['Do I need an AI key?', 'No. Without one, jobs get a free rule-based score and drafts come from templates. With a free Gemini or Groq key you get AI scores with reasons and tailored drafts.'],
  ['How does visa filtering work?', 'Set your visa status once. Postings that say things like "UAE residents only" are filtered out for visit-visa holders before anything is scored.'],
  ['Can I sign in with Google?', 'Email sign-in works for everyone. Google sign-in (which also lets Unslog read your job-alert emails) is limited to approved testers while Google reviews the app.'],
  ['Will it apply for me?', 'Never. Every cover note and message is a draft for you to review, edit and send yourself.'],
];

/** `account` is set when the visitor is already signed in: the page stays the same story, but
 *  every call to action becomes "Open your room" (the app at /today) instead of signing up. */
export function Landing({ onGetStarted, onSignIn, account }: { onGetStarted: () => void; onSignIn: () => void; account?: string | null }) {
  const signedIn = account !== undefined;
  const cta = signedIn ? 'Open your room' : 'Start free';
  const [can3d] = useState(canRender3d);
  useStage(can3d);
  useSmoothScroll();

  return (
    <div className="landing">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="landing-nav" data-theme="night">
        <a href="#top" className="brand">
          <Logo />
          <span className="brand-name">Unslog</span>
        </a>
        <nav className="landing-links" aria-label="Page">
          <a href="#how-it-works">How it works</a>
          <a href="#morning">Try it</a>
          <a href="#faq">FAQ</a>
          <a href={GITHUB} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
        <div className="landing-actions">
          {signedIn ? (
            account && (
              <span className="xs landing-account" title={account}>
                {account}
              </span>
            )
          ) : (
            <button type="button" className="btn btn-small btn-quiet" onClick={onSignIn}>
              Sign in
            </button>
          )}
          <button type="button" className="btn btn-small btn-primary" onClick={onGetStarted}>
            {cta}
          </button>
        </div>
      </header>
      <Rail />

      <main id="main">
        <Hero onStart={onGetStarted} can3d={can3d} cta={cta} />
        <PipelineStory steps={NIGHT_SHIFT} fallback={<StepsGrid />} />
        <Sunrise />
        <LaptopSection />

        <Section id="morning" eyebrow="08:00 · your morning" title="Clear your morning in under a minute." intro="This is what you wake up to. Try it with five sample jobs: drag a card right to save it, left to pass, or use the buttons (S and X work too).">
          <WhenNear minHeight={380}>
            <TriageDemo />
          </WhenNear>
        </Section>

        <Section id="pipeline" eyebrow="After you apply" title="Every application, on one board." intro="Saved, applied, interviewing, offer. Grab a card and drop it in the next lane. Applications that go quiet for 6 days get flagged for a follow-up.">
          <Board can3d={can3d} />
        </Section>

        <Section id="market" eyebrow="Insights" title="See where the jobs are." intro="Your Insights page maps the jobs your pipeline finds: which emirates are hiring, what they pay and which skills they ask for. Hover a city.">
          <Market can3d={can3d} />
        </Section>

        <Section id="control" eyebrow="Your call" title="You stay in control." intro="Unslog does the overnight reading. Every decision and every message stays with you.">
          <ul className="control-grid">
            {CONTROL.map((c) => (
              <li key={c.title}>
                <c.icon size={22} aria-hidden="true" />
                <h3>{c.title}</h3>
                <p className="small muted">{c.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="faq" eyebrow="Questions" title="Before you start." intro="Short answers. The full details are in the docs on GitHub.">
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </Section>

        <section data-theme="morning" className="final" aria-labelledby="final-h">
          <Sparkles size={28} aria-hidden="true" />
          <h2 id="final-h">{signedIn ? 'Your shortlist is waiting in your room.' : 'Tomorrow at 08:00, your shortlist is ready.'}</h2>
          <p className="block-intro">{signedIn ? "Pick up where the night shift left off." : 'Set your profile tonight. The night shift starts on its own.'}</p>
          <button type="button" className="btn btn-primary btn-hero" onClick={onGetStarted}>
            {cta} <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      </main>

      <footer data-theme="morning" className="landing-foot">
        <span className="brand">
          <Logo />
          <span className="brand-name">Unslog</span>
        </span>
        <span className="small muted">Free and open source, MIT licence. Built for job seekers in the UAE.</span>
        <a href={GITHUB} target="_blank" rel="noreferrer" className="small">
          GitHub
        </a>
      </footer>
    </div>
  );
}
