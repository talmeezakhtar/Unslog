import { ArrowLeft, Loader, Mail } from 'lucide-react';
import { lazy, Suspense, useState, type FormEvent } from 'react';
import { Logo } from '../components/Logo';
import { canRender3d, useStage } from '../components/three/stage';
import { Link, usePath } from '../lib/router';
import { rememberReturnTo } from '../lib/return-to';
import { isConfigured, signInWithGmail, supabase } from '../lib/supabase';

const HeroScene = lazy(() => import('../components/landing/HeroScene'));

/** Google's own mark, in its own colours (used only on the "Continue with Google" button). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Sign in over the same night city as the landing page: a one-time email link, or Google. */
export function SignIn() {
  const [can3d] = useState(canRender3d);
  useStage(can3d);
  const path = usePath();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    rememberReturnTo(path);
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    setSending(false);
    if (error) setError(error.message);
    else setSent(true);
  };

  const google = async () => {
    setError(null);
    rememberReturnTo(path);
    const { error } = await signInWithGmail();
    if (error) setError(error.message);
  };

  return (
    <div className="signin" data-theme="night">
      {can3d && (
        <Suspense fallback={null}>
          <HeroScene className="signin-view" onPick={() => {}} />
        </Suspense>
      )}
      <div className="hero-scrim" aria-hidden="true" />
      <header className="signin-top">
        <Link to="/" className="brand">
          <Logo />
          <span className="brand-name">Unslog</span>
        </Link>
      </header>

      <main className="signin-card" aria-live="polite">
        {sent ? (
          <>
            <Mail size={28} className="signin-icon" aria-hidden="true" />
            <h1>Check your inbox</h1>
            <p className="muted">
              We sent a sign-in link to <strong className="signin-email">{email}</strong>. Open it on this device and you're in.
            </p>
            <button type="button" className="btn btn-ghost" onClick={() => setSent(false)}>
              <ArrowLeft size={16} aria-hidden="true" /> Use a different email
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">03:00 · Dubai</p>
            <h1>Sign in to Unslog</h1>
            <p className="muted">We'll email you a one-time link. No password to remember.</p>
            {!isConfigured && (
              <p className="signin-note" role="alert">
                Sign-in isn't connected on this copy yet: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env and restart the dev server.
              </p>
            )}
            <form className="signin-form" onSubmit={sendLink}>
              <div className="field">
                <label htmlFor="signin-email">Email</label>
                <input
                  id="signin-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!isConfigured}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-hero" disabled={!isConfigured || sending}>
                {sending ? <Loader size={18} className="spin" aria-hidden="true" /> : <Mail size={18} aria-hidden="true" />}
                {sending ? 'Sending…' : 'Email me a sign-in link'}
              </button>
            </form>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="signin-or" aria-hidden="true">
              <span>or</span>
            </div>
            <button type="button" className="btn btn-hero btn-ghost" onClick={google} disabled={!isConfigured}>
              <GoogleMark /> Continue with Google
            </button>
            <p className="xs muted">Google sign-in also lets Unslog read your job-alert emails. It's limited to approved testers while Google reviews the app; email works for everyone.</p>
          </>
        )}
      </main>
    </div>
  );
}
