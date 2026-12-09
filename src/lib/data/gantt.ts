// Geometry and wording for the Lifecycle Gantt chart, kept out of the component so it can be tested.
// Positions are percentages of the plot width; pixel sizes come from the caller's measured layout.
import { addDays, clampIsoDate, daysBetween, formatDate, makeMonthTicks, minIsoDate, parseIsoDate, percentageBetween } from './date';
import { milestoneDateLabel, referenceCount } from './evidence';
import type { DateBounds, DatedTrainset, TimelineSegment } from './types';

/** Roughly how much room one month label needs. */
const TICK_SPACING_PX = 64;
/** Narrowest bar drawn, so a one-day interval is still visible and clickable. */
const MIN_BAR_PERCENT = 0.7;

const tickLabel = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' });

/** Month ticks that fit `plotWidth` pixels: always the first and last, evenly thinned between, and
 * none crowding the last one. */
export function axisTicks(bounds: DateBounds, plotWidth: number): { date: string; left: number; label: string }[] {
  const ticks = makeMonthTicks(bounds.start, bounds.end);
  const capacity = Math.max(2, Math.floor(plotWidth / TICK_SPACING_PX));
  const stride = Math.max(1, Math.ceil((ticks.length - 1) / (capacity - 1)));
  return ticks
    .filter((_, i) => i === 0 || i === ticks.length - 1 || (i % stride === 0 && ticks.length - 1 - i >= stride * 0.6))
    .map((date) => ({ date, left: percentageBetween(date, bounds.start, bounds.end), label: tickLabel.format(parseIsoDate(date)) }));
}

/** A bar's box as `right` and `width` percentages; anchored on its end so a minimum-width bar never
 * spills past its recorded (or chart-boundary) end. */
export function barBox(segment: TimelineSegment, bounds: DateBounds): { right: number; width: number } {
  const left = percentageBetween(segment.start, bounds.start, bounds.end);
  const right = percentageBetween(segment.end, bounds.start, bounds.end);
  return { right: 100 - right, width: Math.max(right - left, MIN_BAR_PERCENT) };
}

/** Pixels to shift a date label centred at `percent` so it stays 8px inside the canvas.
 * `layout.inset` is the padding on each side of the plot; the label column sits to its left. */
export function labelNudge(percent: number, labelWidth: number, layout: { width: number; labelColumn: number; inset: number }): number {
  const { width, labelColumn, inset } = layout;
  const center = inset + labelColumn + ((width - labelColumn - 2 * inset) * percent) / 100;
  return Math.min(Math.max(center, labelWidth / 2 + 8), width - labelWidth / 2 - 8) - center;
}

/** Date under a pointer at `ratio` (0–1) across the plot, whole days, never past `maxDate`.
 * The bounds are captured when a drag starts, so the scale doesn't shift under the pointer mid-drag. */
export function createChartDrag(domain: DateBounds, maxDate: string) {
  const bounds = { ...domain };
  const end = minIsoDate(bounds.end, maxDate);
  return {
    bounds,
    dateAtRatio(ratio: number) {
      return clampIsoDate(addDays(bounds.start, Math.round(daysBetween(bounds.start, bounds.end) * Math.min(1, Math.max(0, ratio)))), bounds.start, end);
    }
  };
}

/** Screen-reader description of a bar: what it is, the plotted span, and the recorded dates behind it. */
export function barDescription(trainset: DatedTrainset, segment: TimelineSegment): string {
  const sourceCount = segment.sourceMilestones.reduce((count, milestone) => count + milestone.sources.length, 0);
  const recorded = segment.sourceMilestones.map((m) => `${m.label}: ${milestoneDateLabel(m)}`).join('; ');
  const derived = segment.derived ? '. Interval extends to the chart boundary or an illustrative end, not a recorded event.' : '';
  return `${trainset.trainsetNumber} - ${segment.label}. Plotted interval: ${formatDate(segment.start)} to ${formatDate(segment.end)} (${referenceCount(sourceCount)}). Recorded dates: ${recorded}${derived}`;
}
