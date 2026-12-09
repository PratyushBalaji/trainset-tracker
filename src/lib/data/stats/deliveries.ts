// Chapter 1: getting the trains here. Contract figures come from contract-progress; this file words them.
import { contractProgress } from '../contract-progress';
import { daysBetween, monthLabel, monthsBetween } from '../date';
import { contractCode, joinList, lineColors, rollingStockDesign } from '../presentation';
import { dataset, resolvedTrainsets } from '../resolve';
import { lineKey, makerName, makerPlaces, mean, median, plural, range, SPEED, TITAGARH, type Tile } from './shared';
import type { FleetTrain } from './trains';

const byArrival = (list: FleetTrain[]) => [...list].sort((a, b) => a.arrivedOn!.localeCompare(b.arrivedOn!));
const gapsOf = (list: FleetTrain[]) => list.slice(1).map((t, i) => ({ train: t, days: daysBetween(list[i].arrivedOn!, t.arrivedOn!) }));
/** Typical recent gap: median of the last eight non-zero gaps. */
const recentGap = (gaps: { days: number }[]) => { const g = gaps.slice(-8).map((x) => x.days).filter((d) => d > 0); return g.length ? median(g) : undefined; };

export function deliveryTiles(trains: FleetTrain[], today: string): Tile[] {
  const tiles: Tile[] = [];
  const progress = contractProgress(today);

  // Each contract against its own delivery terms.
  for (const p of progress) {
    if (!p.schedule || !p.deliveries.length) continue;
    const { code, builder, contract: c } = p;
    const ticks = p.deliveries.map(({ train, date }) => ({ date, color: lineColors[train.displayLine] ?? '#8a928a' }));
    const legend = lineKey(p.deliveries.map(({ train }) => train.displayLine));
    const kicker = `${code} contract · ${builder}`;
    const first = p.deliveries[0].date;
    const window = p.schedule.window;
    if (!window && c.awarded_on) {
      const due = p.schedule.due;
      tiles.push({
        id: `due-${code.toLowerCase()}`, size: 'w3', dark: true, kicker, icon: p.design,
        big: { parts: [{ n: monthLabel(due), struck: true }] },
        text: `The contract gave 173 weeks, so every train was due by **${monthLabel(due)}**. The first one arrived in **${monthLabel(first)}**.`,
        note: 'Dashed box: the time the contract allowed. Each tick: one train delivered.',
        share: `Namma Metro's ${code} trains (built by ${builder}) were all due by ${monthLabel(due)}. The first one arrived in ${monthLabel(first)}.`,
        link: { href: `/lifecycle?maker=${builder.toLowerCase()}`, label: `See ${builder}'s deliveries` },
        viz: { type: 'window', start: `${c.awarded_on.slice(0, 4)}-01-01`, end: `${Number(today.slice(0, 4)) + 1}-06-30`, band: { from: c.awarded_on, to: due }, ticks, legend, flags: [{ date: due, label: `All due ${monthLabel(due)}`, due: true }, { date: first, label: `First train ${monthLabel(first)}`, due: false }] }
      });
    } else if (window) {
      const { from, to } = window;
      const left = monthsBetween(today, to);
      const delivered = p.deliveries.length;
      tiles.push({
        id: `due-${code.toLowerCase()}`, size: 'w3', dark: true, kicker, icon: p.design,
        big: { parts: [{ n: `${delivered}`, unit: `of ${p.baseOrder} delivered` }] },
        text: `${makerName(c.awardee)} was to deliver between **${monthLabel(from)} and ${monthLabel(to)}**. Its first train came in **${monthLabel(first)}**, and ${p.baseOrder - delivered} are still to come${left > 0 ? ` with ${plural(left, 'month')} of that window left` : ' after that window closed'}.`,
        note: 'Dashed box: the original delivery schedule. Each tick: one train delivered.',
        share: `${makerName(c.awardee)} was to deliver Namma Metro's ${p.baseOrder} ${code} trains between ${monthLabel(from)} and ${monthLabel(to)}. ${delivered} have arrived so far; the first came in ${monthLabel(first)}.`,
        link: { href: `/fleet?maker=${builder.toLowerCase()}`, label: `View ${builder}'s fleet` },
        viz: { type: 'window', start: `${from.slice(0, 4)}-01-01`, end: `${to.slice(0, 4)}-12-31`, band: { from, to }, ticks, legend, flags: [{ date: from, label: `First due ${monthLabel(from)}`, due: true }, { date: first, label: `First train ${monthLabel(first)}`, due: false }, { date: to, label: `All due ${monthLabel(to)}`, due: true }] }
      });
    }
  }

  // Days between deliveries, per maker, from reported dates. Both charts share one y scale.
  const tit = byArrival(trains.filter((t) => t.maker === TITAGARH && t.arrivedOn));
  const beml = byArrival(trains.filter((t) => t.maker === 'BEML' && t.arrivedOn));
  const titGaps = gapsOf(tit);
  const bemlGaps = gapsOf(beml);
  const gapMax = Math.max(1, ...titGaps.map((g) => g.days), ...bemlGaps.map((g) => g.days));
  const gapBars = (gaps: typeof titGaps) => gaps.map((g) => ({ days: g.days, label: `${g.train.number}: ${g.days} days after the one before` }));

  const early = titGaps.length >= 8 ? Math.round(mean(titGaps.slice(0, 4).map((g) => g.days))) : undefined;
  const recent = recentGap(titGaps);
  if (early !== undefined && recent !== undefined) {
    tiles.push({
      id: 'titagarh-gaps', size: 'w4', kicker: 'Titagarh · days between deliveries',
      big: { parts: [{ n: `${early}` }, { n: `${recent}`, unit: 'days' }], arrow: true },
      text: `Titagarh's first trains arrived about **${early} days apart**. Now a new one turns up about **every ${recent} days**.`,
      share: `Titagarh now delivers a Namma Metro train about every ${recent} days. Its first ones came ${early} days apart.`,
      link: { href: '/lifecycle?maker=titagarh', label: "See Titagarh's deliveries" },
      viz: { type: 'gaps', bars: gapBars(titGaps), scale: SPEED, ends: [titGaps[0].train.number, titGaps.at(-1)!.train.number], max: gapMax }
    });
  }

  const bemlTypical = bemlGaps.length >= 4 ? median(bemlGaps.map((g) => g.days).filter((d) => d > 0)) : undefined;
  if (bemlTypical !== undefined) {
    tiles.push({
      id: 'beml-gaps', size: 'w2', kicker: 'BEML · days between deliveries',
      big: { parts: [{ n: `${bemlTypical}`, unit: 'days' }] },
      text: `BEML builds in ${makerPlaces.BEML} and has sent a train about **every ${bemlTypical} days** since its first.`,
      share: `BEML sends Namma Metro a new train about every ${bemlTypical} days.`,
      link: { href: '/lifecycle?maker=beml', label: "See BEML's deliveries" },
      viz: { type: 'gaps', bars: gapBars(bemlGaps), scale: SPEED, ends: [bemlGaps[0].train.number, bemlGaps.at(-1)!.train.number], max: gapMax }
    });
  }

  // Titagarh factory to depot
  const dispatchOf = (t: FleetTrain) => resolvedTrainsets.find((r) => r.id === t.id)!.milestones.find((m) => m.key === 'factory_dispatch')!.date;
  const transit = trains.filter((t) => t.maker === TITAGARH && t.trip).sort((a, b) => dispatchOf(a).localeCompare(dispatchOf(b)));
  if (transit.length >= 4) {
    const firstT = transit[0].trip!.days, lastT = transit.at(-1)!.trip!.days;
    const recentT = transit.slice(-4).map((t) => t.trip!.days);
    // Only claim "N times faster" when it really is at least double; 1.75× is not "about 2 times".
    const times = lastT > 0 && firstT / lastT >= 2 ? Math.round(firstT / lastT) : 0;
    tiles.push({
      id: 'titagarh-transit', size: 'w2', kicker: 'Titagarh · factory to depot',
      route: { from: 'kolkata', to: 'bengaluru', label: 'Route from the Kolkata area to Bengaluru' },
      big: { parts: [{ n: `${firstT}` }, { n: `${lastT}`, unit: 'days' }], arrow: true },
      text: `The road trip from ${makerPlaces[TITAGARH]} to the Bengaluru depot now takes **${range(Math.min(...recentT), Math.max(...recentT))} days**${times >= 2 ? `, about ${times} times faster than the first` : ''}.`,
      note: 'Hollow dots indicate approximate dates. Some trains with ambiguous data are excluded.',
      share: `Titagarh's trains now reach the Bengaluru depot ${range(Math.min(...recentT), Math.max(...recentT))} days after leaving the factory. The first took ${firstT}.`,
      link: { href: '/lifecycle?maker=titagarh', label: "See Titagarh's deliveries" },
      viz: { type: 'line', points: transit.map((t) => ({ days: t.trip!.days, approx: t.trip!.approx, label: `${t.number}: ${t.trip!.days} days${t.trip!.approx ? ' (approximate date)' : ''}` })), scale: { fast: 12, slow: 20 }, ends: [transit[0].number, transit.at(-1)!.number] }
    });
  }

  // When will each order be done, at the recent pace?
  const estimates = progress.flatMap((p) => (p.projectedFinish && p.schedule
    ? [{ code: p.code, builder: p.builder, design: p.design, delivered: p.deliveries.length, ordered: p.baseOrder, first: p.deliveries[0].date, last: p.deliveries.at(-1)!.date, done: p.projectedFinish, due: p.schedule.due }]
    : []));
  if (estimates.length) {
    tiles.push({
      id: 'finish', size: 'w2', kicker: 'When will the orders be done?',
      text: 'If each maker keeps its recent pace. The red line is when the contract said it should be done.',
      note: 'By linear extrapolation (trains left × the recent gap between deliveries).',
      share: `At the recent pace, ${estimates.map((e) => `the last ${e.code} train (${e.builder}) arrives around ${monthLabel(e.done)}, due ${monthLabel(e.due)}`).join('; ')}.`,
      link: { href: '/fleet', label: 'Fleet' },
      viz: {
        type: 'orders', today,
        // Half a year of padding so a label at the earliest date isn't cut off.
        start: `${Number([...estimates.flatMap((e) => [e.first, e.due])].sort()[0].slice(0, 4)) - 1}-07-01`,
        end: `${Number(estimates.map((e) => e.done).sort().at(-1)!.slice(0, 4)) + 1}-01-01`,
        rows: estimates
      }
    });
  }

  // Who builds a split order
  for (const [id, c] of Object.entries(dataset.contracts)) {
    const byMaker = new Map<string, number>();
    for (const a of c.base_allocations ?? []) byMaker.set(a.manufacturer, (byMaker.get(a.manufacturer) ?? 0) + a.trainsets);
    const own = byMaker.get(c.awardee);
    if (byMaker.size < 2 || !own) continue;
    const total = [...byMaker.values()].reduce((a, b) => a + b, 0);
    const others = [...byMaker.keys()].filter((m) => m !== c.awardee);
    const otherNames = joinList(others.map(makerName));
    const otherPlaces = joinList(others.map((m) => makerPlaces[m]).filter(Boolean));
    const code = contractCode(id);
    const design = rollingStockDesign[c.rolling_stock[0]];
    tiles.push({
      id: 'who-builds', size: 'w2', kicker: `${code} · who builds it`,
      big: { parts: [{ n: `${own}`, unit: `of ${total}` }] },
      text: `The order went to **${makerName(c.awardee)}${makerPlaces[c.awardee] ? ` in ${makerPlaces[c.awardee]}` : ''}**, but only **${plural(own, 'train')}** ${own === 1 ? 'was' : 'were'} built there. **${otherNames}${otherPlaces ? ` in ${otherPlaces}` : ''}** builds the other ${total - own}.`,
      share: `Only ${own} of Namma Metro's ${total} ${code} trains were built by ${makerName(c.awardee)}, which won the order. ${otherNames} builds the other ${total - own}.`,
      link: { href: '/fleet', label: 'Fleet' },
      viz: {
        type: 'icons', size: 20, fill: true,
        items: Array.from({ length: total }, (_, i) => ({ color: i < own ? 'var(--ink)' : '#c9d0c5', design, label: i < own ? makerName(c.awardee) : otherNames })),
        legend: [{ color: 'var(--ink)', label: `${makerName(c.awardee)} (${own})` }, { color: '#c9d0c5', label: `${otherNames} (${total - own})` }]
      }
    });
    break;
  }
  return tiles;
}
