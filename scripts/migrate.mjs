// db/migrations/*.sql 을 순서대로 한 번씩 적용한다. 연결 문자열은 .dev.vars 의 DATABASE_URL 에서만 읽는다.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vars = Object.fromEntries((await readFile(path.join(root, '.dev.vars'), 'utf8'))
  .split('\n').map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
if (!vars.DATABASE_URL) { console.error('.dev.vars 에 DATABASE_URL 이 없어요'); process.exit(1); }

const client = new pg.Client({ connectionString: vars.DATABASE_URL.replace('sslmode=require', 'sslmode=verify-full') });
await client.connect();
try {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await client.query('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
  const dir = path.join(root, 'db', 'migrations');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) { console.log(`  ✓ ${f} (이미 적용)`); continue; }
    const sql = await readFile(path.join(dir, f), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [f]);
      await client.query('COMMIT');
      console.log(`  + ${f} 적용`);
    } catch (e) { await client.query('ROLLBACK'); throw new Error(`${f} 실패: ${e.message}`); }
  }
  const tables = (await client.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`)).rows.map((r) => r.table_name);
  console.log('표:', tables.join(', '));
} finally { await client.end(); }
