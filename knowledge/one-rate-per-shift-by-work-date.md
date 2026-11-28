---
title: A day-based rate applies to the whole shift, chosen by its work date; shifts are not split at midnight
scope: domain, pay calculation
source: run 005, feature weekend-rates, decision D6 by the owner (written by the builder session after the review)
---
Rule: When a rate depends on the day (weekend loading), pick one rate per shift from its work date, the local date of the start in the tenant zone, and pay every hour of the shift at it. Do not split the hours at midnight unless a brief says so and the harness agrees.
Why: The brief said "work on a Saturday is paid at 1.25" and did not say what a shift from Saturday night into Sunday morning earns. Legacy pays it wholly at the Saturday rate. Splitting at midnight reads as fairer and would have changed 8 payslips. The question goes to the product owner; the migration keeps what legacy pays.
Check: `features/weekend-rates/calc.test.ts`, "pays a shift from Friday evening into Saturday entirely at the weekday rate (work date)" and "pays a shift from Sunday evening into Monday entirely at the Sunday rate (work date)"; harness `records` check for weekend-rates (8 Saturday-night shifts in the seed, gross per shift).
