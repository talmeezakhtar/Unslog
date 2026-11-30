import { AnimatePresence, motion } from 'framer-motion';
import { Box, LogOut, Square } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { aiUsageToday, followUpsDue } from '../lib/api';
import { notifyDataChanged, useAsync, useToast } from '../lib/hooks';
import { EMPTY_ROOM, dismissFromDesk, moveOnBoard, roomData, saveFromDesk, type RoomApp, type RoomCard } from '../lib/room-data';
import { STATUS_LABEL, type ApplicationStatus } from '../lib/types';
import { Link, navigate, usePath } from '../lib/router';
import { supabase } from '../lib/supabase';
import { ThemeToggle, useTheme } from '../lib/theme';
import { Logo } from './Logo';
import { STATIONS, stationFor } from './room/stations';
import { canRender3d, useStage } from './three/stage';

const RoomScene = lazy(() => import('./room/RoomScene'));
const FOCUS_KEY = 'unslog-focus';

/** The room needs WebGL, room to breathe beside the panel, and the visitor not having asked for
 *  focus mode (or less motion). Otherwise: the same pages, flat. */
function useRoom(): [boolean, boolean, () => void] {
  const [focus, setFocus] = useState(() => {
    try {
      return localStorage.getItem(FOCUS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 960px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 960px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const [capable] = useState(canRender3d);
  const toggle = () =>
    setFocus((f) => {
      try {
        localStorage.setItem(FOCUS_KEY, f ? '0' : '1');
      } catch {
        /* private mode: the choice just won't persist */
      }
      return !f;
    });
  return [capable && wide && !focus, capable && wide, toggle];
}

export function Layout({ children, email }: { children: ReactNode; email: string | null }) {
  const path = usePath();
  const due = useAsync(followUpsDue, [path]);
  const usage = useAsync(aiUsageToday, [path]);
  const [theme] = useTheme();
  const [room, canRoom, toggleRoom] = useRoom();
  useStage(room);
  const station = stationFor(path);
  const dueCount = due.data?.length ?? 0;
  // The room's own data; `live` so it refreshes whenever the page in the panel changes something.
  const room3d = useAsync(() => (room ? roomData() : Promise.resolve(EMPTY_ROOM)), [room], { live: true });
  const toast = useToast();
  const attempt = async (fn: () => Promise<void>, done: string) => {
    try {
      await fn();
      toast(done);
      notifyDataChanged();
    } catch (err) {
      toast({ title: "That didn't save", description: err instanceof Error ? err.message : String(err), variant: 'error' });
    }
  };
  const act = {
    open: (jobId: string) => navigate(`/jobs/${jobId}`),
    save: (card: RoomCard) => attempt(() => saveFromDesk(card), `Saved "${card.title}" to your pipeline`),
    dismiss: (card: RoomCard) => attempt(() => dismissFromDesk(card), `Dismissed "${card.title}". It's under Jobs → Dismissed.`),
    move: (app: RoomApp, status: ApplicationStatus) => attempt(() => moveOnBoard(app, status), `Moved "${app.title}" to ${STATUS_LABEL[status]}`),
  };

  return (
    <div className={room ? 'app app-room' : 'app'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {room && (
        <Suspense fallback={null}>
          <RoomScene className="room-view" station={station} theme={theme} data={room3d.data ?? EMPTY_ROOM} act={act} onSelect={(i) => navigate(STATIONS[i]!.to)} />
        </Suspense>
      )}

      <header className="app-top">
        <Link to="/" className="brand">
          <Logo />
          <span className="brand-name">Unslog</span>
        </Link>
        <div className="app-account">
          <span className="xs muted">AI calls today: {usage.data ?? 0}</span>
          {email && (
            <span className="xs muted app-email" title={email}>
              {email}
            </span>
          )}
          <button className="btn btn-small btn-quiet" onClick={() => supabase.auth.signOut().then(() => navigate('/'))} title="Sign out">
            <LogOut size={15} aria-hidden="true" />
            <span className="visually-hidden">Sign out</span>
          </button>
        </div>
      </header>

      <main className="app-panel" id="main">
        <AnimatePresence mode="wait">
          <motion.div
            key={path}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            style={{ display: 'grid', gap: 'var(--space-5)', minWidth: 0 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="dock" aria-label="Main">
        {STATIONS.map((s, i) => (
          <Link key={s.to} to={s.to} className="dock-link" aria-current={i === station ? 'page' : undefined} aria-label={dueCount > 0 && s.to === '/pipeline' ? `${s.label}, ${dueCount} follow-ups due` : s.label} title={s.place}>
            <s.icon size={18} aria-hidden="true" />
            <span className="dock-label">{s.label}</span>
            {s.to === '/pipeline' && dueCount > 0 && (
              <span className="nav-count" aria-label={`${dueCount} follow-ups due`}>
                {dueCount}
              </span>
            )}
          </Link>
        ))}
        <span className="dock-sep" aria-hidden="true" />
        <ThemeToggle className="btn btn-small btn-quiet dock-tool" />
        {canRoom && (
          <button type="button" className="btn btn-small btn-quiet dock-tool" onClick={toggleRoom} aria-pressed={!room} title={room ? 'Focus mode: hide the 3D room' : 'Show the 3D room'}>
            {room ? <Square size={16} aria-hidden="true" /> : <Box size={16} aria-hidden="true" />}
            <span className="visually-hidden">{room ? 'Focus mode' : 'Show the 3D room'}</span>
          </button>
        )}
      </nav>
    </div>
  );
}
