# Feature brief: Weekend rates (pay with weekend loading)

*Written by the business analyst from the low-code "Weekend rates" screen and its export.*

## What the screen does

Some sites pay more for weekend work. This screen shows the same shifts as the Timesheet screen,
with the same paid hours, and a gross pay that includes the weekend rate. Payroll uses it instead
of the Timesheet screen for those sites, so the numbers must be exactly right to the cent.

## Legacy data

Nothing new. The screen reads the tenants, employees and shifts described in the Timesheet
brief (`features/timesheet/brief.md`), which the Timesheet migration has already moved.

## Business rules

1. **Which shifts are paid, hours worked, break, paid hours, work date.** Exactly as on the
   Timesheet screen.
2. **Weekend rates.** Work on a Saturday is paid at 1.25 times the employee's hourly rate. Work on
   a Sunday is paid at 1.5 times. Work on any other day is paid at the hourly rate.
3. **Gross pay.** Paid hours times the rate that applies, rounded to the cent (half a cent rounds
   up).

## What to deliver

No table is migrated for this feature. Rebuild the screen's calculation on `app.shift`.

| File | What it does |
|---|---|
| `mapping.md` | Which fields the calculation reads, every assumption, every open question |
| `migrate.ts` | Exports `migrate(pool)` (type `MigrateFn` in `harness/contracts.ts`). This feature has no rows of its own: tenants, employees and shifts come from the Timesheet migration, which `npm run migrate -- weekend-rates` runs first. |
| `calc.ts` | Exports `calculate(client, claims)` (type `CalculateFn<WeekendRow>`). Runs inside `withTenant`; returns one `WeekendRow` per payable shift of that tenant, keyed by the shift's new id, decimals as text. |
| `calc.test.ts` | Unit tests for the rules above |

Code from `features/timesheet/` may be reused where it fits. Feature code uses only the pool or
client it is handed.

`npm run migrate -- weekend-rates` runs the migration; `npm run harness -- weekend-rates` compares
the result with the legacy screen, shift by shift.
