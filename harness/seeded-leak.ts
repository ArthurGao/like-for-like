// Seeded-fault check for tenancy: proves the isolation tests catch a table left unprotected.
// SEEDED ON PURPOSE. Row-level security is switched off on one table for the length of the
// check and switched back on in a finally block. Read access is denied to the migration agent.
import type pg from 'pg';
import { runMain } from '../platform/cli.ts';
import { adminPool } from '../platform/db.ts';
import { checkIsolation } from './checks/isolation.ts';
import { writeReport } from './lib/runs.ts';
import type { NamedCheck } from './lib/types.ts';

const TABLE = 'app.shift';

const rlsOn = async (admin: pg.ClientBase) =>
  (await admin.query<{ on: boolean }>(`SELECT relrowsecurity AS on FROM pg_class WHERE oid = '${TABLE}'::regclass`)).rows[0]!.on;

runMain(async () => {
  const startedAt = new Date().toISOString();
  const admin = await adminPool().connect();
  try {
    const before = await checkIsolation(admin);
    let broken: NamedCheck[];
    await admin.query(`ALTER TABLE ${TABLE} DISABLE ROW LEVEL SECURITY`);
    try {
      broken = await checkIsolation(admin);
    } finally {
      await admin.query(`ALTER TABLE ${TABLE} ENABLE ROW LEVEL SECURITY`);
    }
    const after = await checkIsolation(admin);

    const failed = broken.filter((c) => !c.ok);
    const assertions: NamedCheck[] = [
      { name: 'with row-level security on, every isolation test passes', ok: before.every((c) => c.ok), detail: `${before.length} tests` },
      { name: `with it off on ${TABLE}, the isolation check fails`, ok: failed.length > 0, detail: `${failed.length} of ${broken.length} tests fail` },
      { name: 'a tenant reading another tenant\'s rows is among the failures', ok: failed.some((c) => c.name === 'tenant A token sees zero rows of tenant B') },
      { name: 'row-level security is back on afterwards and every test passes again', ok: (await rlsOn(admin)) && after.every((c) => c.ok) },
    ];
    const ok = assertions.every((a) => a.ok);
    const report = {
      seeded: true,
      label: 'Seeded fault: one table left without row-level security',
      fault: `Row-level security switched off on ${TABLE}.`,
      table: TABLE,
      startedAt,
      finishedAt: new Date().toISOString(),
      summary: { tests: broken.length, failedWhenBroken: failed.length, assertionsPassed: ok },
      assertions,
      broken,
    };
    for (const a of assertions) console.log(`${a.ok ? 'PASS' : 'FAIL'}  ${a.name}${a.detail ? ` (${a.detail})` : ''}`);
    console.log(`report: ${await writeReport('seeded-leak', report)}`);
    return ok ? 0 : 1;
  } finally {
    admin.release();
  }
});
