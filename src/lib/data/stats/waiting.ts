// Chapter 2: waiting to carry passengers.
import { formatDate, monthLabel, toMonths } from '../date';
import { lineDelayStory } from '../delay-story';
import { lineColors, lineOrder } from '../presentation';
import { lineName, median, plural, range, type Tile } from './shared';
import type { FleetTrain } from './trains';

export function waitingTiles(trains: FleetTrain[], today: string): Tile[] {
  const tiles: Tile[] = [];
  const ready = trains.filter((t) => t.servedOn && t.depotDays !== undefined && !t.beforeOpening).sort((a, b) => a.arrivedOn!.localeCompare(b.arrivedOn!));
  const early = trains.filter((t) => t.servedOn && t.depotDays !== undefined && t.beforeOpening).sort((a, b) => b.depotDays! - a.depotDays!);
  const earlyMonths = early.map((t) => Math.floor(toMonths(t.depotDays!)));
  const earlyRange = early.length ? range(Math.min(...earlyMonths), Math.max(...earlyMonths)) : undefined;

  if (ready.length >= 3) {
    const typical = median(ready.map((t) => t.depotDays!));
    tiles.push({
      id: 'line-ready', size: 'w2', kicker: 'Line already open',
      big: { parts: [{ n: `${typical}`, unit: 'days' }] },
      text: 'is the typical time from depot to passengers for a train joining **a line that is already running**.',
      share: `A new Namma Metro train joining a line that's already running carries passengers about ${typical} days after reaching the depot.`,
      link: { href: '/fleet', label: 'Fleet' },
      viz: { type: 'columns', bars: ready.map((t) => ({ days: t.depotDays!, label: `${t.number} (${lineName(t.line)}): ${t.depotDays} days` })), scale: { fast: 30, slow: 90 }, ends: [ready[0].number, ready.at(-1)!.number], legend: ['a month or less', '1–3 months', 'longer'] }
    });
  }

  if (early.length) {
    const top = early[0];
    const rows = early.slice(0, 6);
    tiles.push({
      id: 'before-opening', size: 'w4', dark: true, kicker: 'Delivered before the line opened',
      big: { parts: [{ n: `${Math.floor(toMonths(top.depotDays!))}`, unit: 'months at the depot' }] },
      text: `${lineName(top.line)} Line's ${top.number} waited the longest before its first passengers. ${plural(early.length, 'train')} arrived before their line opened and **waited ${earlyRange} months**.`,
      share: `${lineName(top.line)} Line train ${top.number} sat at the depot for ${Math.floor(toMonths(top.depotDays!))} months before carrying anyone, because its line wasn't open yet.`,
      link: { href: '/lifecycle', label: 'Lifecycle' },
      viz: {
        type: 'split',
        rows: rows.map((t) => ({ label: `${t.number} · ${lineName(t.line)}`, first: t.transitDays, second: t.depotDays!, right: `${t.depotDays} days` })),
        max: Math.max(...rows.map((t) => (t.transitDays ?? 0) + t.depotDays!)),
        legend: ['on the way from the factory', 'parked at the depot']
      }
    });
  }

  // Finished track waiting for passengers: each line's first reviewed span ending in passenger service.
  const spans = lineOrder.flatMap((line) => {
    const span = lineDelayStory(line, today)?.spans.find((s) => !s.label.startsWith('First mainline run'));
    return span ? [{ line, ...span }] : [];
  });
  if (spans.length) {
    tiles.push({
      id: 'track-ready', size: 'w3', kicker: 'Track ready, no passengers',
      text: 'How long finished lines waited between **civil works done** and **the first passengers**.',
      share: spans.map((x) => `The ${lineName(x.line)} Line's civil works were done in ${monthLabel(x.from)}; passengers got on in ${monthLabel(x.to)}, ${x.months} months later.`).join(' '),
      link: { href: '/timeline', label: 'Line timelines' },
      viz: { type: 'spans', rows: spans.map((x) => ({ line: x.line, label: `${lineName(x.line)} Line`, color: lineColors[x.line], from: monthLabel(x.from), to: monthLabel(x.to), months: x.months })) }
    });
  }

  const waiting = trains.filter((t) => t.waiting).sort((a, b) => a.arrived!.localeCompare(b.arrived!));
  if (waiting.length) {
    const longest = waiting[0];
    tiles.push({
      id: 'waiting-now', size: 'w3', kicker: 'Waiting right now',
      big: { parts: [{ n: `${waiting.length}`, unit: 'delivered trains' }] },
      text: `are at depots being tested, **not carrying anyone yet**. The longest wait: ${lineName(longest.line)} ${longest.number}, there since ${formatDate(longest.arrived)}.`,
      share: `${waiting.length} delivered Namma Metro trains are at depots being tested, not carrying anyone yet. One has been there since ${formatDate(longest.arrived)}.`,
      link: { href: '/fleet', label: 'Fleet' },
      viz: {
        type: 'icons', size: 24,
        items: waiting.map((t) => ({ color: lineColors[t.line], design: t.design, label: `${t.number} · ${lineName(t.line)}` })),
        legend: lineOrder.flatMap((l) => { const n = waiting.filter((t) => t.line === l).length; return n ? [{ color: lineColors[l], label: `${lineName(l)} (${n})` }] : []; })
      }
    });
  }
  return tiles;
}
