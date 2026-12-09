// The per-train measurements Stats is built on. Durations only use reported dates, not ones marked
// inferred, derived or approximate.
import { daysBetween } from '../date';
import { lineDelayStory } from '../delay-story';
import { dateQualification } from '../evidence';
import { lines } from '../lines';
import { rollingStockDesign, type TrainDesign } from '../presentation';
import { resolvedTrainsets } from '../resolve';
import type { ResolvedTrainset } from '../types';

export interface FleetTrain {
  id: string;
  number: string;
  contractId: string;
  line: string;
  maker: string;
  design?: TrainDesign;
  /** Delivered by today, whatever the date's basis. */
  arrived?: string;
  /** Reported dates only, for durations. */
  dispatchedOn?: string;
  arrivedOn?: string;
  servedOn?: string;
  transitDays?: number;
  /** Factory to depot from any recorded dates (approximate ones included), unless a reviewed note
   * says the dates don't measure the trip. Used for the trend chart. */
  trip?: { days: number; approx: boolean };
  /** Depot arrival to first passengers, or to today while still waiting. */
  depotDays?: number;
  waiting: boolean;
  /** The train reached the depot before its line first opened to passengers. */
  beforeOpening: boolean;
}

function reportedDate(t: ResolvedTrainset, key: string, today: string): string | undefined {
  const m = t.milestones.find((x) => x.key === key);
  if (!m || m.date > today) return undefined;
  const p = m.presentation;
  return p?.inferred || p?.derived || p?.approximate ? undefined : m.date;
}

/** A date the site shows as exact: no "on or before/after", no unconfirmed note, nothing inferred. */
function exactDate(t: ResolvedTrainset, key: string, today: string): string | undefined {
  const m = t.milestones.find((x) => x.key === key);
  if (!m || m.date > today) return undefined;
  const q = dateQualification(m);
  return q.relation === 'exact' && !q.inferred && !q.derived && !q.approximate ? m.date : undefined;
}

// Trips left out of the factory-to-depot trend because their own notes say the stored dates don't
// measure the journey. Keyed to the stored date, so an exclusion lapses if that date is corrected.
const tripExclusions: Record<string, { key: 'factory_dispatch' | 'depot_arrival'; date: string; reason: string }> = {
  'bmrcl-4rs-dm-ts002': { key: 'factory_dispatch', date: '2025-01-06', reason: 'dispatch date is the flag-off ceremony; the coaches left in late January' },
  'bmrcl-4rs-dm-ts011': { key: 'factory_dispatch', date: '2026-04-13', reason: 'dispatch only known as on or after 13 Apr' },
  'bmrcl-4rs-dm-ts018': { key: 'depot_arrival', date: '2026-04-14', reason: 'arrival only known as on or before 14 Apr, and it left in two halves' }
};

function tripOf(t: ResolvedTrainset, today: string): { days: number; approx: boolean } | undefined {
  const dispatch = t.milestones.find((m) => m.key === 'factory_dispatch');
  const arrival = t.milestones.find((m) => m.key === 'depot_arrival');
  if (!dispatch || !arrival || arrival.date > today) return undefined;
  const ex = tripExclusions[t.id];
  if (ex && (ex.key === 'factory_dispatch' ? dispatch : arrival).date === ex.date) return undefined;
  const approx = !exactDate(t, 'factory_dispatch', today) || !exactDate(t, 'depot_arrival', today);
  return { days: daysBetween(dispatch.date, arrival.date), approx };
}

/** First passenger opening of any section of each line, from the reviewed timelines. */
function firstOpenings(today: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of Object.keys(lines)) {
    const dates = (lineDelayStory(line, today)?.sections ?? []).flatMap((s) => (s.opening ? [s.opening.date] : [])).sort();
    if (dates.length) out[line] = dates[0];
  }
  return out;
}

export function fleetTrains(today: string): FleetTrain[] {
  const openings = firstOpenings(today);
  return resolvedTrainsets.map((t) => {
    const arrivedAny = t.milestones.find((m) => m.key === 'depot_arrival')?.date;
    const arrived = arrivedAny && arrivedAny <= today ? arrivedAny : undefined;
    const dispatchedOn = reportedDate(t, 'factory_dispatch', today);
    const arrivedOn = reportedDate(t, 'depot_arrival', today);
    const servedOn = reportedDate(t, 'revenue_induction', today);
    // Factory to depot is a short trip, so a loose date on either end can swamp it: both must be exact.
    const exactDispatch = exactDate(t, 'factory_dispatch', today);
    const exactArrival = exactDate(t, 'depot_arrival', today);
    const served = t.milestones.some((m) => m.key === 'revenue_induction' && m.date <= today);
    const opening = openings[t.displayLine];
    return {
      id: t.id,
      number: t.trainsetNumber,
      contractId: t.contractId,
      line: t.displayLine,
      maker: t.manufacturer,
      design: rollingStockDesign[t.rollingStockId],
      arrived,
      dispatchedOn,
      arrivedOn,
      servedOn,
      transitDays: exactDispatch && exactArrival ? daysBetween(exactDispatch, exactArrival) : undefined,
      trip: tripOf(t, today),
      depotDays: arrivedOn && (servedOn || !served) ? daysBetween(arrivedOn, servedOn ?? today) : undefined,
      waiting: Boolean(arrived) && !served,
      beforeOpening: Boolean(arrived) && (!opening || arrived! < opening)
    };
  });
}
