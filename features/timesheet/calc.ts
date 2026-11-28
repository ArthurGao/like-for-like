// Timesheet: one row per payable shift with work date, paid hours and gross pay.
// The query only feeds rows; computePay (features/shared/pay.ts) does the arithmetic on integers.
import type pg from 'pg';
import type { VerifiedClaims } from '../../platform/auth.ts';
import type { CalculateFn, TimesheetRow } from '../../harness/contracts.ts';
import { computePay, isPayable, type PayInput, type ShiftStatus } from '../shared/pay.ts';

// Re-exported so calc.test.ts and migrate.ts keep importing them from here.
export { computePay, isPayable, type PayInput, type ShiftStatus };

export type ShiftRow = PayInput & Pick<TimesheetRow, 'shift_id' | 'tenant_id' | 'employee_id'>;

/** One payable shift -> its TimesheetRow; a refused shift fails with an error naming it. */
export function timesheetRow(r: ShiftRow): TimesheetRow {
  try {
    return { shift_id: r.shift_id, tenant_id: r.tenant_id, employee_id: r.employee_id, ...computePay(r) };
  } catch (err) {
    throw new Error(`shift ${r.shift_id}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
  }
}

/** Rule 1: the tenant's payable shifts with what the pay rules need. */
export async function payableShifts(client: pg.PoolClient, claims: VerifiedClaims): Promise<ShiftRow[]> {
  const { rows } = await client.query<ShiftRow & { status: ShiftStatus; deleted: boolean }>(
    `SELECT s.id::text AS shift_id, s.tenant_id::text AS tenant_id, s.employee_id::text AS employee_id,
            to_char(s.start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "startAt",
            to_char(s.end_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "endAt",
            t.time_zone AS "timeZone", s.break_minutes AS "breakMinutes", e.hourly_rate::text AS "hourlyRate",
            s.status::text AS status, s.deleted_at IS NOT NULL AS deleted
       FROM app.shift s
       JOIN app.employee e ON e.id = s.employee_id AND e.tenant_id = s.tenant_id
       JOIN app.tenant t ON t.id = s.tenant_id
      WHERE s.tenant_id = $1
      ORDER BY s.start_at, s.id`,
    [claims['custom:tenant_id']],
  );
  return rows.filter(isPayable);
}

export const calculate: CalculateFn = async (client: pg.PoolClient, claims: VerifiedClaims) =>
  (await payableShifts(client, claims)).map(timesheetRow);
