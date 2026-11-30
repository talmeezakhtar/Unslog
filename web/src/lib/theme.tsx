import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Night / Morning. By default the theme follows the clock in Dubai, where the pipeline runs
 * (morning 07:00–18:59, night otherwise); clicking the toggle pins a choice. index.html runs
 * the same rule inline before first paint so there is no flash of the wrong theme.
 */
export type Theme = 'night' | 'morning';
const KEY = 'unslog-theme';

export function dubaiTheme(now = new Date()): Theme {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Dubai' }).format(now));
  return hour >= 7 && hour < 19 ? 'morning' : 'night';
}

function pinned(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'night' || v === 'morning' ? v : null;
  } catch {
    return null;
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'night' ? '#0d1220' : '#faf7f2');
}

/** The current theme; re-renders when it changes (toggle, or the Dubai clock crossing 07:00/19:00). */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || pinned() || dubaiTheme());

  useEffect(() => {
    const sync = () => setThemeState(document.documentElement.dataset.theme as Theme);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const tick = window.setInterval(() => !pinned() && apply(dubaiTheme()), 60_000);
    return () => {
      mo.disconnect();
      window.clearInterval(tick);
    };
  }, []);

  const setTheme = (t: Theme) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* private mode: the choice just won't persist */
    }
    apply(t);
  };
  return [theme, setTheme];
}

export function ThemeToggle({ className = 'btn btn-small btn-quiet' }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  const next = theme === 'night' ? 'morning' : 'night';
  return (
    <button type="button" className={className} onClick={() => setTheme(next)} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      {theme === 'night' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  );
}
