// The fleet on a date: what the home page's "Fleet today" panel, /api/fleet.json and the Fleet header show.
import { pendingOn } from './contract-progress';
import { lineOrder } from './presentation';
import { decorateTrainsetForDate, resolvedTrainsets } from './resolve';
import type { DatedTrainset, ResolvedTrainset } from './types';

/**
 * Trains running outside the tracked contracts (legacy 2RS-DM / 3RS-DM fleets on Purple and Green).
 * Owner-supplied figure, not a dataset record: update here when it changes. They are all in service.
 */
export const untrackedFleet = {
  trainsets: 57,
  lines: ['purple', 'green'],
  contracts: '2RS-DM and 3RS-DM',
  label: 'older trains on Purple and Green'
};

export const trackedContractsLabel = '4RS-DM and 5RS-DM';

interface StageCounts { inService: number; testing: number; inTransit: number }

export interface FleetSnapshot extends StageCounts {
  date: string;
  /** Tracked trains only; the top-level counts add the older fleet to `inService`. */
  tracked: StageCounts;
  /** Ordered but not yet shipped. */
  pending: number;
  /** Tracked trains as of the date, by line in opening order (any line not in that order comes last);
   * lines with no trains are left out. */
  lines: (StageCounts & { line: string; trains: DatedTrainset[] })[];
}

function countStages(trains: DatedTrainset[]): StageCounts {
  const n = (stage: string) => trains.filter((t) => t.currentStage.id === stage).length;
  return { inService: n('service'), testing: n('testing'), inTransit: n('dispatch') };
}

/** Status of every tracked train on `date`. Pass a subset (e.g. filtered trains) to count only those;
 * the older fleet and pending orders always describe the whole fleet. */
export function fleetSnapshot(date: string, trains: ResolvedTrainset[] = resolvedTrainsets): FleetSnapshot {
  const dated = trains.map((t) => decorateTrainsetForDate(t, date));
  const tracked = countStages(dated);
  const lineIds = [...new Set([...lineOrder, ...dated.map((t) => t.displayLine)])];
  const lines = lineIds.flatMap((line) => {
    const onLine = dated.filter((t) => t.displayLine === line);
    return onLine.length ? [{ line, trains: onLine, ...countStages(onLine) }] : [];
  });
  return { date, ...tracked, inService: tracked.inService + untrackedFleet.trainsets, tracked, pending: pendingOn(date), lines };
}
