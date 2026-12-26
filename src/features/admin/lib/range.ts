import type { DateRange } from '@acnevision/shared';

/** How many of the latest data points the admin charts show. */
export const LIMIT_OPTIONS = [5, 10, 30, 50, 100] as const;
export type Limit = (typeof LIMIT_OPTIONS)[number];

export const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Years the admin can pick: this year and the three before it. */
export function yearOptions(today: Date = new Date()): number[] {
  const y = today.getFullYear();
  return [y, y - 1, y - 2, y - 3];
}

/** Last month number (1-12) that has started in `year`, so the picker never offers the future. */
export function lastSelectableMonth(year: number, today: Date = new Date()): number {
  return year === today.getFullYear() ? today.getMonth() + 1 : 12;
}

/**
 * One month -> daily points. "Whole year" (month = null) -> monthly points.
 * The end date is clamped to today because the API rejects nothing in the future but would return empty periods.
 */
export function buildRange(year: number, month: number | null, today: Date = new Date()): DateRange {
  const ty = today.getFullYear(), tm = today.getMonth() + 1, td = today.getDate();
  if (month === null) {
    const to = year === ty ? ymd(ty, tm, td) : ymd(year, 12, 31);
    return { from: ymd(year, 1, 1), to, granularity: 'month' };
  }
  const lastDay = new Date(year, month, 0).getDate();
  const to = year === ty && month === tm ? ymd(year, month, td) : ymd(year, month, lastDay);
  return { from: ymd(year, month, 1), to, granularity: 'day' };
}

export function rangeLabel(year: number, month: number | null): string {
  return month === null ? `Tahun ${year}` : `${MONTH_NAMES[month - 1]} ${year}`;
}

/** Every period key a range covers, oldest first: each day of the month, or each month of the year. */
export function periodsOf(range: DateRange): string[] {
  const [fy, fm, fd] = range.from.split('-').map(Number);
  const [ty, tm, td] = range.to.split('-').map(Number);
  const out: string[] = [];
  if (range.granularity === 'month') {
    for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y += 1, m = 1) : (m += 1)) out.push(`${y}-${pad(m)}`);
    return out;
  }
  const end = new Date(ty, tm - 1, td);
  for (let d = new Date(fy, fm - 1, fd); d <= end; d.setDate(d.getDate() + 1)) out.push(ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  return out;
}

/**
 * The API only returns periods that had data. Filling the gaps makes a chart start at the 1st of the month
 * (or January) instead of at the first day something happened. Other granularities pass through unchanged.
 */
export function fillSeries<T extends { period: string }>(series: readonly T[], range: DateRange, blank: (period: string) => T): T[] {
  if (range.granularity !== 'day' && range.granularity !== 'month') return [...series];
  const byPeriod = new Map(series.map((p) => [p.period, p]));
  return periodsOf(range).map((p) => byPeriod.get(p) ?? blank(p));
}

/** The first n points, so the chart starts at the beginning of the chosen month or year. */
export function takeFirst<T>(items: readonly T[], n: number): T[] {
  return items.slice(0, n);
}

export function takeLast<T>(items: readonly T[], n: number): T[] {
  return n >= items.length ? [...items] : items.slice(items.length - n);
}

/** Short, readable axis label for the periods the API returns: 2026-12-25, 2026-W52 or 2026-12. */
export function formatPeriod(period: string): string {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(period);
  if (m) return `${Number(m[3])} ${MONTH_SHORT[Number(m[2]) - 1] ?? m[2]}`;
  m = /^(\d{4})-(\d{2})$/.exec(period);
  if (m) return `${MONTH_SHORT[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
  m = /^(\d{4})-W(\d{2})$/.exec(period);
  if (m) return `Mgg ${Number(m[2])}`;
  return period;
}
