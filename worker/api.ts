import type { Client } from 'pg';
import type { Env } from './index';
import { withDb } from './db';
import { BadRequest, TooMany, Unauthorized, cleanText, readJson, sha256, newToken } from './validate';
import { ROOM_IDS } from '../shared/layout';
import type { RoomId } from '../shared/layout';
import rules from '../generated/rules.json';

const CORE = rules.rooms as Record<RoomId, string[]>;
const DOC_ROOM = rules.docs as Record<string, RoomId>;

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
}

const LIMITS = { visitorsPerIpPerDay: 20, visitMinutes: 10, gbPerDay: 3, gbGapSeconds: 60, gbPerIpPerDay: 10, gbList: 30 };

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

async function progressOf(db: Client, id: string) {
  const [reads, stamps] = await Promise.all([
    db.query('SELECT doc_id FROM doc_reads WHERE visitor_id = $1', [id]),
    db.query('SELECT room, earned_at FROM stamps WHERE visitor_id = $1 ORDER BY earned_at', [id]),
  ]);
  const st = stamps.rows as { room: RoomId; earned_at: string }[];
  const complete = ROOM_IDS.every((r) => st.some((x) => x.room === r));
  return {
    reads: reads.rows.map((r) => r.doc_id as string).filter((d) => d in DOC_ROOM),
    stamps: st.map((x) => x.room),
    completedAt: complete ? st[st.length - 1].earned_at : null,
  };
}

async function me(db: Client, v: { id: string; nickname: string; created_at: string }) {
  const visits = await db.query('SELECT room, visit_count FROM room_visits WHERE visitor_id = $1', [v.id]);
  return { nickname: v.nickname, since: v.created_at, visits: Object.fromEntries(visits.rows.map((r) => [r.room, r.visit_count])), ...(await progressOf(db, v.id)) };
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
      case 'POST /api/reads': {
        const body = await readJson(req);
        const docId = body.docId;
        if (typeof docId !== 'string' || !(docId in DOC_ROOM)) throw new BadRequest('docId가 없는 문서예요');
        return await withDb(env, ctx, async (db) => {
          const v = await auth(req, db);
          await db.query('INSERT INTO doc_reads (visitor_id, doc_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [v.id, docId]);
          // 도장 판정은 서버가: 그 방 핵심 문서를 모두 읽었는지
          const room = DOC_ROOM[docId];
          const core = CORE[room] ?? [];
          let newStamp: RoomId | null = null;
          if (core.length) {
            const r = await db.query('SELECT count(*)::int AS n FROM doc_reads WHERE visitor_id = $1 AND doc_id = ANY($2::text[])', [v.id, core]);
            if (r.rows[0].n >= core.length) {
              const ins = await db.query('INSERT INTO stamps (visitor_id, room) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING room', [v.id, room]);
              if (ins.rowCount) newStamp = room;
            }
          }
          return json({ docId, newStamp, ...(await progressOf(db, v.id)) });
        });
      }
      case 'GET /api/guestbook':
        return await withDb(env, ctx, async (db) => {
          const r = await db.query(`SELECT id, nickname, message, created_at FROM guestbook WHERE NOT hidden ORDER BY created_at DESC LIMIT $1`, [LIMITS.gbList]);
          return json({ entries: r.rows.map((x) => ({ id: String(x.id), nickname: x.nickname, message: x.message, createdAt: x.created_at })) });
        });
      case 'POST /api/guestbook': {
        const message = cleanText((await readJson(req)).message, '방명록', 1, 200, true);
        const ip = await ipHash(req, env);
        return await withDb(env, ctx, async (db) => {
          const v = await auth(req, db);
          await db.query('BEGIN');
          try {
            // 같은 사람이 동시에 여러 번 보내도 한 번씩 차례로 검사
            await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [v.id]);
            const c = await db.query(
              `SELECT
                 count(*) FILTER (WHERE visitor_id = $1 AND created_at > now() - interval '1 day')::int AS day,
                 count(*) FILTER (WHERE visitor_id = $1 AND created_at > now() - make_interval(secs => $3))::int AS recent,
                 count(*) FILTER (WHERE ip_hash = $2 AND created_at > now() - interval '1 day')::int AS ipday
               FROM guestbook WHERE (visitor_id = $1 OR ip_hash = $2) AND created_at > now() - interval '1 day'`,
              [v.id, ip, LIMITS.gbGapSeconds]);
            const { day, recent, ipday } = c.rows[0];
            if (day >= LIMITS.gbPerDay) throw new TooMany(`방명록은 하루 ${LIMITS.gbPerDay}건까지 쓸 수 있어요. 내일 또 남겨 주세요`);
            if (recent > 0) throw new TooMany('방금 글을 남겼어요. 1분 뒤에 다시 써 주세요');
            if (ipday >= LIMITS.gbPerIpPerDay) throw new TooMany('오늘은 이 연결에서 더 쓸 수 없어요');
            const r = await db.query('INSERT INTO guestbook (visitor_id, nickname, message, ip_hash) VALUES ($1, $2, $3, $4) RETURNING id, created_at', [v.id, v.nickname, message, ip]);
            await db.query('COMMIT');
            return json({ entry: { id: String(r.rows[0].id), nickname: v.nickname, message, createdAt: r.rows[0].created_at }, left: LIMITS.gbPerDay - day - 1 }, 201);
          } catch (e) { await db.query('ROLLBACK'); throw e; }
        });
      }
    }
    if (url.pathname.startsWith('/api/')) {
      const known = ['/api/health', '/api/visitors', '/api/me', '/api/visits', '/api/reads', '/api/guestbook'];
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
