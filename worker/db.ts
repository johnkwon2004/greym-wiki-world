import { Client } from 'pg';
import type { Env } from './index';

/** Hyperdrive 바인딩으로만 DB에 접속한다(AGENTS.md). 요청마다 연결하고 끝나면 닫는다. */
export async function withDb<T>(env: Env, ctx: ExecutionContext, fn: (db: Client) => Promise<T>): Promise<T> {
  if (!env.HYPERDRIVE) throw new Error('HYPERDRIVE 바인딩이 없어요');
  const db = new Client({ connectionString: env.HYPERDRIVE.connectionString, connectionTimeoutMillis: 8000 });
  await db.connect();
  try { return await fn(db); }
  finally { ctx.waitUntil(db.end().catch(() => {})); }
}
