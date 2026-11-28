// Builder-only: pins the legacy weekend-rates function. Resets the database.
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminPool, closePools } from '../../platform/db.ts';

const run = (script: string) => execFileSync('npm', ['run', '--silent', script], { stdio: 'pipe' });

type Row = { start: string; end: string; rate: string; paid: string; plain: string; gross: string };
/** Weekend-rates and timesheet results side by side for every payable shift. */
async function rows(where = 'true') {
  const { rows } = await adminPool().query<Row>(
    `SELECT s."STARTDATETIME"::text AS start, s."ENDDATETIME"::text AS "end", e."HOURLYRATE"::text AS rate,
            w.paid_hours::text AS paid, t.gross_pay::text AS plain, w.gross_pay::text AS gross
       FROM legacy.fn_weekend_pay() w
       JOIN legacy.fn_timesheet() t USING (shift_id)
       JOIN legacy."OSUSR_A1B_SHIFT" s ON s."ID" = w.shift_id
       JOIN legacy."OSUSR_A1B_EMPLOYEE" e ON e."ID" = w.employee_id
      WHERE ${where} ORDER BY w.shift_id`,
  );
  return rows;
}
const cents = (v: string) => Math.round(Number(v) * 100);
const expected = (r: Row, times: number) => Math.round(Number(r.paid) * 4 * cents(r.rate) * times / 4 + 1e-9);

beforeAll(() => {
  run('db:reset');
  run('seed');
});
afterAll(closePools);

describe('legacy.fn_weekend_pay', () => {
  it('returns the same shifts and paid hours as the timesheet', async () => {
    const { rows: n } = await adminPool().query<{ w: string; t: string; same: string }>(
      `SELECT (SELECT count(*) FROM legacy.fn_weekend_pay()) AS w, (SELECT count(*) FROM legacy.fn_timesheet()) AS t,
              (SELECT count(*) FROM legacy.fn_weekend_pay() w JOIN legacy.fn_timesheet() t USING (shift_id, work_date, paid_hours)) AS same`,
    );
    expect(n[0]).toEqual({ w: '914', t: '914', same: '914' });
  });

  it('pays weekdays at the plain rate, Saturdays at 1.25 and Sundays at 1.5', async () => {
    const weekday = await rows(`extract(isodow FROM s."STARTDATETIME") < 6`);
    expect(weekday.length).toBeGreaterThan(500);
    expect(weekday.filter((r) => r.gross !== r.plain)).toEqual([]);
    for (const [dow, times] of [[6, 1.25], [7, 1.5]] as const) {
      const day = await rows(`extract(isodow FROM s."STARTDATETIME") = ${dow}`);
      expect(day.length).toBeGreaterThan(100);
      expect(day.filter((r) => cents(r.gross) !== expected(r, times))).toEqual([]);
    }
  });

  it('pays a shift that crosses midnight wholly at the rate of the day it starts on', async () => {
    const overnight = await rows(`s."STARTDATETIME"::date <> s."ENDDATETIME"::date`);
    expect(overnight).toHaveLength(8);
    // all eight start on a Saturday night and end on Sunday morning
    expect(overnight.filter((r) => cents(r.gross) !== expected(r, 1.25))).toEqual([]);
  });
});
