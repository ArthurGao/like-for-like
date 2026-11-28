// Weekend-rates adapter: legacy results (black box). Inputs and key are the timesheet's: the
// feature pays the same shifts.
import type pg from 'pg';
import { legacyResults } from '../lib/legacy-results.ts';
import { key, shiftInputs } from './timesheet.ts';

/** The legacy screen's function (black box); its id column is key.field. */
export const legacyFn = 'fn_weekend_pay';
export const legacyRows = (admin: pg.ClientBase) => legacyResults(admin, legacyFn, key.field);
export { key, shiftInputs };
