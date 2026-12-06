// 입력 검사 도구
export class BadRequest extends Error { status = 400; }
export class TooMany extends Error { status = 429; }
export class Unauthorized extends Error { status = 401; }

const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|kr|io|co|me|xyz|shop|link|ly)\b)/i;
// 간단한 욕설·비하어 목록(변형까지 완벽히 막지는 못함)
const BAD = ['씨발', '시발', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '좆', '개새', '새끼', '지랄', '꺼져', '닥쳐', 'fuck', 'shit', 'bitch', '썅', '느금', '애미', '애비'];

export function cleanText(v: unknown, field: string, min: number, max: number, multiline = false): string {
  if (typeof v !== 'string') throw new BadRequest(`${field}을(를) 글자로 보내 주세요`);
  let s = v.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\p{Cf}/gu, '').replace(/\p{Cc}/gu, (c) => (c === '\n' ? '\n' : c === '\t' ? ' ' : ''));
  s = multiline ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim();
  const len = [...s].length;
  if (len < min) throw new BadRequest(`${field}은(는) ${min}자 이상 써 주세요`);
  if (len > max) throw new BadRequest(`${field}은(는) ${max}자까지 쓸 수 있어요`);
  if (LINK.test(s)) throw new BadRequest(`${field}에 링크(주소)는 넣을 수 없어요`);
  const flat = s.toLowerCase().replace(/[\s.\-_*~!@#^]/g, '');
  if (BAD.some((w) => flat.includes(w))) throw new BadRequest(`${field}에 쓸 수 없는 낱말이 있어요`);
  return s;
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) throw new BadRequest('JSON으로 보내 주세요');
  const text = await req.text();
  if (text.length > 4096) throw new BadRequest('보낸 내용이 너무 길어요');
  let v: unknown;
  try { v = JSON.parse(text); } catch { throw new BadRequest('JSON 형식이 올바르지 않아요'); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new BadRequest('JSON 객체로 보내 주세요');
  return v as Record<string, unknown>;
}

export async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
