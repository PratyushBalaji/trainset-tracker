// Contract progress: every figure about a tracked contract's order and its deliveries, defined once.
//
//   Delivered: the train reached its depot (a depot arrival on or before the date).
//   Shipped:   the train left the factory or reached the depot. "Pending delivery" counts trains not
//              shipped yet, so a train on the road is neither pending nor delivered: it is in transit.
//   Base order / ordered: the original order, and the original order plus line-named top-ups.
//
// The home page, the Contracts card, Stats, Stories and the Fleet headers all read these numbers here.
import { addDays, daysBetween } from './date';
import { contractCode, lineOrder, manufacturerShortLabels, rollingStockDesign, type TrainDesign } from './presentation';
import { dataset, decorateTrainsetForDate, resolvedTrainsets } from './resolve';
import type { RawContract, ResolvedTrainset } from './types';

export interface Delivery { train: ResolvedTrainset; date: string }

export interface ContractProgress {
  id: string;
  /** 4RS-DM */
  code: string;
  contract: RawContract;
  /** Short name of the maker building most of the base order (4RS-DM: Titagarh, though CRRC won it). */
  builder: string;
  /** Short names of the awardee and every builder, awardee first: "CRRC", "Titagarh". */
  makers: string[];
  design?: TrainDesign;
  baseOrder: number;
  /** Base order plus top-ups. */
  ordered: number;
  basis: 'trainsets' | 'cars';
  /** Trainsets from top-ups that name their line. */
  topUps: Partial<Record<string, number>>;
  /** The contract's own delivery terms, where a reviewed reading of its prose still applies. */
  schedule?: { due: string; window?: { from: string; to: string } };
  /** Depot arrivals on or before the date, oldest first. */
  deliveries: Delivery[];
  inService: number;
  perLine: { line: string; delivered: number; inService: number; ordered?: number }[];
  /** Median of the last eight non-zero gaps between deliveries, in days. */
  recentGap?: number;
  /** When the base order completes if that pace holds; only while it is incomplete. */
  projectedFinish?: string;
}

const deliveredOn = (t: ResolvedTrainset, date: string) => {
  const d = t.milestones.find((m) => m.key === 'depot_arrival')?.date;
  return d && d <= date ? d : undefined;
};
export const isDelivered = (t: ResolvedTrainset, date: string) => deliveredOn(t, date) !== undefined;
export const isShipped = (t: ResolvedTrainset, date: string) =>
  t.milestones.some((m) => (m.key === 'factory_dispatch' || m.key === 'depot_arrival') && m.date <= date);

// Reviewed readings of contract delivery terms (prose in trainsets.json). Each applies only while the
// stored text still matches, like reviewed-targets.ts.
const scheduleReadings: Record<string, { matches: string; due?: (awarded: string) => string; window?: { from: string; to: string } }> = {
  'bmrcl-4rs-dm': { matches: 'Original delivery period: 173 weeks; subsequently delayed', due: (awarded) => addDays(awarded, 173 * 7) },
  'bmrcl-5rs-dm': { matches: 'Original base-order delivery schedule: June 2025–May 2027; comprehensive maintenance for up to 15 years', window: { from: '2025-06-01', to: '2027-05-31' } }
};

function scheduleOf(id: string, c: RawContract): ContractProgress['schedule'] {
  const r = scheduleReadings[id];
  if (!r || c.contract_period !== r.matches) return undefined;
  if (r.due && c.awarded_on) return { due: r.due(c.awarded_on) };
  return r.window ? { due: r.window.to, window: r.window } : undefined;
}

const shortName = (maker: string) => manufacturerShortLabels[maker] ?? maker;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Base order in trainsets; from cars when only cars were ordered. Undefined if it doesn't divide. */
function baseOrderOf(c: RawContract): { trains: number; basis: 'trainsets' | 'cars' } | undefined {
  const carsPerTrain = dataset.rolling_stock[c.rolling_stock[0]]?.cars_per_trainset;
  const trains = c.base_trainsets ?? (c.base_cars && carsPerTrain ? c.base_cars / carsPerTrain : undefined);
  return trains !== undefined && Number.isInteger(trains) ? { trains, basis: c.base_trainsets ? 'trainsets' : 'cars' } : undefined;
}

const orderedOf = (c: RawContract, base: number) => base + (c.variations ?? []).reduce((n, v) => n + (v.additional_trainsets ?? 0), 0);

/** Tracked contracts with a whole-train base order: the ones every figure here covers. */
const trackedContracts = Object.entries(dataset.contracts).flatMap(([id, c]) => {
  const base = c.tracked === false ? undefined : baseOrderOf(c);
  return base ? [{ id, c, base }] : [];
});

function progressOf(id: string, c: RawContract, base: { trains: number; basis: 'trainsets' | 'cars' }, date: string): ContractProgress {
  const trains = resolvedTrainsets.filter((t) => t.contractId === id);
  const deliveries = trains.flatMap((train) => { const d = deliveredOn(train, date); return d ? [{ train, date: d }] : []; })
    .sort((a, b) => a.date.localeCompare(b.date));

  const byMaker = new Map<string, number>();
  for (const a of c.base_allocations ?? []) byMaker.set(a.manufacturer, (byMaker.get(a.manufacturer) ?? 0) + a.trainsets);
  const builder = shortName([...byMaker.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? c.awardee);

  const topUps: Partial<Record<string, number>> = {};
  for (const v of c.variations ?? []) if (v.intended_line) topUps[v.intended_line] = (topUps[v.intended_line] ?? 0) + (v.additional_trainsets ?? 0);

  const inServiceOn = (list: ResolvedTrainset[]) => list.filter((t) => decorateTrainsetForDate(t, date).currentStage.id === 'service').length;
  const lines = lineOrder.filter((l) => trains.some((t) => t.displayLine === l) || topUps[l]);
  const perLine = lines.map((line) => {
    const onLine = trains.filter((t) => t.displayLine === line);
    // Only a top-up names its line, so a per-line order size is known only when the base order doesn't serve it.
    const baseServesLine = c.rolling_stock.some((rs) => (dataset.rolling_stock[rs]?.intended_lines ?? []).includes(line));
    return { line, delivered: onLine.filter((t) => isDelivered(t, date)).length, inService: inServiceOn(onLine), ordered: !baseServesLine ? topUps[line] || undefined : undefined };
  });

  const gaps = deliveries.slice(1).map((d, i) => daysBetween(deliveries[i].date, d.date)).slice(-8).filter((g) => g > 0);
  const recentGap = gaps.length ? median(gaps) : undefined;
  const left = base.trains - deliveries.length;

  return {
    id,
    code: contractCode(id),
    contract: c,
    builder,
    makers: [...new Set([c.awardee, ...byMaker.keys()].map(shortName))],
    design: rollingStockDesign[c.rolling_stock[0]],
    baseOrder: base.trains,
    ordered: orderedOf(c, base.trains),
    basis: base.basis,
    topUps,
    schedule: scheduleOf(id, c),
    deliveries,
    inService: inServiceOn(trains),
    perLine,
    recentGap,
    projectedFinish: deliveries.length && recentGap && left > 0 ? addDays(deliveries.at(-1)!.date, left * recentGap) : undefined
  };
}

/** Every tracked contract with a whole-train base order, in dataset order. */
export function contractProgress(date: string): ContractProgress[] {
  return trackedContracts.map(({ id, c, base }) => progressOf(id, c, base, date));
}

/** Trainsets ordered across the tracked contracts, top-ups included. Doesn't depend on the date. */
export const orderedTrainsets = trackedContracts.reduce((n, { c, base }) => n + orderedOf(c, base.trains), 0);

/** Ordered trainsets not shipped by `date`. */
export function pendingOn(date: string): number {
  const counted = new Set(trackedContracts.map(({ id }) => id));
  const shipped = resolvedTrainsets.filter((t) => counted.has(t.contractId) && isShipped(t, date)).length;
  return Math.max(0, orderedTrainsets - shipped);
}

/** Trainsets ordered for a line/maker filter, from procurement allocations (independent of deliveries
 * and the date). `sharedPools` names pools that serve lines outside the filter too, e.g. "purple/green". */
export function orderForFilters(lines: ReadonlySet<string> | undefined, manufacturers: ReadonlySet<string>) {
  let ordered = 0;
  const sharedPools = new Set<string>();
  for (const contract of Object.values(dataset.contracts)) {
    if (contract.tracked === false) continue;
    const groups = [contract.base_allocations, ...(contract.variations ?? []).map((v) => v.allocations)];
    if (groups.some((group) => !group)) return { ordered: undefined, sharedPools: [] as string[] };
    for (const allocation of groups.flatMap((group) => group ?? [])) {
      if (!manufacturers.has(allocation.manufacturer) || (lines && !allocation.lines.some((line) => lines.has(line)))) continue;
      ordered += allocation.trainsets;
      if (lines && allocation.lines.some((line) => !lines.has(line))) sharedPools.add(allocation.lines.join('/'));
    }
  }
  return { ordered, sharedPools: [...sharedPools] };
}
