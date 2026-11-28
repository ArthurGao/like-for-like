# Weekend rates: field mapping

Knowledge entries applied (all nine at the start):

| Entry | How |
|---|---|
| `extract-shared-code-at-the-third-user` | weekend-rates is the third feature that needs the pay helpers (`isPayable`, `computePay`), so they move to `features/shared/pay.ts`; `features/timesheet/calc.ts` re-exports them unchanged. `newId` and `localToInstant` still have two users and stay in `features/timesheet/migrate.ts`. The timesheet shift query is reused by import (`payableShifts`), not copied. |
| `round-in-integer-units-half-up` | gross pay on BigInt: rounded quarters × rate in cents × factor, one half-up rounding to the cent (the only rounding rule 3 states) |
| `local-wall-clock-to-instant` | the weekday is the weekday of the work date, the local date of the start in the tenant zone |
| `negative-amount-is-a-data-error` | the shared `computePay` refuses negative paid time; the error names the shift |
| `tenant-scoped-child-foreign-key` | the query joins employee on `(id, tenant_id)` and filters on the tenant from the claims |
| `idempotent-migration-ids-and-upserts` | no rows of its own; `migrate` writes nothing, so a second run changes nothing |
| `compute-at-the-legacy-time-precision` | shift times are whole minutes already (timesheet screen precision); nothing to reduce |
| `sequence-rules-on-live-rows-by-time` | not applicable: no next/previous-record rule |
| `repeated-hour-rule-is-not-inherited-by-legacy` | D3 (earlier instant) is kept as migrated by timesheet; any legacy difference at a repeated hour is triaged, not special-cased |

## Legacy fields

No legacy table is migrated by this feature. It reads what the timesheet migration wrote
(`features/timesheet/mapping.md`).

| Legacy field | Read as | Used for |
|---|---|---|
| `OSUSR_A1B_TENANT.TIMEZONE` | `app.tenant.time_zone` | work date and its weekday |
| `OSUSR_A1B_EMPLOYEE.HOURLYRATE` | `app.employee.hourly_rate` | base rate |
| `OSUSR_A1B_EMPLOYEE.IS_ACTIVE` | `app.employee.active` | not used (as in timesheet) |
| `OSUSR_A1B_EMPLOYEE.FULLNAME` | `app.employee.full_name` | not used |
| `OSUSR_A1B_TENANT.NAME` | `app.tenant.name` | not used |
| `OSUSR_A1B_SHIFT.*` | `app.shift.*` | rule 1, exactly as the timesheet calculation |

## Calculation (WeekendRow)

| Output | Source |
|---|---|
| `shift_id`, `tenant_id`, `employee_id` | new uuids |
| `work_date` | timesheet rule 6: local date (tenant zone) of `start_at` |
| `paid_hours` | timesheet rules 2–4 |
| `gross_pay` | rounded paid quarters × hourly rate × factor, half a cent up; factor 1.25 when the work date is a Saturday, 1.5 on a Sunday, 1 otherwise |

Payable: as timesheet (`deleted_at IS NULL AND status IN ('approved', 'paid')`).

## Assumptions

- **One rate per shift, chosen by the work date.** Rule 3 says "the rate that applies"
  (singular), and the work date is the local date of the start. A shift that starts on Friday
  evening and ends on Saturday is paid entirely at the weekday rate; one that starts on Sunday
  evening and ends on Monday is paid entirely at 1.5. Hours are not split at midnight. The
  harness will show whether legacy agrees.
- **The weekday is taken in the tenant's time zone** (Saturday = ISO weekday 6, Sunday = 7),
  never in UTC or the machine zone.
- **One rounding.** The factor is applied to the rate before any rounding:
  `gross_cents = round_half_up(quarters × rate_cents × factor_percent / (4 × 100))`. The weekend
  rate itself (e.g. 25.10 × 1.25 = 31.375) is not rounded to the cent first.
- **Paid hours are rounded first** (timesheet rule 4) and gross is computed from the rounded
  hours, as in timesheet.
- **Every tenant gets weekend rates.** The brief says "some sites" use the screen, but there is
  no site or tenant flag; the screen computes weekend rates for every shift it shows.
- **No public holidays**: the brief names only Saturday and Sunday.

## Open questions

None left open. Both questions raised at the Map step were settled by run 005, where all 914
shifts matched legacy (`fn_weekend_pay`) to the cent with no triage:

- Legacy does not split a shift at midnight; the work date picks the one rate. *Caveat:* the
  harness cannot tell whether the seed holds a shift crossing into or out of a weekend; if it
  holds none, this is consistent with legacy but not proven by it.
- Legacy does not round the weekend rate before multiplying (one rounding of the gross).
