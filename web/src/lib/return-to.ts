/*
 * Deep links across sign-in. Opening /jobs/123 signed out shows the sign-in page at that address;
 * we remember the address here, and once the sign-in link (or Google) brings the visitor back
 * signed in, App sends them on to it instead of the landing page.
 *
 * Kept in localStorage (not the redirect URL) so it needs no extra Supabase redirect-URL rules
 * and survives the email link opening in a new tab of the same browser. A link opened on another
 * device simply lands on the landing page, as any fresh visit does.
 */
const KEY = 'unslog-return-to';
const MAX_AGE_MS = 2 * 60 * 60 * 1000; // sign-in links expire well within this

export function rememberReturnTo(path: string) {
  if (path === '/' || path === '/signin' || !path.startsWith('/')) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    /* private mode: the visitor just lands on the landing page */
  }
}

/** The remembered address, if any and still fresh; reading it clears it so it is used once. */
export function takeReturnTo(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    if (!raw) return null;
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
    if (typeof at !== 'number' || Date.now() - at > MAX_AGE_MS) return null;
    return path;
  } catch {
    return null;
  }
}
