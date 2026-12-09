// Chapter 3: opening dates. Targets, outcomes and months late come from the delay story; this file picks
// the most telling sections and words them.
import { daysBetween, formatDate, MONTHS, monthsBetween, toMonths } from '../date';
import { lineDelayStory, outcomeNote, plainTargetLabel, type SectionStory } from '../delay-story';
import { lines } from '../lines';
import { networkPaths } from '../network-map';
import { lineColors, lineOrder } from '../presentation';
import { lineName, plural, type BoardRow, type NoticePoint, type StopState, type Tile } from './shared';

// Reviewed lengths of mapped stretches, read from line-record prose. Each applies only while the
// stored text still matches, like reviewed-targets.ts.
const segmentLengths: Record<string, { line: string; milestoneId: string; matches: string; km: number }> = {
  orr: { line: 'blue', milestoneId: 'union-cabinet-approval', matches: 'The Union Cabinet approved the combined project at INR 14,788.101 crore: approximately 19.75 km of Phase 2A and 38.44 km of Phase 2B.', km: 19.75 }
};
function segmentKm(segment: string): number | undefined {
  const r = segmentLengths[segment];
  return r && lines[r.line]?.milestones.find((m) => m.id === r.milestoneId)?.description === r.matches ? r.km : undefined;
}

/** Station-strip stops: short labels ("Sep 2025", "Dec", "15 Aug", "Mid-Oct"), the year only when it
 * changes, and dates in the last week before an opening folded into one stop on the opening day. */
function shortStops(s: SectionStory): { stops: { label: string; full: string; state: StopState }[]; merged: boolean } {
  type Stop = { label: string; date: string; full: string; ok: boolean; state: StopState };
  const stateOf = (t: SectionStory['targets'][number]): StopState => (t.kind === 'not-before' ? 'floor' : t.outcome === 'missed' ? 'missed' : 'kept');
  let list: Stop[] = s.targets.map((t) => ({ label: t.label, date: t.target, full: plainTargetLabel(t.label), ok: t.outcome !== 'missed', state: stateOf(t) }));
  let merged = false;
  const opening = s.opening?.date;
  if (opening) {
    let cut = list.length;
    // Within a week either side of the opening (daysBetween is never negative, so measure both ways).
    const daysApart = (date: string) => Math.max(daysBetween(date, opening), daysBetween(opening, date));
    while (cut > 0 && list[cut - 1].ok && daysApart(list[cut - 1].date) <= 7) cut--;
    if (list.length - cut > 1) {
      const day = `${Number(opening.slice(8, 10))} ${MONTHS[Number(opening.slice(5, 7)) - 1]} ${opening.slice(0, 4)}`;
      list = [...list.slice(0, cut), { label: day, date: opening, full: list.slice(cut).map((x) => x.full).join(', '), ok: true, state: 'kept' }];
      merged = true;
    }
  }
  let year = '';
  const stops = list.map(({ label, date, full, state }) => {
    const day = label.match(/(\d{1,2}) ([A-Z][a-z]{2})/);
    const month = MONTHS[Number(date.slice(5, 7)) - 1];
    const when = day ? `${day[1]} ${day[2]}` : /^Mid-/i.test(label) ? `Mid-${month}` : month;
    // "Not before" promises keep their wording, or a kept "after 15 Oct" reads like a met 15 Oct date.
    const base = /^(after|not before)\b/i.test(label) ? `After ${when}` : when;
    const short = date.slice(0, 4) !== year ? `${base} ${date.slice(0, 4)}` : base;
    year = date.slice(0, 4);
    return { label: short, full, state };
  });
  return { stops, merged };
}

export function deadlineTiles(today: string): Tile[] {
  const tiles: Tile[] = [];
  const stories = lineOrder.map((line) => ({ line, story: lineDelayStory(line, today) }));
  const sections: { line: string; s: SectionStory }[] = stories.flatMap(({ line, story }) => (story?.sections ?? []).map((s) => ({ line, s })));

  // A single-section line that has opened: every date it was given.
  const single = stories.find(({ story }) => story?.sections.length === 1 && story.sections[0].monthsLate !== undefined);
  if (single?.story) {
    const s = single.story.sections[0];
    const late = s.monthsLate!;
    tiles.push({
      id: `${single.line}-dates`, size: 'w3', dark: true, kicker: `${lineName(single.line)} Line`,
      big: { parts: [{ n: `${late}`, unit: 'months late' }] },
      text: `${s.missed} of ${s.targets.length} opening dates were missed. It opened **${late} months after** the first date it was given.`,
      share: `The ${lineName(single.line)} Line opened ${late} months after its first promised date. ${s.missed} of ${s.targets.length} dates were missed.`,
      link: { href: `/timeline/${single.line}`, label: `${lineName(single.line)} timeline` },
      viz: {
        type: 'ladder', color: lineColors[single.line],
        rows: [
          ...s.targets.map((t) => ({ label: t.label, note: outcomeNote(t), missed: t.outcome === 'missed', open: false })),
          { label: `Opened ${formatDate(s.opening!.date)}`, note: '', missed: false, open: true }
        ]
      }
    });
  }

  // The line that opened in the most parts: months late per part.
  const multi = stories
    .map(({ line, story }) => ({ line, parts: (story?.sections ?? []).filter((s) => s.monthsLate !== undefined) }))
    .sort((a, b) => b.parts.length - a.parts.length)[0];
  if (multi && multi.parts.length >= 3) {
    // In opening order: most people know the parts by when they opened, not by internal names.
    const rows = [...multi.parts].sort((a, b) => a.opening!.date.localeCompare(b.opening!.date)).map((s) => ({ label: s.label, value: Math.max(0, s.monthsLate!), opened: s.opening!.date }));
    const lateParts = rows.filter((r) => r.value > 0).length;
    const missed = multi.parts.reduce((n, s) => n + s.missed, 0), total = multi.parts.reduce((n, s) => n + s.targets.length, 0);
    tiles.push({
      id: `${multi.line}-parts`, size: 'w3', kicker: `${lineName(multi.line)} Line · ${multi.parts.length} openings`,
      big: { parts: [{ n: `${lateParts}`, unit: `of ${rows.length} late` }] },
      text: `${lateParts === rows.length ? `Every part of the ${lineName(multi.line)} Line opened late.` : `${lateParts} parts of the ${lineName(multi.line)} Line opened late.`} ${missed} of ${total} opening dates were missed.`,
      note: "Months from each part's first promised date to its opening, in the order they opened.",
      share: `${lateParts === rows.length ? `Every part of Namma Metro's ${lineName(multi.line)} Line opened late` : `${lateParts} of ${rows.length} parts of the ${lineName(multi.line)} Line opened late`}. ${missed} of ${total} opening dates were missed.`,
      link: { href: `/timeline/${multi.line}`, label: `${lineName(multi.line)} timeline` },
      viz: { type: 'hbars', rows: rows.map((r) => ({ label: r.label, sub: r.opened.slice(0, 4), value: r.value, color: lineColors[multi.line], right: `${r.value} mo` })), max: Math.max(1, ...rows.map((r) => r.value)) }
    });
  }

  // The section given the most dates.
  // "Not before" statements are floors, not deadlines, so they don't count as opening dates.
  const deadlines = (s: SectionStory) => s.targets.filter((t) => t.kind !== 'not-before').length;
  const busiest = [...sections].sort((a, b) => deadlines(b.s) - deadlines(a.s))[0];
  if (busiest && deadlines(busiest.s) >= 4) {
    const { line, s } = busiest;
    const count = deadlines(s);
    const { stops, merged } = shortStops(s);
    tiles.push({
      id: 'most-dates', size: 'w6', dark: true, kicker: `${lineName(line)} Line · ${s.label.toLowerCase()} section`,
      big: { parts: [{ n: `${count}`, unit: 'opening dates' }] },
      text: `for one stretch. **${s.missed} ${s.missed === 1 ? 'was' : 'were'} missed**${s.opening ? ` before it finally opened on ${formatDate(s.opening.date)}` : ''}.`,
      share: `The ${lineName(line)} Line's ${s.noun.replace(/-/g, ' ')} section was given ${count} different opening dates. ${s.missed} were missed.`,
      link: { href: `/timeline/${line}`, label: `${lineName(line)} timeline` },
      note: merged ? 'Dates a day or two before the opening are shown as one stop.' : undefined,
      viz: { type: 'stations', color: lineColors[line], stops }
    });
  }

  // The unopened section whose date has slipped furthest.
  const drift = sections
    .filter(({ s }) => !s.opening && s.earliest && s.current)
    .map(({ line, s }) => ({ line, s, years: monthsBetween(s.earliest!.target, s.current!.target) / 12 }))
    .sort((a, b) => b.years - a.years)[0];
  let slipTile: Tile | undefined;
  if (drift && drift.years >= 1) {
    const { line, s } = drift;
    const first = plainTargetLabel(s.earliest!.label);
    const source = s.earliest!.label.match(/\((.*)\)$/)?.[1];
    const hasMap = networkPaths.some((p) => p.segment === s.id);
    const km = segmentKm(s.id);
    slipTile = {
      id: 'furthest-slip', size: 'w3', kicker: `${lineName(line)} Line · ${s.label}`,
      // Not opened yet, so the current date carries an asterisk: it can still move.
      big: { parts: [{ n: first, struck: true }, { n: `${s.current!.label}*` }], arrow: true },
      text: `The deadline has moved ${plural(s.changes, 'time')} so far${source ? ` from the ${source}` : ''} for just this stretch alone.`,
      note: '*Subject to further delays.',
      share: `The ${lineName(line)} Line's ${s.label} stretch was first due in ${first}. The date now is ${s.current!.label}, after moving ${plural(s.changes, 'time')}.`,
      link: { href: `/timeline/${line}`, label: `${lineName(line)} timeline` },
      viz: hasMap ? { type: 'map', segment: s.id, label: km !== undefined ? `${km} km` : undefined } : { type: 'compare', items: [{ label: 'first date', value: first }, { label: 'now', value: s.current!.label }] }
    };
  }

  // Notice given vs. how late.
  const points: NoticePoint[] = sections.filter(({ s }) => s.opening).flatMap(({ line, s }) =>
    s.targets.flatMap((t) => (t.outcome === 'missed' && t.announced && t.monthsLate !== undefined
      ? [{ line, section: s.label, label: t.label, ahead: Math.round(toMonths(daysBetween(t.announced, t.target))), late: t.monthsLate }]
      : [])));
  const worse = points.filter((p) => p.late > p.ahead).length;
  if (points.length >= 5) {
    tiles.push({
      id: 'notice', size: 'w3', kicker: 'Notice given vs. how late',
      big: { parts: [{ n: `${worse}`, unit: `of ${points.length}` }] },
      text: 'missed dates were late by **more time than the notice** given. (Notice = how far ahead the date was announced.)',
      share: `${worse} of ${points.length} missed Namma Metro opening dates were late by more time than the notice given when they were announced.`,
      link: { href: '/timeline', label: 'Line timelines' },
      viz: { type: 'notice', points, worse }
    });
  }
  if (slipTile) tiles.push(slipTile);

  const board: BoardRow[] = sections.filter(({ s }) => !s.opening && s.targets.length).map(({ line, s }) => ({
    line, section: s.label, first: plainTargetLabel((s.earliest ?? s.targets[0]).label), now: s.current && plainTargetLabel(s.current.label), moved: s.changes
  }));
  if (board.length) {
    tiles.push({
      id: 'still-waiting', size: 'w6', dark: true, kicker: 'Still waiting to open',
      text: 'The first date promised for each unopened stretch, and the date now.',
      share: `${board.length} Namma Metro stretches are still waiting to open. Their dates have moved ${board.reduce((n, r) => n + r.moved, 0)} times between them.`,
      link: { href: '/timeline', label: 'Line timelines' },
      viz: { type: 'board', rows: board }
    });
  }
  return tiles;
}
