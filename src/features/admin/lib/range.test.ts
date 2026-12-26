import { describe, expect, it } from 'vitest';
import { buildRange, fillSeries, formatPeriod, lastSelectableMonth, rangeLabel, takeFirst, takeLast } from './range';

const today = new Date(2026, 11, 26); // 26 Dec 2026

describe('admin range', () => {
  it('builds a daily range for a past month and clamps the current month to today', () => {
    expect(buildRange(2026, 11, today)).toEqual({ from: '2026-11-01', to: '2026-11-30', granularity: 'day' });
    expect(buildRange(2026, 12, today)).toEqual({ from: '2026-12-01', to: '2026-12-26', granularity: 'day' });
    expect(buildRange(2024, 2, today)).toEqual({ from: '2024-02-01', to: '2024-02-29', granularity: 'day' });
  });

  it('builds a monthly range for a whole year', () => {
    expect(buildRange(2025, null, today)).toEqual({ from: '2025-01-01', to: '2025-12-31', granularity: 'month' });
    expect(buildRange(2026, null, today)).toEqual({ from: '2026-01-01', to: '2026-12-26', granularity: 'month' });
  });

  it('never offers future months', () => {
    expect(lastSelectableMonth(2026, new Date(2026, 4, 10))).toBe(5);
    expect(lastSelectableMonth(2025, new Date(2026, 4, 10))).toBe(12);
  });

  it('keeps the last N points', () => {
    expect(takeLast([1, 2, 3, 4, 5], 2)).toEqual([4, 5]);
    expect(takeLast([1, 2], 10)).toEqual([1, 2]);
  });

  it('formats API periods for the axis', () => {
    expect(formatPeriod('2026-12-05')).toBe('5 Des');
    expect(formatPeriod('2026-03')).toBe('Mar 2026');
    expect(formatPeriod('2026-W07')).toBe('Mgg 7');
    expect(formatPeriod('x')).toBe('x');
    expect(rangeLabel(2026, null)).toBe('Tahun 2026');
    expect(rangeLabel(2026, 12)).toBe('Desember 2026');
  });
});

describe('fillSeries / takeFirst', () => {
  const today = new Date(2026, 11, 26);
  const blank = (period: string) => ({ period, n: 0 });

  it('starts a month chart on the 1st and runs through today, zero-filling days without data', () => {
    const range = buildRange(2026, 12, today);
    const out = fillSeries([{ period: '2026-12-24', n: 3 }], range, blank);
    expect(out).toHaveLength(26);
    expect(out[0]).toEqual({ period: '2026-12-01', n: 0 });
    expect(out[23]).toEqual({ period: '2026-12-24', n: 3 });
    expect(out[25].period).toBe('2026-12-26');
  });

  it('starts a year chart in January with one point per month', () => {
    const out = fillSeries([{ period: '2026-03', n: 5 }], buildRange(2026, null, today), blank);
    expect(out.map((p) => p.period)[0]).toBe('2026-01');
    expect(out).toHaveLength(12);
    expect(out[2].n).toBe(5);
  });

  it('takeFirst keeps the beginning of the period', () => {
    const out = takeFirst(fillSeries([], buildRange(2026, 12, today), blank), 5);
    expect(out.map((p) => p.period)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  });
});
