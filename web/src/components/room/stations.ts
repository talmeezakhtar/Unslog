import { BarChart3, Briefcase, KanbanSquare, Send, SlidersHorizontal, SquareCheckBig, type LucideIcon } from 'lucide-react';

/** The Morning Room's stations, left to right along the window. Each page is one station; the
 *  camera dollies to it on navigation. `x` is the station's centre on the room's long axis. */
export const STATIONS: Array<{ to: string; label: string; place: string; icon: LucideIcon; x: number }> = [
  { to: '/today', label: 'Today', place: 'The desk', icon: SquareCheckBig, x: -12.5 },
  { to: '/jobs', label: 'Jobs', place: 'Departures', icon: Briefcase, x: -7.5 },
  { to: '/pipeline', label: 'Pipeline', place: 'The board', icon: KanbanSquare, x: -2.5 },
  { to: '/outreach', label: 'Outreach', place: 'The outbox', icon: Send, x: 2.5 },
  { to: '/insights', label: 'Insights', place: 'The map table', icon: BarChart3, x: 7.5 },
  { to: '/settings', label: 'Settings', place: 'The control panel', icon: SlidersHorizontal, x: 12.5 },
];

export function stationFor(path: string): number {
  const i = STATIONS.findIndex((s) => path.startsWith(s.to));
  return i < 0 ? 0 : i;
}
