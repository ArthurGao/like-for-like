// Pay rules shared by timesheet, clock-events and weekend-rates (extracted at the third user,
// knowledge extract-shared-code-at-the-third-user). Arithmetic is on integers (BigInt), never floats.
import { DateTime } from 'luxon';
import type { TimesheetRow } from '../../harness/contracts.ts';

export type ShiftStatus = 'draft' | 'approved' | 'paid';

export type PayInput = {
  startAt: string; // ISO instant
  endAt: string; // ISO instant
  timeZone: string; // tenant IANA zone
  breakMinutes: number | null; // null = not recorded
  hourlyRate: string; // two-decimal text
  /** Multiplier on the hourly rate in percent (125n = 1.25 times). Defaults to 100n. */
  ratePercent?: bigint;
};

const MS_PER_MINUTE = 60_000n;
const QUARTER_MS = 15n * MS_PER_MINUTE;
const DEFAULT_BREAK_MS = 30n * MS_PER_MINUTE;
const DEFAULT_BREAK_AFTER_MS = 5n * 60n * MS_PER_MINUTE;

/** Rule 1: not deleted, and approved or paid. Employee activity does not matter. */
export function isPayable(s: { status: ShiftStatus; deleted: boolean }): boolean {
  return !s.deleted && (s.status === 'approved' || s.status === 'paid');
}

/** Rule 6: the local date (tenant zone) the shift started, YYYY-MM-DD. */
export function workDate(startAt: string, timeZone: string): string {
  return instant(startAt, timeZone).toISODate()!;
}

/** Rules 2-6 for one shift. */
export function computePay(input: PayInput): Pick<TimesheetRow, 'work_date' | 'paid_hours' | 'gross_pay'> {
  const start = instant(input.startAt, input.timeZone);
  const end = instant(input.endAt, input.timeZone);

  // Rule 2: real elapsed time between the two instants.
  const workedMs = BigInt(end.toMillis() - start.toMillis());
  // Rule 3: a recorded break (0 included) wins; otherwise 30 min when worked is over 5 h.
  const breakMs =
    input.breakMinutes !== null
      ? BigInt(input.breakMinutes) * MS_PER_MINUTE
      : workedMs > DEFAULT_BREAK_AFTER_MS
        ? DEFAULT_BREAK_MS
        : 0n;
  // Decision D2 (run 001): negative paid time is a data error, never a negative payment.
  const paidMs = workedMs - breakMs;
  if (paidMs < 0n) {
    throw new Error(`negative paid time (${Number(paidMs) / 60_000} min), refusing to pay it`);
  }
  // Rule 4: nearest quarter hour, half up.
  const quarters = roundHalfUp(paidMs, QUARTER_MS);
  // Rule 5: quarters * rate in cents * percent / (4 * 100), one rounding, half a cent up.
  const percent = input.ratePercent ?? 100n;
  const grossCents = roundHalfUp(quarters * cents(input.hourlyRate) * percent, 400n);

  return {
    work_date: workDate(input.startAt, input.timeZone),
    paid_hours: formatHundredths(quarters * 25n),
    gross_pay: formatHundredths(grossCents),
  };
}

function instant(iso: string, zone: string): DateTime {
  const dt = DateTime.fromISO(iso, { zone });
  if (!dt.isValid) throw new Error(`not a valid instant in ${zone}: ${iso} (${dt.invalidExplanation})`);
  return dt;
}

function cents(amount: string): bigint {
  if (!/^-?\d+\.\d{2}$/.test(amount)) throw new Error(`not a money amount: ${amount}`);
  return BigInt(amount.replace('.', ''));
}

/** n / d rounded to the nearest integer, exactly half towards +infinity. d > 0. */
function roundHalfUp(n: bigint, d: bigint): bigint {
  const num = 2n * n + d;
  const den = 2n * d;
  const q = num / den; // truncates towards zero
  return num % den !== 0n && num < 0n ? q - 1n : q;
}

/** 725n -> "7.25", -5n -> "-0.05" */
function formatHundredths(v: bigint): string {
  const sign = v < 0n ? '-' : '';
  const abs = v < 0n ? -v : v;
  return `${sign}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`;
}
