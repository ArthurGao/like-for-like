---
title: A rate multiplier is applied inside the gross pay's single rounding; the loaded rate is never rounded first
scope: money and hours arithmetic
source: run 005, feature weekend-rates, lesson proposed by the migration agent, accepted as decision D7 by the owner
---
Rule: When pay is hours times a rate times a multiplier, multiply all three in integer units and round once, half up, to the cent. Do not round the loaded rate (rate times multiplier) to the cent before multiplying by the hours.
Why: 25.10 × 1.25 is 31.375. Rounded first it becomes 31.38, and over 7.25 hours that pays a cent more than legacy. The brief states one rounding for gross pay, and legacy matched that on 914 shifts.
Check: `features/weekend-rates/calc.test.ts`, "does not round the weekend rate to the cent before multiplying" and "rounds an exact half cent up on a Saturday"; harness `totals` and `records` checks for weekend-rates.
