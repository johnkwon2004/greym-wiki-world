// /api 호출. 방문자 토큰은 브라우저에만 보관(서버엔 해시만 저장)
const TOKEN_KEY = 'greym.token.v1';
const NICK_KEY = 'greym.nick.v1';

export class ApiError extends Error {
  status: number;
  constructor(msg: string, status: number) { super(msg); this.status = status; }
}

export const session = {
  get token() { return localStorage.getItem(TOKEN_KEY); },
  get nickname() { return localStorage.getItem(NICK_KEY); },
  set(token: string, nick: string) { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(NICK_KEY, nick); },
  clear() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(NICK_KEY); },
};

async function call<T>(method: string, path: string, body?: unknown, retries = 2): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (session.token) headers.authorization = `Bearer ${session.token}`;
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) session.clear();
        throw new ApiError(data.error ?? '요청을 처리하지 못했어요', res.status);
      }
      return data as T;
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) throw e;
      if (i >= retries) throw e instanceof ApiError ? e : new ApiError('인터넷 연결을 확인해 주세요', 0);
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
}

export interface ProgressDto { reads: string[]; stamps: string[]; completedAt: string | null }
export interface Me extends ProgressDto { nickname: string; since: string; visits: Record<string, number> }

export interface GbEntry { id: string; nickname: string; message: string; createdAt: string }

export const api = {
  createVisitor: (nickname: string) => call<Me & { token: string }>('POST', '/api/visitors', { nickname }),
  me: () => call<Me>('GET', '/api/me'),
  visit: (room: string) => call<{ counted: boolean }>('POST', '/api/visits', { room }),
  guestbook: () => call<{ entries: GbEntry[] }>('GET', '/api/guestbook'),
  writeGuestbook: (message: string) => call<{ entry: GbEntry; left: number }>('POST', '/api/guestbook', { message }, 0),
  read: (docId: string) => call<ProgressDto & { newStamp: string | null }>('POST', '/api/reads', { docId }),
};
