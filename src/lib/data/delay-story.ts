import { daysBetween, DAYS_PER_MONTH, monthsBetween } from './date';
import { lines } from './lines';
import type { LineMilestone } from './line-types';
import { reviewedLineStories, type ReviewedTarget, type TargetKind } from './reviewed-targets';

export type TargetOutcome = 'missed' | 'met' | 'held' | 'not-taken' | 'pending' | 'superseded';

export interface OpeningTarget {
  milestoneId: string;
  /** Section this target belongs to (e.g. elevated / underground); 'line' when the line has one. */
  section: string;
  sectionLabel: string;
  /** Date the target was reported; absent for a target only known as an earlier one. */
  announced?: string;
  /** Report date of a retrospective target (original announcement date unknown). */
  recalledOn?: string;
  target: string;
  label: string;
  previousLabel?: string;
  kind: TargetKind;
  outcome: TargetOutcome;
  /** Calendar months between the target month and the actual opening month, when missed. */
  monthsLate?: number;
  /** Days late, for misses shorter than a month. */
  daysLate?: number;
  /** Position within its section, and the section's total. */
  number: number;
  of: number;
}

export interface SectionStory {
  id: string;
  label: string;
  /** Mid-sentence wording for the section. */
  noun: string;
  opening?: { milestoneId: string; date: string };
  targets: OpeningTarget[];
  missed: number;
  changes: number;
  earliest?: OpeningTarget;
  /** Latest target for a section that has not opened yet. */
  current?: OpeningTarget;
  /** Months from the earliest target to the opening, once opened. */
  monthsLate?: number;
}

export interface DelayStory {
  targets: OpeningTarget[];
  sections: SectionStory[];
  /** First section's figures, kept for single-section lines (Yellow) and summaries. */
  opening?: { milestoneId: string; date: string };
  missed: number;
  earliest?: OpeningTarget;
  spans: { label: string; months: number; from: string; to: string }[];
}

const isoOf = (m: LineMilestone) => m.date ?? (m.period ? `${m.period}-01` : undefined);

export function durationLabel(days: number): string {
  const months = Math.round(days / DAYS_PER_MONTH);
  if (months < 1) return `${days} days`;
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return `${years} yr${rest ? ` ${rest} mo` : years === 1 ? '' : 's'}`;
}

function outcomeOf(kind: TargetKind, target: string, opening: string | undefined, today: string, laterTargetExists: boolean): TargetOutcome {
  if (!opening) {
    if (target < today) return 'missed';
    // Not due yet: either still the live target, or already replaced by a later report.
    return laterTargetExists ? 'superseded' : 'pending';
  }
  if (kind === 'not-before') return opening >= target ? 'held' : 'missed';
  if (opening <= target) return 'met';
  return kind === 'option' ? 'not-taken' : 'missed';
}

/** Count transitions in reviewed sequence order, not distinct dates or source reports. */
export function countTargetChanges(targets: Pick<ReviewedTarget, 'section' | 'measuredBy' | 'changeSeries' | 'kind' | 'target'>[]): number {
  const previous = new Map<string, string>();
  let changes = 0;
  for (const target of targets) {
    // Reviewed month and "by" dates share an upper limit; options/lower bounds are not comparable to it.
    const basis = target.kind === 'month' || target.kind === 'by' ? 'upper-bound' : target.kind;
    const series = JSON.stringify([target.section ?? 'line', target.changeSeries ?? target.measuredBy ?? 'passenger-opening', basis]);
    const prior = previous.get(series);
    if (prior !== undefined && prior !== target.target) changes++;
    previous.set(series, target.target);
  }
  return changes;
}

/** Promise-versus-delivery story for a line, or null when no reviewed mapping applies. */
export function buildDelayStory(lineId: string, milestones: LineMilestone[], today: string): DelayStory | null {
  const story = reviewedLineStories[lineId];
  if (!story) return null;
  const byId = new Map(milestones.map((m) => [m.id, m]));
  const openingOf = (id?: string | null) => {
    const m = id ? byId.get(id) : undefined;
    return m?.date && m.date <= today ? { milestoneId: m.id, date: m.date } : undefined;
  };
  const sectionDefs = story.sections ?? [{ id: 'line', label: '', openingMilestoneId: story.openingMilestoneId }];

  // Mapping only applies while the stored prose still matches what was reviewed.
  const applicable = story.targets.filter((r) => byId.get(r.milestoneId)?.[r.field] === r.matches);

  const sections: SectionStory[] = sectionDefs.map((def) => {
    const opening = openingOf(def.openingMilestoneId);
    const reviewed = applicable.filter((r) => (r.section ?? 'line') === def.id);
    const targets: OpeningTarget[] = [];
    reviewed.forEach((r, i) => {
      const milestone = byId.get(r.milestoneId)!;
      const previous = r.field === 'revised_target' ? targets.at(-1) : undefined;
      const reportDate = milestone.date ?? (milestone.period ? `${milestone.period}-01` : undefined);
      const measured = r.measuredBy ? byId.get(r.measuredBy)?.date : opening?.date;
      const fulfilled = measured && measured <= today ? measured : undefined;
      const outcome = outcomeOf(r.kind, r.target, fulfilled, today, i < reviewed.length - 1);
      targets.push({
        milestoneId: milestone.id,
        section: def.id,
        sectionLabel: def.label,
        announced: r.field === 'revised_target' && !r.retrospective ? reportDate : undefined,
        recalledOn: r.field === 'revised_target' && r.retrospective ? reportDate : undefined,
        target: r.target,
        label: r.label,
        previousLabel: previous?.label,
        kind: r.kind,
        outcome,
        monthsLate: outcome === 'missed' && fulfilled ? monthsBetween(r.target, fulfilled) : undefined,
        daysLate: outcome === 'missed' && fulfilled ? daysBetween(r.target, fulfilled) : undefined,
        number: targets.length + 1,
        of: reviewed.length
      });
    });
    // An option (a partial-opening proposal) is not a promise for the whole section.
    const earliest = targets.find((t) => t.kind !== 'option') ?? targets[0];
    return {
      id: def.id,
      label: def.label,
      noun: def.noun ?? def.label,
      opening,
      targets,
      missed: targets.filter((t) => t.outcome === 'missed').length,
      changes: countTargetChanges(reviewed),
      earliest,
      current: opening || targets.at(-1)?.outcome === 'missed' ? undefined : targets.at(-1),
      monthsLate: opening && earliest ? monthsBetween(earliest.target, opening.date) : undefined
    };
  });

  const spans = story.spans.flatMap((span) => {
    const from = byId.get(span.fromMilestoneId);
    const to = byId.get(span.toMilestoneId);
    const a = from && isoOf(from);
    const b = to && isoOf(to);
    return a && b && b <= today ? [{ label: span.label, months: monthsBetween(a, b), from: a, to: b }] : [];
  });

  const first = sections[0];
  return { targets: sections.flatMap((x) => x.targets), sections, opening: first?.opening, missed: first?.missed ?? 0, earliest: first?.earliest, spans };
}

const storyCache = new Map<string, DelayStory | null>();
/** A line's story from lines.json, built once per line and date. Null when no reviewed mapping applies. */
export function lineDelayStory(lineId: string, today: string): DelayStory | null {
  const key = `${lineId}|${today}`;
  if (!storyCache.has(key)) storyCache.set(key, buildDelayStory(lineId, lines[lineId]?.milestones ?? [], today));
  return storyCache.get(key)!;
}

/** A target label without its trailing source note: "Dec 2022 (DPR)" → "Dec 2022". */
export const plainTargetLabel = (label: string) => label.replace(/ \(.*\)$/, '');

/** Outcome in a sentence, for the timeline: "Missed by 3 months", "Option not taken". */
export function outcomeText(t: OpeningTarget): string {
  if (t.outcome === 'missed') {
    if (t.monthsLate === 0 && t.daysLate !== undefined) return `Missed by ${t.daysLate} day${t.daysLate === 1 ? '' : 's'}`;
    return t.monthsLate !== undefined ? `Missed by ${t.monthsLate} month${t.monthsLate === 1 ? '' : 's'}` : 'Passed, not open yet';
  }
  return { met: 'Met', held: 'Held', 'not-taken': 'Option not taken', superseded: 'Pushed back', pending: 'Current target' }[t.outcome];
}

/** Outcome as a short note beside a date in a list: "+3 mo", "+5 d", "met", "not taken". */
export function outcomeNote(t: OpeningTarget): string {
  if (t.outcome === 'missed') {
    if (t.monthsLate === undefined) return 'missed';
    return t.monthsLate === 0 && t.daysLate !== undefined ? `+${t.daysLate} d` : `+${t.monthsLate} mo`;
  }
  return t.outcome === 'not-taken' ? 'not taken' : t.outcome;
}
