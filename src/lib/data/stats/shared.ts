// Tile shapes the Stats page renders, and the small wording helpers every chapter uses.
import { lineColors, lineOrder, lineShortLabels, manufacturerShortLabels, type TrainDesign } from '../presentation';
import type { FleetTrain } from './trains';

export interface IconItem { color: string; design?: TrainDesign; label: string }
export interface BoardRow { line: string; section: string; first: string; now?: string; moved: number }
export interface NoticePoint { line: string; section: string; label: string; ahead: number; late: number }

/** Speed thresholds in days: at or under `fast` is quick, over `slow` is slow. */
export interface SpeedScale { fast: number; slow: number }

/** missed: opened after it. kept: opened by it. floor: a "not before" statement, not a deadline. */
export type StopState = 'missed' | 'kept' | 'floor';

export type TileViz =
  | { type: 'window'; start: string; end: string; band: { from: string; to: string }; ticks: { date: string; color: string }[]; flags: { date: string; label: string; due: boolean }[]; legend: { color: string; label: string }[] }
  | { type: 'gaps'; bars: { days: number; label: string }[]; scale: SpeedScale; ends: [string, string]; max: number }
  | { type: 'line'; points: { days: number; label: string; approx?: boolean }[]; scale: SpeedScale; ends: [string, string] }
  | { type: 'columns'; bars: { days: number; label: string }[]; scale: SpeedScale; ends: [string, string]; legend: [string, string, string] }
  | { type: 'compare'; items: { label: string; value: string; sub?: string; design?: TrainDesign }[] }
  | { type: 'spans'; rows: { line: string; label: string; color: string; from: string; to: string; months: number }[] }
  | { type: 'icons'; items: IconItem[]; legend: { color: string; label: string }[]; size: number; fill?: boolean }
  | { type: 'map'; segment: string; label?: string }
  | { type: 'orders'; start: string; end: string; today: string; rows: { code: string; builder: string; design?: TrainDesign; delivered: number; ordered: number; first: string; last: string; done: string; due: string }[] }
  | { type: 'split'; rows: { label: string; first?: number; second: number; right: string }[]; max: number; legend: [string, string] }
  | { type: 'hbars'; rows: { label: string; sub?: string; value: number; color: string; right: string }[]; max: number }
  | { type: 'ladder'; color: string; rows: { label: string; note: string; missed: boolean; open: boolean }[] }
  | { type: 'stations'; color: string; stops: { label: string; full: string; state: StopState }[] }
  | { type: 'notice'; points: NoticePoint[]; worse: number }
  | { type: 'board'; rows: BoardRow[] };

export interface Tile {
  id: string;
  size: 'w2' | 'w3' | 'w4' | 'w6';
  dark?: boolean;
  kicker: string;
  /** Train drawn in the tile's top corner. */
  icon?: TrainDesign;
  /** Small India map in the top corner with a route traced between two places (keys of indiaOutline.places). */
  route?: { from: string; to: string; label: string };
  big?: { parts: { n: string; unit?: string; struck?: boolean }[]; arrow?: boolean };
  /** Plain text; **double asterisks** mark emphasis and a newline starts a new line. */
  text: string;
  note?: string;
  share: string;
  link: { href: string; label: string };
  viz?: TileViz;
}

export interface Chapter { id: string; short: string; title: string; summary: string; tiles: Tile[] }

export interface Stats { today: string; trains: FleetTrain[]; chapters: Chapter[] }

export const TITAGARH = 'Titagarh Rail Systems';

// Where each maker builds Bengaluru's trains (plant location, not head office).
export const makerPlaces: Record<string, string> = { 'CRRC Nanjing Puzhen': 'China', 'Titagarh Rail Systems': 'West Bengal', BEML: 'Bengaluru' };

export const SPEED: SpeedScale = { fast: 15, slow: 40 };

export const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
export const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const range = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);
export const lineName = (line: string) => lineShortLabels[line] ?? line;
export const makerName = (maker: string) => manufacturerShortLabels[maker] ?? maker;
/** Legend entries for the lines present, in opening order. */
export const lineKey = (lineIds: string[]) => lineOrder.filter((l) => lineIds.includes(l)).map((l) => ({ color: lineColors[l], label: `${lineName(l)} Line` }));
