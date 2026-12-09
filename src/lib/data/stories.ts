// Home page story slides. Every figure is computed from trainsets.json / lines.json at build time,
// through the contract-progress and delay-story modules; this file only picks and words them.
import { daysBetween, formatDate, monthLabel, monthsBetween, toMonths } from './date';
import { contractProgress, isDelivered } from './contract-progress';
import { lineDelayStory, outcomeNote } from './delay-story';
import { lines } from './lines';
import { lineColors, lineShortLabels } from './presentation';
import { resolvedTrainsets } from './resolve';
import type { ResolvedTrainset } from './types';

export type StoryTone = 'missed' | 'met' | 'muted' | 'current' | 'highlight';

export type StoryVisual =
  | { type: 'ladder'; rows: { label: string; note: string; tone: StoryTone; struck?: boolean }[] }
  | { type: 'window'; start: string; end: string; band: { from: string; to: string; label: string }; marks: { date: string; color: string }[]; flags: { date: string; label: string; tone: StoryTone }[]; today: string; caption: string }
  | { type: 'bars'; unit: string; max: number; rows: { label: string; value: number; color: string; open?: boolean; note?: string }[]; caption: string };

export interface Story {
  id: string;
  kicker: string;
  color: string;
  headline: string;
  body: string;
  link: { href: string; label: string };
  visual: StoryVisual;
}

const mo = (n: number) => `${n} month${n === 1 ? '' : 's'}`;
const dateOf = (t: ResolvedTrainset, key: string) => t.milestones.find((m) => m.key === key)?.date;
const delivered = (t: ResolvedTrainset, today: string) => (isDelivered(t, today) ? dateOf(t, 'depot_arrival') : undefined);

// Lines whose carousel list ends with the inauguration and opening instead of each met date.
const compactEnding = new Set(['pink']);

// Sentence wording for the first reviewed span of a line.
const spanPhrases: Record<string, string> = {
  'Civil work done → passengers': 'civil works completion and the first revenue service'
};

function deadlineStory(lineId: string, today: string): Story | null {
  const story = lineDelayStory(lineId, today);
  const first = story?.sections[0];
  if (!story || !first?.opening || first.monthsLate === undefined) return null;
  const late = first.monthsLate;
  const multi = story.sections.length > 1;
  const later = story.sections.slice(1).find((s) => !s.opening && s.current);
  const name = lineShortLabels[lineId] ?? lineId;
  const civil = story.spans[0];
  // Lines in compactEnding drop the last-minute dates that were met (inauguration and opening
  // announcements) and show the inauguration itself before the opening.
  const compact = compactEnding.has(lineId);
  const inauguration = compact ? lines[lineId]?.milestones.find((m) => m.id === 'inauguration' && m.date && m.date <= today) : undefined;
  const rows = first.targets
    .filter((t) => !(compact && t.outcome === 'met'))
    .map((t) => ({
      label: t.label,
      note: outcomeNote(t),
      tone: (t.outcome === 'missed' ? 'missed' : t.outcome === 'not-taken' ? 'muted' : 'met') as StoryTone,
      struck: t.outcome === 'missed'
    }));
  if (inauguration?.date) rows.push({ label: `${formatDate(inauguration.date)} (inauguration)`, note: '', tone: 'met', struck: false });
  rows.push({ label: compact ? `Opened to passengers ${formatDate(first.opening.date)}` : `Opened ${formatDate(first.opening.date)}`, note: '', tone: 'highlight', struck: false });
  if (later?.current) rows.push({ label: `${later.label}: ${later.current.label}`, note: `moved ${later.changes}×`, tone: 'current', struck: false });
  return {
    id: `${lineId}-deadlines`,
    kicker: multi ? `${name} Line · ${first.label.toLowerCase()} section` : `${name} Line`,
    color: lineColors[lineId],
    headline: multi
      ? `The ${first.label.toLowerCase()} section opened ${late} months after its first target.`
      : `Opened ${late} months after the first target deadline.`,
    body: [
      `${first.missed} of ${first.targets.length} reported ${multi ? first.label.toLowerCase() + ' ' : ''}opening targets missed.`,
      later?.current ? `The ${later.label.toLowerCase()} target has moved ${later.changes} times; it now stands at ${later.current.label}.` : civil ? `${civil.months} months between ${spanPhrases[civil.label] ?? civil.label} .`.replace(' .', '.') : ''
    ].filter(Boolean).join(' '),
    link: { href: `/timeline/${lineId}`, label: 'Walk through the timeline' },
    visual: { type: 'ladder', rows }
  };
}

// Lines that opened in many parts: one bar per part, months from its first recorded target to its opening.
const partLabels: Record<string, Record<string, string>> = {
  purple: { reach1: 'Reach 1 (east)', reach2: 'Reach 2 (west)', underground: 'Underground', kengeri: 'Kengeri', eastern: 'Whitefield', challaghatta: 'Challaghatta' }
};

function partsStory(lineId: string, today: string): Story | null {
  const story = lineDelayStory(lineId, today);
  const parts = (story?.sections ?? []).flatMap((s) => (s.opening && s.monthsLate !== undefined ? [{ s, late: s.monthsLate }] : []));
  if (!story || parts.length < 2) return null;
  const name = lineShortLabels[lineId] ?? lineId;
  const missed = parts.reduce((n, p) => n + p.s.missed, 0);
  const total = parts.reduce((n, p) => n + p.s.targets.length, 0);
  const worst = [...parts].sort((a, b) => b.late - a.late)[0];
  const busiest = [...parts].sort((a, b) => b.s.targets.length - a.s.targets.length)[0];
  const label = (id: string, fallback: string) => partLabels[lineId]?.[id] ?? fallback;
  return {
    id: `${lineId}-parts`,
    kicker: `${name} Line · ${parts.length} openings`,
    color: lineColors[lineId],
    headline: parts.every((p) => p.late > 0)
      ? `Every part of the ${name} Line opened late.`
      : `${parts.filter((p) => p.late > 0).length} of ${parts.length} parts of the ${name} Line opened late.`,
    body: `${missed} of ${total} reported opening targets were missed across its ${parts.length} openings. ${label(worst.s.id, worst.s.label)} came ${mo(worst.late)} after its first target; ${label(busiest.s.id, busiest.s.label)} went through ${busiest.s.targets.length} dates.`,
    link: { href: `/timeline/${lineId}`, label: 'Walk through the timeline' },
    visual: {
      type: 'bars', unit: 'mo', max: Math.max(...parts.map((p) => p.late)),
      rows: [...parts].sort((a, b) => b.late - a.late).map((p) => ({ label: label(p.s.id, p.s.label), value: p.late, color: lineColors[lineId] })),
      caption: "Months from each part's first recorded target to its passenger opening."
    }
  };
}

function contractStory(id: string, today: string): Story | null {
  const p = contractProgress(today).find((x) => x.id === id);
  if (!p?.schedule || !p.deliveries.length) return null;
  const c = p.contract;
  const firstArrival = p.deliveries[0].date;
  const marks = p.deliveries.map(({ train, date }) => ({ date, color: lineColors[train.displayLine] ?? '#8a928a' }));
  const kicker = `${p.code} · ${p.makers.join(' / ')}`;

  if (!p.schedule.window && c.awarded_on) {
    const due = p.schedule.due;
    return {
      id: `${id}-delivery`,
      kicker,
      color: lineColors.yellow,
      headline: `The ${p.code} trains were due by ${monthLabel(due)}. The first arrived in ${monthLabel(firstArrival)}.`,
      body: `The contract allowed 173 weeks from its ${formatDate(c.awarded_on)} award. ${p.deliveries.length} of ${p.baseOrder} trains have been delivered so far, ${mo(monthsBetween(due, today))} after that deadline.`,
      link: { href: '/lifecycle', label: 'See every delivery' },
      visual: {
        type: 'window', start: c.awarded_on, end: today,
        band: { from: c.awarded_on, to: due, label: 'Contract delivery period' },
        marks,
        flags: [{ date: due, label: `Due ${monthLabel(due)}`, tone: 'missed' }, { date: firstArrival, label: `First train ${monthLabel(firstArrival)}`, tone: 'current' }],
        today,
        caption: 'Each tick is a delivered train, coloured by line.'
      }
    };
  }

  const window = p.schedule.window;
  if (window) {
    // Top-up trains are numbered after the base order, so they don't count towards it.
    const baseDelivered = p.deliveries.filter(({ train }) => train.sortNumber <= p.baseOrder).length;
    const left = monthsBetween(today, window.to);
    return {
      id: `${id}-delivery`,
      kicker,
      color: lineColors.pink,
      headline: `${p.builder}'s first train was due in ${monthLabel(window.from)}. It arrived in ${monthLabel(firstArrival)}.`,
      body: `${baseDelivered} of ${p.baseOrder} base-order trains delivered, with ${left > 0 ? `${mo(left)} of the original ${monthLabel(window.from)}–${monthLabel(window.to)} schedule left` : 'the original schedule over'}.`,
      link: { href: '/fleet', label: 'See the fleet' },
      visual: {
        type: 'window', start: '2025-01-01', end: '2027-08-31',
        band: { from: window.from, to: window.to, label: 'Original delivery schedule' },
        marks,
        flags: [{ date: firstArrival, label: `First train ${monthLabel(firstArrival)}`, tone: 'current' }],
        today,
        caption: 'Each tick is a delivered train, coloured by line.'
      }
    };
  }
  return null;
}

function waitedStory(today: string): Story | null {
  const rows = resolvedTrainsets.flatMap((t) => {
    const d = delivered(t, today);
    const s = dateOf(t, 'revenue_induction');
    return d && s && s <= today ? [{ t, days: daysBetween(d, s) }] : [];
  }).sort((a, b) => b.days - a.days);
  if (!rows.length) return null;
  const top = rows[0];
  const months = Math.round(toMonths(top.days));
  const median = rows[Math.floor(rows.length / 2)].days;
  return {
    id: 'delivery-to-passengers',
    kicker: 'Delivered, then waiting',
    color: lineColors[top.t.displayLine],
    headline: `${lineShortLabels[top.t.displayLine]} Line's ${top.t.trainsetNumber} waited ${months} months between delivery and its first passengers.`,
    body: `Across ${rows.length} trains now in service, the typical wait from depot arrival to passenger service was ${Math.round(toMonths(median))} months. Prototypes and trains waiting for a line to open wait longest.`,
    link: { href: '/lifecycle', label: 'Compare on the lifecycle chart' },
    visual: {
      type: 'bars', unit: 'mo', max: Math.ceil(toMonths(top.days)),
      rows: rows.slice(0, 6).map(({ t, days }) => ({ label: `${t.trainsetNumber} · ${lineShortLabels[t.displayLine]}`, value: Math.round(toMonths(days) * 10) / 10, color: lineColors[t.displayLine] })),
      caption: 'Months from depot arrival to first revenue service, longest six.'
    }
  };
}

function waitingNowStory(today: string): Story | null {
  const rows = resolvedTrainsets.flatMap((t) => {
    const d = delivered(t, today);
    const s = dateOf(t, 'revenue_induction');
    return d && !(s && s <= today) ? [{ t, days: daysBetween(d, today), since: d }] : [];
  }).sort((a, b) => b.days - a.days);
  if (!rows.length) return null;
  const byLine = Object.entries(rows.reduce((acc, r) => { acc[r.t.displayLine] = (acc[r.t.displayLine] ?? 0) + 1; return acc; }, {} as Record<string, number>));
  const top = rows[0];
  return {
    id: 'waiting-now',
    kicker: 'Waiting right now',
    color: lineColors[top.t.displayLine],
    headline: `${rows.length} delivered trains are not carrying passengers yet.`,
    body: `${byLine.map(([l, n]) => `${n} on ${lineShortLabels[l] ?? l}`).join(', ')}. Longest wait: ${lineShortLabels[top.t.displayLine]} ${top.t.trainsetNumber}, at the depot since ${formatDate(top.since)}.`,
    link: { href: '/fleet', label: 'See trains in testing' },
    visual: {
      type: 'bars', unit: 'mo', max: Math.max(1, Math.ceil(toMonths(top.days))),
      rows: rows.slice(0, 6).map(({ t, days }) => ({ label: `${t.trainsetNumber} · ${lineShortLabels[t.displayLine]}`, value: Math.round(toMonths(days) * 10) / 10, color: lineColors[t.displayLine], open: true })),
      caption: 'Months since depot arrival, still counting.'
    }
  };
}

export function buildStories(today: string): Story[] {
  return [
    deadlineStory('yellow', today),
    contractStory('bmrcl-4rs-dm', today),
    deadlineStory('pink', today),
    partsStory('purple', today),
    waitedStory(today),
    waitingNowStory(today)
  ].filter((s): s is Story => s !== null);
}
