import { describe, expect, it } from 'vitest';
import { ratePercent, weekendRow } from './calc.ts';
import type { ShiftRow } from '../timesheet/calc.ts';

const AKL = 'Pacific/Auckland'; // NZDT +13 until 2026-04-05 03:00, then NZST +12
const BNE = 'Australia/Brisbane'; // +10, no DST

const IDS = {
  shift_id: '00000000-0000-0000-0000-0000000000a1',
  tenant_id: '00000000-0000-0000-0000-00000000000a',
  employee_id: '00000000-0000-0000-0000-0000000000e1',
};

/** Instants are given in UTC; comments give the local wall-clock times. */
function shift(zone: string, startUtc: string, endUtc: string, breakMinutes: number | null, hourlyRate = '25.10'): ShiftRow {
  return { ...IDS, startAt: startUtc, endAt: endUtc, timeZone: zone, breakMinutes, hourlyRate };
}

describe('ratePercent: which rate applies (rule 2)', () => {
  it('is 125 on a Saturday, 150 on a Sunday and 100 on every other day', () => {
    // 2026-03-23 is a Monday.
    const days = ['2026-03-23', '2026-03-24', '2026-03-25', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29'];
    expect(days.map(ratePercent)).toEqual([100n, 100n, 100n, 100n, 100n, 125n, 150n]);
  });
});

describe('weekendRow: gross pay (rules 2-3)', () => {
  it('pays a weekday shift exactly as the timesheet', () => {
    // Mon 2026-03-23 08:00-16:30 Brisbane, 30 min break -> 8.00 h * 25.10 = 200.80
    const r = weekendRow(shift(BNE, '2026-03-22T22:00:00Z', '2026-03-23T06:30:00Z', 30));
    expect(r).toEqual({ ...IDS, work_date: '2026-03-23', paid_hours: '8.00', gross_pay: '200.80' });
  });

  it('pays a Saturday shift at 1.25 times the rate, rounding once to the cent (half up)', () => {
    // Sat 2026-03-28 09:00-16:15 Brisbane, no break recorded -> 7h15 - 30 = 6.75 h
    // 6.75 * 25.10 * 1.25 = 211.78125 -> 211.78
    const r = weekendRow(shift(BNE, '2026-03-27T23:00:00Z', '2026-03-28T06:15:00Z', null));
    expect(r).toMatchObject({ work_date: '2026-03-28', paid_hours: '6.75', gross_pay: '211.78' });
  });

  it('does not round the weekend rate to the cent before multiplying', () => {
    // Sat, 1.00 h at 25.10: 25.10 * 1.25 = 31.375 -> 31.38 (one rounding).
    // 4.00 h: 4 * 31.375 = 125.50; rounding the rate first would give 4 * 31.38 = 125.52.
    const r = weekendRow(shift(BNE, '2026-03-27T23:00:00Z', '2026-03-28T03:00:00Z', 0));
    expect(r.gross_pay).toBe('125.50');
  });

  it('rounds an exact half cent up on a Saturday', () => {
    // 1.00 h * 25.10 * 1.25 = 31.375 -> 31.38
    const r = weekendRow(shift(BNE, '2026-03-27T23:00:00Z', '2026-03-28T00:00:00Z', 0));
    expect(r).toMatchObject({ paid_hours: '1.00', gross_pay: '31.38' });
  });

  it('pays a Sunday shift at 1.5 times the rate', () => {
    // Sun 2026-03-29 07:22-14:36 Brisbane, BREAKMIN 0 -> 7.25 h; 7.25 * 25.10 * 1.5 = 272.9625 -> 272.96
    const r = weekendRow(shift(BNE, '2026-03-28T21:22:00Z', '2026-03-29T04:36:00Z', 0));
    expect(r).toMatchObject({ work_date: '2026-03-29', paid_hours: '7.25', gross_pay: '272.96' });
  });

  it('takes the weekday in the tenant zone, not in UTC', () => {
    // Sat 2026-03-28 06:00-10:00 Auckland (NZDT +13) is Friday 17:00-21:00 UTC.
    // 4.00 h * 38.57 * 1.25 = 192.85
    const r = weekendRow(shift(AKL, '2026-03-27T17:00:00Z', '2026-03-27T21:00:00Z', 0, '38.57'));
    expect(r).toMatchObject({ work_date: '2026-03-28', gross_pay: '192.85' });
  });

  it('pays a shift from Friday evening into Saturday entirely at the weekday rate (work date)', () => {
    // Fri 2026-03-27 20:00 - Sat 02:00 Brisbane, 30 min break -> 5.50 h * 25.10 = 138.05
    const r = weekendRow(shift(BNE, '2026-03-27T10:00:00Z', '2026-03-27T16:00:00Z', 30));
    expect(r).toMatchObject({ work_date: '2026-03-27', paid_hours: '5.50', gross_pay: '138.05' });
  });

  it('pays a shift from Sunday evening into Monday entirely at the Sunday rate (work date)', () => {
    // Sun 2026-03-29 20:00 - Mon 02:00 Brisbane, 30 min break -> 5.50 h * 25.10 * 1.5 = 207.075 -> 207.08
    const r = weekendRow(shift(BNE, '2026-03-29T10:00:00Z', '2026-03-29T16:00:00Z', 30));
    expect(r).toMatchObject({ work_date: '2026-03-29', paid_hours: '5.50', gross_pay: '207.08' });
  });

  it('pays the same hours as the timesheet on the Sunday clocks go back', () => {
    // Sun 2026-04-05 01:00 NZDT (12:00Z Sat) - 05:00 NZST (17:00Z): 5 h elapsed, no break recorded
    // -> 5.00 h (not over 5 h) * 25.10 * 1.5 = 188.25
    const r = weekendRow(shift(AKL, '2026-04-04T12:00:00Z', '2026-04-04T17:00:00Z', null));
    expect(r).toMatchObject({ work_date: '2026-04-05', paid_hours: '5.00', gross_pay: '188.25' });
  });

  it('refuses negative paid time on a weekend, naming the shift', () => {
    // Sat, 1 h worked with a 90 min break.
    expect(() => weekendRow(shift(BNE, '2026-03-27T23:00:00Z', '2026-03-28T00:00:00Z', 90))).toThrow(
      `shift ${IDS.shift_id}: negative paid time`,
    );
  });

  it('pays exactly zero paid time on a Sunday as 0.00', () => {
    const r = weekendRow(shift(BNE, '2026-03-28T23:00:00Z', '2026-03-29T00:00:00Z', 60));
    expect(r).toMatchObject({ paid_hours: '0.00', gross_pay: '0.00' });
  });
});
