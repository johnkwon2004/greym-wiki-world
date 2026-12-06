import type { Env } from './index';

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export async function handleApi(req: Request, env: Env, url: URL, _ctx: ExecutionContext): Promise<Response> {
  const route = `${req.method} ${url.pathname}`;
  if (route === 'GET /api/health') return json({ ok: true, db: false });
  return json({ error: '없는 주소예요' }, 404);
}
