import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { SplitFlapLoader } from './components/SplitFlapLoader';
import { Empty, Loading } from './components/ui';
import { captureGmailConnection, profile as fetchProfile } from './lib/api';
import { ToastProvider, useAsync } from './lib/hooks';
import { Link, RouterProvider, matchPath, navigate, usePath } from './lib/router';
import { supabase } from './lib/supabase';
import { DEMO } from './lib/demo';
import { takeReturnTo } from './lib/return-to';
import { StageProvider } from './components/three/stage';

// Each page is its own chunk, so the first paint only downloads the shell and the page in view.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType<any>>>, name: K) => lazy(() => load().then((m) => ({ default: m[name] })));
const Insights = page(() => import('./pages/Insights'), 'Insights');
const JobDetail = page(() => import('./pages/JobDetail'), 'JobDetail');
const Jobs = page(() => import('./pages/Jobs'), 'Jobs');
const Outreach = page(() => import('./pages/Outreach'), 'Outreach');
const Pipeline = page(() => import('./pages/Pipeline'), 'Pipeline');
const Settings = page(() => import('./pages/Settings'), 'Settings');
const SignIn = page(() => import('./pages/SignIn'), 'SignIn');
const Today = page(() => import('./pages/Today'), 'Today');
const Onboarding = page(() => import('./pages/Onboarding'), 'Onboarding');
const Landing = page(() => import('./pages/Landing'), 'Landing');
// The signed-in shell (and the animation library it uses) only loads after sign-in.
const Layout = page(() => import('./components/Layout'), 'Layout');

function Routes() {
  const path = usePath();
  const job = matchPath('/jobs/:id', path);
  if (job) return <JobDetail id={job.id!} />;
  switch (path) {
    case '/today':
      return <Today />;
    case '/jobs':
      return <Jobs />;
    case '/pipeline':
      return <Pipeline />;
    case '/outreach':
      return <Outreach />;
    case '/insights':
      return <Insights />;
    case '/settings':
      return <Settings />;
    default:
      return (
        <Empty title="This page doesn't exist">
          <Link to="/today">Go to Today</Link>
        </Empty>
      );
  }
}

/** Signed out: "/" is the public landing page; any other path (deep links, /signin) asks to sign in.
 *  Signed in, "/" is still the landing page (with "Open your room" instead of "Sign in"); the app
 *  itself starts at /today. */
function SignedOut() {
  const path = usePath();
  // Dev-only preview of onboarding (it normally needs a signed-in account); saving won't work here.
  if (import.meta.env.DEV && path === '/dev/onboarding') return <Onboarding initial={null} onDone={() => navigate('/')} />;
  if (path !== '/') return <SignIn />;
  return <Landing onGetStarted={() => navigate('/signin')} onSignIn={() => navigate('/signin')} />;
}

const DEMO_SESSION = { user: { id: 'demo', email: 'demo@example.com' } } as unknown as Session;

/** Signed in: the landing page at "/", everything else is the app (onboarding first if needed). */
function SignedIn({ email, children }: { email: string | null; children: ReactNode }) {
  const path = usePath();
  if (path !== '/') return <>{children}</>;
  return <Landing account={email} onGetStarted={() => navigate('/today')} onSignIn={() => navigate('/today')} />;
}

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(DEMO ? DEMO_SESSION : undefined);
  const [pastWelcome, setPastWelcome] = useState(false);

  useEffect(() => {
    if (DEMO) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // Back from the sign-in link or Google: go on to the page they were opening, if any.
      if (event === 'SIGNED_IN') {
        const next = takeReturnTo();
        if (next && next !== window.location.pathname) navigate(next);
      }
      if (!s) setPastWelcome(false);
      // provider_refresh_token only ever appears in this one callback, right after OAuth
      // completes — Supabase doesn't store it, so this is the only chance to save it.
      if (s?.provider_refresh_token) captureGmailConnection(s).catch(console.error);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const loadedProfile = useAsync(() => (session && !DEMO ? fetchProfile() : Promise.resolve(null)), [session?.user.id]);
  // pastWelcome only matters right after Onboarding finishes, before loadedProfile has
  // refetched — a reload re-derives everything from the saved profile instead, so an
  // already-onboarded user never gets routed back through the welcome screen just by
  // refreshing the page.
  const needsOnboarding = !DEMO && !pastWelcome && !loadedProfile.data?.full_name;

  if (session === undefined) return <SplitFlapLoader />;
  return (
    <RouterProvider>
      <StageProvider>
        <ToastProvider>
          <Suspense fallback={<SplitFlapLoader />}>
            {!session ? (
              <SignedOut />
            ) : (
              <SignedIn email={session.user.email ?? null}>
                {loadedProfile.loading ? <SplitFlapLoader caption="Opening your room" /> : needsOnboarding ? (
                  <Onboarding initial={loadedProfile.data} onDone={() => setPastWelcome(true)} />
                ) : (
                  <Layout email={session.user.email ?? null}>
                    <Suspense fallback={<Loading rows={4} />}>
                      <Routes />
                    </Suspense>
                  </Layout>
                )}
              </SignedIn>
            )}
          </Suspense>
        </ToastProvider>
      </StageProvider>
    </RouterProvider>
  );
}
