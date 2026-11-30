export const LANES = ['Saved', 'Applied', 'Interview', 'Offer'] as const;

export type BoardCard = { id: number; title: string; company: string; score: number; lane: number };

/** Sample applications for the landing-page board demo. */
export const BOARD_SAMPLE: BoardCard[] = [
  { id: 1, title: 'Senior Backend Developer', company: 'Logistics group', score: 88, lane: 0 },
  { id: 2, title: 'Full Stack Engineer', company: 'Fintech startup', score: 84, lane: 0 },
  { id: 3, title: 'Platform Engineer', company: 'Airline group', score: 79, lane: 1 },
  { id: 4, title: 'Node.js Engineer', company: 'Payments startup', score: 81, lane: 1 },
  { id: 5, title: 'Software Engineer II', company: 'Retail group', score: 73, lane: 2 },
];
