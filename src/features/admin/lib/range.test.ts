import { describe, expect, it } from 'vitest';
import { buildRange, formatPeriod, lastSelectableMonth, rangeLabel, takeLast } from './range';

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
