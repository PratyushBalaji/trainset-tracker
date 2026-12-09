const DAY_MS = 24 * 60 * 60 * 1000;

export function parseIsoDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toIsoDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function todayIsoDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}

export function addDays(date: string, days: number): string {
  return toIsoDate(new Date(parseIsoDate(date).getTime() + days * DAY_MS));
}

export function daysBetween(start: string, end: string): number {
  return Math.max(0, Math.round((parseIsoDate(end).getTime() - parseIsoDate(start).getTime()) / DAY_MS));
}

export function compareIsoDate(a: string, b: string): number {
  return parseIsoDate(a).getTime() - parseIsoDate(b).getTime();
}

export function clampIsoDate(date: string, start: string, end: string): string {
  if (compareIsoDate(date, start) < 0) return start;
  if (compareIsoDate(date, end) > 0) return end;
  return date;
}

export function maxIsoDate(...dates: string[]): string {
  return dates.sort(compareIsoDate).at(-1) ?? toIsoDate();
}

export function minIsoDate(...dates: string[]): string {
  return dates.sort(compareIsoDate)[0] ?? toIsoDate();
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One site-wide format: 22 Nov 2026. */
export function formatDate(date?: string): string {
  if (!date) return 'Not yet recorded';
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** Month and year only: Nov 2026. */
export const monthLabel = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** Calendar months from one date's month to another's (day of month ignored). */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** Average month length, for turning a day count into months. */
export const DAYS_PER_MONTH = 30.44;
export const toMonths = (days: number) => days / DAYS_PER_MONTH;

/** Decimal year (2026.5 is about 1 Jul 2026), for placing dates on a continuous axis. */
export const yearFraction = (iso: string) => Number(iso.slice(0, 4)) + (Number(iso.slice(5, 7)) - 1) / 12 + (Number(iso.slice(8, 10)) - 1) / 365;

export function percentageBetween(date: string, start: string, end: string): number {
  const total = daysBetween(start, end);
  if (total === 0) return 0;
  return (daysBetween(start, date) / total) * 100;
}

export function makeMonthTicks(start: string, end: string): string[] {
  const cursor = parseIsoDate(start);
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);

  const ticks: string[] = [];
  while (cursor <= parseIsoDate(end)) {
    ticks.push(toIsoDate(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return ticks;
}
