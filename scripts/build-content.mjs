// content/wiki/<방>/*.md 를 읽어 generated/wiki.json(화면용)과 generated/rules.json(서버 도장 판정용)을 만든다.
// 문서를 추가하고 다시 빌드하면 방의 빈 전시 자리에 자동으로 배치된다.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { Marked } from 'marked';
import { ROOM_IDS, ROOMS, roomSlots } from '../shared/layout.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wikiDir = path.join(root, 'content', 'wiki');
const outDir = path.join(root, 'generated');
const errors = [];
const warnings = [];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const marked = new Marked({
  gfm: true,
  renderer: {
    html(token) { return esc(token.text); }, // 문서 안의 HTML은 글자로만 보여 줌
    link(token) {
      const href = String(token.href || '');
      const text = this.parser.parseInline(token.tokens);
      if (!/^(https?:|mailto:|#)/i.test(href)) return text;
      const ext = /^https?:/i.test(href);
      return `<a href="${esc(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
    },
    image(token) { return esc(token.text || ''); }, // 이미지 업로드 모듈이 꺼져 있으므로 대체 글자만
  },
});

function plain(md) {
  return md.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`~\-|[\]()!]/g, ' ').replace(/\s+/g, ' ').trim();
}

function splitFrontmatter(src, file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) { errors.push(`${file}: 맨 위에 --- 로 감싼 frontmatter가 없어요`); return null; }
  try { return { data: parseYaml(m[1]) ?? {}, body: m[2] }; }
  catch (e) { errors.push(`${file}: frontmatter 형식 오류 (${e.message.split('\n')[0]})`); return null; }
}

const roomsMeta = parseYaml(await readFile(path.join(root, 'content', 'rooms.yaml'), 'utf8'));
for (const id of ['lobby', ...ROOM_IDS]) {
  const r = roomsMeta?.[id];
  if (!r?.name || !r?.intro || !/^#[0-9a-fA-F]{6}$/.test(r?.color ?? '')) errors.push(`content/rooms.yaml: '${id}'에 name·intro·color(#RRGGBB)가 필요해요`);
}

const docs = [];
const ids = new Set();
for (const room of ROOM_IDS) {
  const dir = path.join(wikiDir, room);
  if (!existsSync(dir)) continue;
  const files = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  for (const f of files) {
    const rel = `content/wiki/${room}/${f}`;
    const id = f.replace(/\.md$/, '');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) { errors.push(`${rel}: 파일 이름은 영문 소문자·숫자·하이픈만 (예: brand-voice.md)`); continue; }
    if (ids.has(id)) { errors.push(`${rel}: 같은 파일 이름이 다른 방에도 있어요 (${id})`); continue; }
    ids.add(id);
    const fm = splitFrontmatter(await readFile(path.join(dir, f), 'utf8'), rel);
    if (!fm) continue;
    const d = fm.data;
    const bad = (msg) => errors.push(`${rel}: ${msg}`);
    if (typeof d.title !== 'string' || !d.title.trim()) bad('title(제목)이 필요해요');
    else if (d.title.length > 60) bad('title은 60자 이내');
    if (d.room !== room) bad(`room은 폴더 이름과 같아야 해요 ('${room}')`);
    if (typeof d.summary !== 'string' || !d.summary.trim()) bad('summary(요약)가 필요해요');
    else if (d.summary.length > 200) bad('summary는 200자 이내');
    const tags = d.tags ?? [];
    if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) bad('tags는 [태그1, 태그2] 형식');
    const related = d.related ?? [];
    if (!Array.isArray(related) || related.some((t) => typeof t !== 'string')) bad('related는 [파일이름1, 파일이름2] 형식');
    if (d.core !== undefined && typeof d.core !== 'boolean') bad('core는 true 또는 false');
    if (d.display !== undefined && !['frame', 'shelf', 'desk'].includes(d.display)) bad('display는 frame·shelf·desk 중 하나');
    if (d.order !== undefined && typeof d.order !== 'number') bad('order는 숫자');
    const body = fm.body.trim();
    if (!body) bad('본문이 비어 있어요');
    docs.push({
      id, room, file: rel,
      title: String(d.title ?? '').trim(), summary: String(d.summary ?? '').trim(),
      tags: Array.isArray(tags) ? tags : [], related: Array.isArray(related) ? related : [],
      core: d.core === true, display: d.display, order: typeof d.order === 'number' ? d.order : 999,
      html: marked.parse(body), text: plain(body).slice(0, 4000),
    });
  }
}
for (const d of docs) for (const r of d.related) if (!ids.has(r)) errors.push(`${d.file}: related의 '${r}' 문서가 없어요`);

// 자동 배치 + 핵심 문서
const cycle = ['frame', 'shelf', 'desk'];
const rooms = [];
for (const r of ROOMS) {
  const list = docs.filter((d) => d.room === r.id).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const slots = roomSlots(r).map((s) => ({ ...s, used: false }));
  if (list.length > slots.length) errors.push(`${r.id}: 문서가 ${list.length}개라 자리가 모자라요 (이 방은 최대 ${slots.length}개)`);
  list.forEach((d, i) => {
    const pref = d.display ?? cycle[i % 3];
    const s = slots.find((x) => !x.used && x.type === pref) ?? slots.find((x) => !x.used);
    if (!s) return;
    s.used = true;
    d.slot = { type: s.type, u: s.u, v: s.v, face: s.face };
  });
  let core = list.filter((d) => d.core).map((d) => d.id);
  if (core.length === 0) core = list.slice(0, 3).map((d) => d.id);
  else if (core.length !== 3 && list.length >= 3) errors.push(`${r.id}: core: true 문서는 3개여야 해요 (지금 ${core.length}개)`);
  if (list.length > 0 && list.length < 3) warnings.push(`${r.id}: 문서가 ${list.length}개뿐이라 이 문서들을 모두 읽으면 도장`);
  for (const d of list) d.core = core.includes(d.id);
  rooms.push({ id: r.id, ...roomsMeta[r.id], core });
}

if (errors.length) {
  console.error('\n위키 문서에 고칠 점이 있어요:\n' + errors.map((e) => ' - ' + e).join('\n') + '\n');
  process.exit(1);
}
for (const w of warnings) console.warn(' ! ' + w);

await mkdir(outDir, { recursive: true });
const wiki = {
  lobby: roomsMeta.lobby,
  rooms,
  docs: docs.map(({ file, order, display, ...d }) => d),
};
await writeFile(path.join(outDir, 'wiki.json'), JSON.stringify(wiki));
const rules = {
  rooms: Object.fromEntries(rooms.map((r) => [r.id, r.core])),
  docs: Object.fromEntries(docs.map((d) => [d.id, d.room])),
};
await writeFile(path.join(outDir, 'rules.json'), JSON.stringify(rules));
console.log(`위키 문서 ${docs.length}개 → ${rooms.map((r) => `${r.id} ${docs.filter((d) => d.room === r.id).length}`).join(', ')}`);
