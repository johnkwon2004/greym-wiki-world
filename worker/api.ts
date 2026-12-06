import type { Client } from 'pg';
import type { Env } from './index';
import { withDb } from './db';
import { BadRequest, TooMany, Unauthorized, cleanText, readJson, sha256, newToken } from './validate';
import { ROOM_IDS } from '../shared/layout';
import type { RoomId } from '../shared/layout';

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
}

const LIMITS = { visitorsPerIpPerDay: 20, visitMinutes: 10 };

async function ipHash(req: Request, env: Env) {
  const ip = req.headers.get('cf-connecting-ip') ?? '0.0.0.0';
  return sha256(`${env.IP_SALT ?? 'local'}:${ip}`);
}

async function auth(req: Request, db: Client) {
  const m = /^Bearer ([A-Za-z0-9_-]{40,60})$/.exec(req.headers.get('authorization') ?? '');
  if (!m) throw new Unauthorized('방문자 토큰이 없어요');
  const r = await db.query('UPDATE visitors SET last_seen_at = now() WHERE token_hash = $1 RETURNING id, nickname, created_at', [await sha256(m[1])]);
  if (!r.rowCount) throw new Unauthorized('방문자 정보를 찾을 수 없어요');
  return r.rows[0] as { id: string; nickname: string; created_at: string };
}

function roomParam(v: unknown): RoomId {
  if (typeof v !== 'string' || !(ROOM_IDS as readonly string[]).includes(v)) throw new BadRequest('room은 5개 방 이름 중 하나여야 해요');
  return v as RoomId;
}

async function me(db: Client, v: { id: string; nickname: string; created_at: string }) {
  const visits = await db.query('SELECT room, visit_count FROM room_visits WHERE visitor_id = $1', [v.id]);
  return { nickname: v.nickname, since: v.created_at, visits: Object.fromEntries(visits.rows.map((r) => [r.room, r.visit_count])) };
}

export async function handleApi(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const route = `${req.method} ${url.pathname}`;
  try {
    switch (route) {
      case 'GET /api/health': {
        if (!env.HYPERDRIVE) return json({ ok: true, db: false });
        const db = await withDb(env, ctx, async (c) => (await c.query('SELECT 1 AS ok')).rows[0].ok === 1);
        return json({ ok: true, db });
      }
      case 'POST /api/visitors': {
        const body = await readJson(req);
        const nickname = cleanText(body.nickname, '닉네임', 2, 12);
        const ip = await ipHash(req, env);
        return await withDb(env, ctx, async (db) => {
          const n = await db.query(`SELECT count(*)::int AS n FROM visitors WHERE ip_hash = $1 AND created_at > now() - interval '1 day'`, [ip]);
          if (n.rows[0].n >= LIMITS.visitorsPerIpPerDay) throw new TooMany('오늘은 이 연결에서 더 만들 수 없어요. 내일 다시 시도해 주세요');
          const token = newToken();
          const r = await db.query('INSERT INTO visitors (token_hash, nickname, ip_hash) VALUES ($1, $2, $3) RETURNING id, nickname, created_at', [await sha256(token), nickname, ip]);
          return json({ token, ...(await me(db, r.rows[0])) }, 201);
        });
      }
      case 'GET /api/me':
        return await withDb(env, ctx, async (db) => json(await me(db, await auth(req, db))));
      case 'POST /api/visits': {
        const room = roomParam((await readJson(req)).room);
        return await withDb(env, ctx, async (db) => {
          const v = await auth(req, db);
          // 같은 방은 10분에 한 번만 횟수 증가
          const r = await db.query(
            `INSERT INTO room_visits (visitor_id, room) VALUES ($1, $2)
             ON CONFLICT (visitor_id, room) DO UPDATE
               SET visit_count = room_visits.visit_count + 1, last_at = now()
               WHERE room_visits.last_at < now() - make_interval(mins => $3)
             RETURNING visit_count`, [v.id, room, LIMITS.visitMinutes]);
          return json({ room, counted: (r.rowCount ?? 0) > 0 });
        });
      }
    }
    if (url.pathname.startsWith('/api/')) {
      const known = ['/api/health', '/api/visitors', '/api/me', '/api/visits'];
      if (known.includes(url.pathname)) return json({ error: '이 방식(메서드)은 쓸 수 없어요' }, 405);
    }
    return json({ error: '없는 주소예요' }, 404);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status) return json({ error: (e as Error).message }, status);
    console.error('api error', route, (e as Error).message);
    return json({ error: '잠시 문제가 생겼어요. 조금 뒤에 다시 시도해 주세요' }, 500);
  }
}
