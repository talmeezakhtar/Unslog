import { isConfigured } from './supabase';

/**
 * Dev-only preview: with no Supabase configured, opening the app with ?demo signs in a fake
 * "demo" user so the signed-in shell can be looked at. `import.meta.env.DEV` is false in every
 * production build, so this can never switch on for real users.
 */
export const DEMO =
  import.meta.env.DEV &&
  !isConfigured &&
  (() => {
    try {
      if (new URLSearchParams(window.location.search).has('demo')) sessionStorage.setItem('unslog-demo', '1');
      return sessionStorage.getItem('unslog-demo') === '1';
    } catch {
      return false;
    }
  })();
