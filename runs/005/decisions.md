# Decisions after run 005

Run 005 passed every check with no mismatches, so `harness/triage.yaml` is unchanged. These are
decisions on the two questions the agent wrote down as assumptions in
`features/weekend-rates/mapping.md` and carried on with, instead of stopping.

Proposed by the builder session (Claude). Reviewed and approved by Arthur Gao, the owner, on
2026-11-29.

| # | Question | Decision | Who changes what |
|---|---|---|---|
| D6 | A shift that crosses midnight between days with different rates: is it split at midnight, or paid at one rate? | Kept as legacy does it: the whole shift is paid at the rate of the local date it starts on. The seed holds 8 payable shifts from Saturday night into Sunday morning and all 8 match legacy to the cent, so this is proven for that case; Friday into Saturday and Sunday into Monday are covered by unit tests only. Flagged for the product owner: under this rule Sunday-morning hours of a Saturday-night shift are paid at 1.25, not 1.5. A like-for-like migration does not change a payslip on its own authority. | Builder: knowledge entry `one-rate-per-shift-by-work-date`. No code change. |
| D7 | Is the weekend rate rounded to the cent before it is multiplied by the hours? | No. The multiplier is applied inside the single rounding of the gross, as the agent assumed and legacy confirmed on 914 shifts. The agent's candidate lesson is accepted. | Builder: knowledge entry `rate-multiplier-inside-the-single-rounding`. No code change. |

A note on the method: step 2 of the migrate-feature skill says to stop when an open question
affects correctness. The session did not stop; it recorded both questions as assumptions and let
the harness settle them. Both held. The stop is an instruction, not something the guard enforces.
