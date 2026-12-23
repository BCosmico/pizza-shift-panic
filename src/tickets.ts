/** Courier Tickets rules (plans/COURIER_TICKETS_PLAN.md). Pure: no DOM, storage or dates. */
import { comboTier, type Cue, type Run } from './game.ts';
import { escapeTips } from './tips.ts';
import { rankItem } from './unlocks.ts';

/** Saved in the profile. `rank` is the number of completed ranks; `progress` holds "in total" tickets only. */
export interface TicketState { rank: number; progress: Record<string, number>; done: string[]; skipped?: string }

type Stat = 'pizzas' | 'near' | 'jumps' | 'events' | 'fire' | 'clean' | 'order' | 'score' | 'slices';
export interface Ticket {
  id: string;
  label: string;
  stat: Stat;
  target: number;
  /** Progress carries over between shifts. Otherwise it starts from zero each shift. */
  total?: boolean;
  /** Fire tickets: the multiplier to reach. */
  tier?: number;
}

/** The three tickets to finish at each rank, from rank 0. IDs are saved, so keep them stable. */
export const ticketRanks: Ticket[][] = [
  [
    { id: 'deliver-1', label: 'Deliver 1 pizza', stat: 'pizzas', target: 1 },
    { id: 'near-3', label: '3 close calls in a shift', stat: 'near', target: 3 },
    { id: 'jumps-3', label: '3 jumps in a shift', stat: 'jumps', target: 3 },
  ],
  [
    { id: 'events-2', label: 'Beat 2 mega events in total', stat: 'events', target: 2, total: true },
    { id: 'fire-2', label: 'Reach ×2 fire', stat: 'fire', target: 1, tier: 2 },
    { id: 'near-15', label: '15 close calls in total', stat: 'near', target: 15, total: true },
  ],
  [
    { id: 'deliver-3-total', label: 'Deliver 3 pizzas in total', stat: 'pizzas', target: 3, total: true },
    { id: 'jumps-15', label: '15 jumps in total', stat: 'jumps', target: 15, total: true },
    { id: 'events-5', label: 'Beat 5 mega events in total', stat: 'events', target: 5, total: true },
  ],
  [
    { id: 'clean-1', label: 'One delivery without a crash', stat: 'clean', target: 1 },
    { id: 'fire-3', label: 'Reach ×3 fire', stat: 'fire', target: 1, tier: 3 },
    { id: 'order-1', label: 'Complete 1 special order', stat: 'order', target: 1 },
  ],
  [
    { id: 'deliver-3-shift', label: 'Deliver 3 pizzas in a shift', stat: 'pizzas', target: 3 },
    { id: 'score-6000', label: 'Score 6,000 in a shift', stat: 'score', target: 6000 },
    { id: 'slices-5', label: 'Collect 5 slices in total', stat: 'slices', target: 5, total: true },
  ],
];
export const MAX_RANK = ticketRanks.length;
const activeTickets = (rank: number) => ticketRanks[rank] ?? [];

/** One shift's counting. Kept in memory only, so a reload, restart or new shift starts it from zero. */
export interface TicketShift {
  /** What this shift added to each ticket. For "in a shift" tickets this is their progress. */
  gains: Record<string, number>;
  /** Run counters already counted, so a repeated cue adds nothing. */
  seen: { pizzas: number; near: number; jumps: number; order: number };
  eventSection?: number;
  sliceSection?: number;
  slices: number;
  /** Course whose missed Cloud Hop landing was left out of the jumps. */
  cloudSection?: number;
  /** The rank finished during this shift, as it stood. Once set, nothing more counts until the next shift. */
  finished?: TicketState;
}

export const emptyTickets = (): TicketState => ({ rank: 0, progress: {}, done: [] });
export const emptyShift = (): TicketShift => ({ gains: {}, seen: { pizzas: 0, near: 0, jumps: 0, order: 0 }, slices: 0 });

// The success cues come from escapeTips, so a new mega event counts by itself.
const eventCues = new Set<string>(Object.values(escapeTips).flatMap(cues => Object.keys(cues)));

/**
 * A valid state from whatever was saved. A damaged rank starts over and damaged details of a rank are dropped. A rank
 * from a later version, with more ranks, counts as the last one here.
 */
export function readTickets(data: unknown): TicketState {
  const saved = data as Partial<TicketState> | null | undefined;
  if (typeof saved?.rank !== 'number' || !Number.isInteger(saved.rank) || saved.rank < 0) return emptyTickets();
  const rank = Math.min(saved.rank, MAX_RANK);
  const tickets = activeTickets(rank);
  const skipped = tickets.find(t => t.id === saved.skipped)?.id;
  const done = tickets.filter(({ id }) => id === skipped || (Array.isArray(saved.done) && saved.done.includes(id)))
    .map(t => t.id);
  const progress: Record<string, number> = {};
  for (const { id, total, target } of tickets) {
    const value = saved.progress?.[id];
    if (total && typeof value === 'number' && Number.isFinite(value) && value >= 1) {
      // An unfinished total at or past its target, as after a lowered target, stops one short. The next count
      // finishes it and pays normally.
      progress[id] = Math.min(done.includes(id) ? target : target - 1, Math.floor(value));
    }
  }
  // A finished rank is never saved with its tickets, so three done is damage: start the rank over, unpaid.
  if (tickets.length && done.length === tickets.length) return { rank, progress: {}, done: [] };
  return { rank, progress, done, ...(skipped && { skipped }) };
}

export interface TicketUpdate {
  /** The same object as the input when nothing that is saved changed. */
  state: TicketState;
  shift: TicketShift;
  /** Tickets finished by this event. */
  finished: string[];
  /** The rank just reached. */
  rank?: number;
}

/**
 * Counts one cue, or a manual restart. Counts are read from the run's counters rather than from the cue, so a
 * repeated cue adds nothing and a change whose own cue never came is picked up by the next one.
 */
export function updateTickets(state: TicketState, shift: TicketShift, run: Run, event: Cue | 'restart'): TicketUpdate {
  if (shift.finished || state.rank >= MAX_RANK) return { state, shift, finished: [] };
  const seen = { pizzas: run.deliveries, near: run.closeCalls, jumps: run.jumps, order: run.completedOrders };
  const next: TicketShift = { ...shift, seen };
  // The road landing after a missed cloud raises run.jumps, but it is a wipeout and not a scored touchdown.
  const missedCloud = run.cloudOutcome === 'miss' && !run.cloudFlight && shift.cloudSection !== run.section;
  if (missedCloud) next.cloudSection = run.section;
  const added: Record<Exclude<Stat, 'fire' | 'score'>, number> = {
    pizzas: Math.max(0, seen.pizzas - shift.seen.pizzas),
    near: Math.max(0, seen.near - shift.seen.near),
    jumps: Math.max(0, seen.jumps - shift.seen.jumps - Number(missedCloud)),
    order: Math.max(0, seen.order - shift.seen.order),
    events: 0,
    clean: Number(event === 'deliver' && run.hits === run.startHits),
    slices: 0,
  };
  // One mega event per course.
  if (eventCues.has(event) && shift.eventSection !== run.section) {
    added.events = 1;
    next.eventSection = run.section;
  }
  const collected = run.slicesCollected.size;
  if (collected) {
    const counted = shift.sliceSection === run.section ? shift.slices : 0;
    added.slices = Math.max(0, collected - counted);
    next.sliceSection = run.section;
    next.slices = Math.max(counted, collected);
  }

  const gains = { ...shift.gains };
  const progress = { ...state.progress };
  const done = [...state.done];
  const finished: string[] = [];
  let changed = false;
  for (const { id, stat, target, total, tier } of activeTickets(state.rank)) {
    if (done.includes(id)) continue;
    const old = (total ? progress[id] : gains[id]) ?? 0;
    const value = Math.min(target, stat === 'score' ? Math.max(old, run.score)
      : stat === 'fire' ? Math.max(old, Number(comboTier(run.comboCount) >= tier!))
      : old + added[stat]);
    if (value <= old) continue;
    gains[id] = (gains[id] ?? 0) + value - old;
    if (total) {
      progress[id] = value;
      changed = true;
    }
    if (value >= target) {
      done.push(id);
      finished.push(id);
      changed = true;
    }
  }
  next.gains = gains;
  if (!changed) return { state, shift: next, finished };
  const result = complete({ ...state, progress, done });
  if (result.completed) next.finished = result.completed;
  return { state: result.state, shift: next, finished, ...(result.completed && { rank: result.state.rank }) };
}

// Finishing the third ticket raises the rank. The next three start empty.
function complete(state: TicketState): { state: TicketState; completed?: TicketState } {
  if (!activeTickets(state.rank).every(t => state.done.includes(t.id))) return { state };
  return { state: { rank: state.rank + 1, progress: {}, done: [] }, completed: state };
}

/** Whether this rank's one skip is still available. */
export const canSkip = (state: TicketState) => state.rank < MAX_RANK && !state.skipped;

/** The state after skipping a ticket, or undefined if it cannot be skipped. `completed` is set on a rank-up. */
export function skipTicket(state: TicketState, id: string) {
  if (!canSkip(state) || state.done.includes(id) || !activeTickets(state.rank).some(t => t.id === id)) return;
  return complete({ ...state, done: [...state.done, id], skipped: id });
}

export interface TicketView {
  id: string;
  label: string;
  /** Capped at `target`. A finished or skipped ticket shows the target. */
  value: number;
  target: number;
  done: boolean;
  skipped: boolean;
  /** How much this shift added. */
  gain: number;
}

function views(state: TicketState, shift: TicketShift): TicketView[] {
  return activeTickets(state.rank).map(({ id, label, target, total }) => {
    const done = state.done.includes(id);
    const skipped = state.skipped === id;
    const value = done ? target : Math.min(target, (total ? state.progress[id] : shift.gains[id]) ?? 0);
    return { id, label, value, target, done, skipped, gain: skipped ? 0 : shift.gains[id] ?? 0 };
  });
}

/** The three tickets for the menu: the ones the next shift counts. Empty once all ranks are earned. */
export const menuTickets = (state: TicketState) => views(state, emptyShift());

/** The three tickets for the results: the finished three after a rank-up shift, otherwise the current ones. */
export const resultTickets = (state: TicketState, shift: TicketShift) => views(shift.finished ?? state, shift);

export const allRanksEarned = (state: TicketState) => state.rank >= MAX_RANK;
/** What finishing the current three unlocks. */
export const nextUnlock = (state: TicketState) => rankItem(state.rank + 1);
export const nextUnlockName = (state: TicketState) => nextUnlock(state)?.item.name;
