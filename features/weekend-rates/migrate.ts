// Weekend-rates migration: no table of its own. Tenants, employees and shifts come from the
// timesheet migration, which `npm run migrate -- weekend-rates` runs first. Writes nothing, so a
// second run changes nothing.
import type pg from 'pg';
import type { MigrateFn } from '../../harness/contracts.ts';

export const migrate: MigrateFn = async (_pool: pg.Pool) => {};
