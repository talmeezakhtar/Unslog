import { applications, jobFeed, outreachLog, profile, setApplicationStatus, setDismissed, sources, topMatches } from './api';
import { DEMO } from './demo';
import type { ApplicationStatus } from './types';

/*
 * What the Morning Room's stations show, flattened to just what the 3D needs. Real data comes
 * from the same API calls the pages use; in the dev-only ?demo preview it comes from the
 * in-memory sample below, and actions change that sample so the interactions can be tried.
 */

export type RoomCard = { matchId: string; jobId: string; title: string; company: string; city: string; score: number | null; seenAt?: string };
export type RoomApp = { jobId: string; title: string; company: string; status: ApplicationStatus };
export type RoomNote = { name: string; company: string; channel: string; status: 'sent' | 'replied' | 'no_reply'; sentAt: string };
/** What the settings console shows. Read-only: editing happens in the Settings form beside it. */
export type RoomSettings = {
  minScore: number;
  followUpDays: number;
  aiPerDay: number;
  digest: 'none' | 'telegram' | 'email';
  visa: 'visit' | 'resident' | 'needs_sponsorship';
  cities: string[];
  gmail: boolean;
  sources: Array<{ name: string; enabled: boolean; ok: boolean }>;
};
export type RoomData = {
  desk: RoomCard[];
  wall: RoomCard[];
  board: RoomApp[];
  sent: number;
  replied: number;
  outbox: RoomNote[];
  cities: Array<{ city: string; jobs: number }>;
  settings: RoomSettings | null;
};

export const EMPTY_ROOM: RoomData = { desk: [], wall: [], board: [], sent: 0, replied: 0, outbox: [], cities: [], settings: null };

function countCities(cards: RoomCard[]) {
  const by = new Map<string, number>();
  for (const c of cards) if (c.city) by.set(c.city, (by.get(c.city) ?? 0) + 1);
  return [...by.entries()].map(([city, jobs]) => ({ city, jobs })).sort((a, b) => b.jobs - a.jobs);
}

async function live(): Promise<RoomData> {
  const [top, feed, apps, sent, me, srcs] = await Promise.all([
    topMatches(5),
    jobFeed({ view: 'new', sort: 'newest', page: 0, pageSize: 60 }),
    applications(),
    outreachLog(),
    profile().catch(() => null),
    sources().catch(() => []),
  ]);
  const card = (m: (typeof top)[number]): RoomCard => ({
    matchId: m.id,
    jobId: m.job_id,
    title: m.job.title,
    company: m.job.company?.name ?? 'Company not listed',
    city: m.job.city ?? '',
    score: m.score,
    seenAt: m.job.posted_at ?? m.job.first_seen_at,
  });
  const wall = feed.rows.map(card);
  return {
    desk: top.map(card),
    wall: wall.slice(0, 9),
    board: apps.filter((a) => a.job).map((a) => ({ jobId: a.job_id, title: a.job!.title, company: a.job!.company?.name ?? '', status: a.status })),
    sent: sent.length,
    replied: sent.filter((o) => o.status === 'replied').length,
    outbox: sent.slice(0, 6).map((o) => ({
      name: o.contact?.name ?? 'Contact',
      company: o.contact?.company?.name ?? o.job?.title ?? '',
      channel: o.channel,
      status: o.status,
      sentAt: o.sent_at,
    })),
    cities: countCities(wall),
    settings: me && {
      minScore: me.min_score,
      followUpDays: me.follow_up_days,
      aiPerDay: me.max_ai_jobs_per_day,
      digest: me.digest_channel,
      visa: me.visa_status,
      cities: me.cities,
      gmail: me.gmail_connected,
      sources: srcs.map((x) => ({ name: x.name, enabled: x.enabled, ok: !x.last_error })),
    },
  };
}

/* ---------- dev-only sample, so the room can be tried without a database ---------- */

const sample: RoomData = {
  desk: [
    ['Senior Backend Developer', 'Logistics group', 'Dubai', 88],
    ['Full Stack Engineer', 'Fintech startup', 'Dubai', 84],
    ['Platform Engineer', 'Airline group', 'Dubai', 79],
    ['Data Engineer', 'Bank', 'Abu Dhabi', 76],
    ['Node.js Developer', 'Agency', 'Sharjah', 71],
  ].map(([title, company, city, score], i) => ({ matchId: `m${i}`, jobId: `j${i}`, title: String(title), company: String(company), city: String(city), score: Number(score), seenAt: new Date(Date.now() - i * 47 * 60000).toISOString() })),
  wall: [],
  board: [
    { jobId: 'a1', title: 'Backend Engineer', company: 'Retail group', status: 'applied' },
    { jobId: 'a2', title: 'Software Engineer II', company: 'Telecom', status: 'follow_up_due' },
    { jobId: 'a3', title: 'Node.js Engineer', company: 'Payments startup', status: 'interview' },
    { jobId: 'a4', title: 'DevOps Engineer', company: 'Logistics', status: 'saved' },
  ],
  sent: 5,
  replied: 2,
  outbox: [
    ['Hiring manager', 'Retail group', 'replied', 1],
    ['Engineering lead', 'Payments startup', 'replied', 2],
    ['Recruiter', 'Telecom', 'sent', 3],
    ['CTO', 'Logistics', 'no_reply', 6],
    ['Talent partner', 'Airline group', 'sent', 8],
  ].map(([name, company, status, days]) => ({
    name: String(name),
    company: String(company),
    channel: 'linkedin',
    status: status as RoomNote['status'],
    sentAt: new Date(Date.now() - Number(days) * 86400000).toISOString(),
  })),
  cities: [],
  settings: {
    minScore: 70,
    followUpDays: 6,
    aiPerDay: 40,
    digest: 'telegram',
    visa: 'visit',
    cities: ['Dubai', 'Sharjah', 'Abu Dhabi'],
    gmail: true,
    sources: [
      { name: 'Job alerts', enabled: true, ok: true },
      { name: 'Jooble', enabled: true, ok: false },
      { name: 'Careers pages', enabled: true, ok: true },
      { name: 'LinkedIn', enabled: false, ok: true },
    ],
  },
};
sample.wall = [
  ...sample.desk,
  ...['Frontend Developer', 'QA Engineer', 'Cloud Architect', 'iOS Developer'].map((title, i) => ({ matchId: `w${i}`, jobId: `w${i}`, title, company: 'Sample company', city: ['Dubai', 'Abu Dhabi', 'Dubai', 'Al Ain'][i]!, score: 60 + i * 3, seenAt: new Date(Date.now() - (i + 1) * 26 * 3600000).toISOString() })),
];
sample.cities = countCities(sample.wall);

export async function roomData(): Promise<RoomData> {
  if (DEMO) return structuredClone(sample);
  return live();
}

/** Save a match to the pipeline (it leaves the desk and lands in Saved on the board). */
export async function saveFromDesk(card: RoomCard): Promise<void> {
  if (DEMO) {
    sample.desk = sample.desk.filter((c) => c.matchId !== card.matchId);
    sample.board.unshift({ jobId: card.jobId, title: card.title, company: card.company, status: 'saved' });
    return;
  }
  await setApplicationStatus(card.jobId, 'saved');
}

/** Dismiss a match (it leaves the desk; it can be restored from Jobs → Dismissed). */
export async function dismissFromDesk(card: RoomCard): Promise<void> {
  if (DEMO) {
    sample.desk = sample.desk.filter((c) => c.matchId !== card.matchId);
    return;
  }
  await setDismissed(card.matchId, true);
}

export async function moveOnBoard(app: RoomApp, status: ApplicationStatus): Promise<void> {
  if (DEMO) {
    const a = sample.board.find((x) => x.jobId === app.jobId);
    if (a) a.status = status;
    return;
  }
  await setApplicationStatus(app.jobId, status);
}
