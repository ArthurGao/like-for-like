// Weekend rates: the timesheet's payable shifts and paid hours, with gross pay at 1.25 times the
// rate on a Saturday and 1.5 times on a Sunday. The weekday is that of the work date (local date
// of the start in the tenant zone); the whole shift is paid at one rate (mapping.md, assumptions).
import type pg from 'pg';
import { DateTime } from 'luxon';
import type { VerifiedClaims } from '../../platform/auth.ts';
import type { CalculateFn, WeekendRow } from '../../harness/contracts.ts';
import { workDate } from '../shared/pay.ts';
import { payableShifts, timesheetRow, type ShiftRow } from '../timesheet/calc.ts';

/** Rule 2: the multiplier in percent for a work date (YYYY-MM-DD). */
export function ratePercent(date: string): bigint {
  const dt = DateTime.fromISO(date, { zone: 'UTC' });
  if (!dt.isValid) throw new Error(`not a valid date: ${date}`);
  return dt.weekday === 6 ? 125n : dt.weekday === 7 ? 150n : 100n;
}

/** One payable shift -> its WeekendRow: the timesheet row at the weekend rate (errors name the shift). */
export const weekendRow = (r: ShiftRow): WeekendRow =>
  timesheetRow({ ...r, ratePercent: ratePercent(workDate(r.startAt, r.timeZone)) });

export const calculate: CalculateFn<WeekendRow> = async (client: pg.PoolClient, claims: VerifiedClaims) =>
  (await payableShifts(client, claims)).map(weekendRow);
