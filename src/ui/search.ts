import { wiki, roomMeta } from '../wiki';
import type { WikiDoc } from '../wiki';
import { openOverlay, closeOverlay, panel, h, esc } from './overlay';

/** 브라우저 안 검색: 제목 > 태그 > 요약 > 본문 순으로 점수 */
export function search(q: string): WikiDoc[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const scored = wiki.docs.map((d) => {
    let score = 0;
    const title = d.title.toLowerCase(), tags = d.tags.join(' ').toLowerCase(), sum = d.summary.toLowerCase(), text = d.text.toLowerCase(), room = roomMeta(d.room).name.toLowerCase();
    for (const t of terms) {
      let s = 0;
      if (title.includes(t)) s += 6;
      if (tags.includes(t)) s += 4;
      if (room.includes(t)) s += 3;
      if (sum.includes(t)) s += 2;
      if (text.includes(t)) s += 1;
      if (!s) return { d, score: 0 };
      score += s;
    }
    return { d, score };
  });
  return scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.d);
}

function mark(text: string, q: string) {
  let out = esc(text);
  for (const t of q.split(/\s+/).filter(Boolean)) out = out.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`);
  return out;
}

export function openSearch(onPick: (id: string) => void, initial = '') {
  const body = h(`<div>
    <input class="search-input" type="search" placeholder="키워드 입력 (예: 브랜드, AEO, 숏폼, 자막)" aria-label="위키 검색" autofocus enterkeyhint="search" />
    <div class="results" role="list"></div>
  </div>`);
  const input = body.querySelector('input') as HTMLInputElement;
  const list = body.querySelector('.results')!;
  const tags = [...new Set(wiki.docs.flatMap((d) => d.tags))].slice(0, 12);
  const render = () => {
    const q = input.value.trim();
    if (!q) {
      list.innerHTML = `<p class="muted">자주 찾는 태그</p><div class="tags doc" style="display:flex;flex-wrap:wrap;gap:6px">${tags.map((t) => `<button class="btn light" type="button" data-tag="${esc(t)}" style="padding:7px 12px;font-size:14px">#${esc(t)}</button>`).join('')}</div>`;
      list.querySelectorAll<HTMLButtonElement>('[data-tag]').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.tag!; render(); }));
      return;
    }
    const res = search(q);
    list.innerHTML = res.length ? '' : `<p class="muted">'${esc(q)}'에 맞는 문서가 없어요. 다른 낱말로 찾아보세요.</p>`;
    for (const d of res.slice(0, 12)) {
      const m = roomMeta(d.room);
      const b = h(`<button class="result" type="button" role="listitem"><span class="room-tag"><i style="background:${m.color}"></i>${esc(m.name)}</span><br><b>${mark(d.title, q)}</b><p>${mark(d.summary, q)}</p></button>`);
      b.addEventListener('click', () => { closeOverlay(); onPick(d.id); });
      list.append(b);
    }
  };
  input.value = initial;
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const first = list.querySelector<HTMLButtonElement>('.result'); first?.click(); } });
  render();
  openOverlay(panel('검색 키오스크', '<span class="room-tag">문서를 고르면 안내선을 그려 드려요</span>', body));
  setTimeout(() => input.focus(), 30);
}
