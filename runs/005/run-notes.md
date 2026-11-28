# Run 005: weekend-rates

## What was done

1. **Step 1, Read.** Read every `knowledge/` entry (9 at the start), the brief, the legacy and
   platform schemas, `platform/db.ts`, `auth.ts`, `reference/`, `harness/contracts.ts` and the
   timesheet and clock-events code. `npm run legacy:sample` printed the four legacy tables.
2. **Step 2, Map** (commit `5e6e016`). `features/weekend-rates/mapping.md`:
   - No table is migrated. The fields read are listed with how they are used.
   - Assumptions: one rate per shift, chosen by the work date (local date of the start in the
     tenant zone); one rounding of the gross, with the rate not rounded first; weekend rates for
     every tenant; no public holidays.
   - Two open questions, both affecting correctness: midnight split, and rounding the rate first.
     The session proceeded on the stated assumptions and left them for the harness to settle, as
     the timesheet run did with its DST assumptions. Neither could be checked earlier, because the
     guard does not allow ad-hoc queries on `legacy`.
3. **Step 3, Build** (commit `ec04292`).
   - `features/shared/pay.ts`: `isPayable`, `computePay`, `workDate` and the BigInt helpers,
     moved from `features/timesheet/calc.ts` because weekend-rates is their third user.
     `computePay` gained an optional `ratePercent` (default `100n`). Gross is
     `round_half_up(quarters × rate_cents × percent / 400)`, which is identical to the old
     formula at 100.
   - `features/timesheet/calc.ts` re-exports these, so its existing tests and `migrate.ts` are
     unchanged. It now exposes the query as `payableShifts`.
   - `features/clock-events/calc.ts` imports `computePay` from the shared module.
   - `features/weekend-rates/calc.ts` has two pure functions: `ratePercent(workDate)` (125 on a
     Saturday, 150 on a Sunday, otherwise 100) and `weekendRow`, which is `timesheetRow` at that
     rate. `calculate` is `payableShifts` mapped through `weekendRow`. `migrate.ts` is a no-op.
   - `calc.test.ts` has 12 tests. Each new behaviour was seen red under a mutation, then
     restored:
     - weekday taken in UTC: 7 red;
     - weekday taken from the end of the shift: 2 red (the midnight tests);
     - weekend rate rounded to the cent first: 3 red;
     - shift id dropped from the error: 1 red;
     - zero paid time refused: 1 red.
   - `/simplify` ran as two agents covering reuse/simplification and efficiency/altitude. Two
     fixes were applied: `weekendRow` delegates to `timesheetRow` instead of copying it, and
     rule 6 is defined once, in `workDate`. Three findings were skipped: `wholeMinute` in
     clock-events (outside this diff and already there), the extra luxon parse per row
     (negligible), and removing the `ShiftStatus` re-export (it is still used by
     `features/timesheet/migrate.ts:8`).
   - The Codex review did not run. The session could not reach the companion script without an
     approval it did not have, as in run 004.
   - `npm test`: 105/105. `npm run typecheck`: exit 0.
4. **Step 4, Migrate.** `db:reset`, `seed` (3 tenants, 24 employees, 1011 shifts), then
   `migrate -- weekend-rates` (timesheet, then weekend-rates).
5. **Step 5, Validate.** `harness -- weekend-rates` exited 0.
   - All 5 checks passed (counts, totals, records, isolation, idempotency). 914 records were
     compared, with 0 mismatches and 0 unexplained. `calcErrors` is empty.
   - The rule was exercised. Against run 002 (timesheet, same deterministic seed), hours are
     identical, while legacy weekend gross is higher for every tenant:
     - Harbour Kitchen Group: 59431.04 → 65835.10
     - Sunline Hotels: 58230.95 → 64297.27
     - Coral Bay Resort: 54462.04 → 59949.25

     The new system matches these to the cent.
   - The refactor regressed nothing. The session ran `harness -- timesheet --no-record` (914
     records, 0 mismatches), then migrated clock-events and ran `harness -- clock-events
     --no-record` (222 pairs, 2 mismatches, both explained by `clock-repeated-hour`, as in run
     004).
6. **Step 6** was not needed: there were no mismatches to triage.

## Knowledge entries applied

All nine that existed at the start (`knowledgeEntriesAtStart: 9`); the table in
`features/weekend-rates/mapping.md` says how each was applied.

| Entry | How |
|---|---|
| `extract-shared-code-at-the-third-user` | pay rules moved to `features/shared/pay.ts`; `newId` and `localToInstant` still have two users and stay put |
| `round-in-integer-units-half-up` | the multiplier joins the single BigInt half-up rounding of the gross |
| `local-wall-clock-to-instant` | weekday of the local work date in the tenant zone |
| `negative-amount-is-a-data-error` | shared `computePay` refuses it, and the error names the shift |
| `tenant-scoped-child-foreign-key` | reused query joins on `(id, tenant_id)` and filters on the claims tenant |
| `idempotent-migration-ids-and-upserts` | the migration writes nothing; idempotency check passed |
| `compute-at-the-legacy-time-precision` | shift times are already whole minutes; nothing to reduce |
| `sequence-rules-on-live-rows-by-time` | not applicable (no next/previous rule) |
| `repeated-hour-rule-is-not-inherited-by-legacy` | D3 kept as migrated by timesheet; no difference appeared |

## Knowledge entries written

None. `knowledge/README.md` says entries are added only after a human has triaged the harness
result, and this run had nothing to triage. One candidate is left for the owner to decide:

- *A rate multiplier (weekend loading) is applied inside the gross pay's single rounding: the
  loaded rate is never rounded to the cent first.* The evidence is run 005 (914 shifts to the
  cent) and `features/weekend-rates/calc.test.ts`, "does not round the weekend rate to the cent
  before multiplying".

## What the human decided

Nothing this run: no triage was needed. The owner authorised the step commits for this session.

## Notes for the next session

- **Midnight split is not proven by the data.** The harness cannot show whether the seed holds
  a payable shift that crosses into or out of a weekend day. If it holds none, the "one rate by
  work date" assumption is consistent with legacy but untested by it. The product owner should
  confirm it, or the seed should gain such a shift.
- **Codex review**: not yet run on this feature's diff. Run `/codex:review` from an interactive
  session.
