import { docById, roomMeta } from '../wiki';
import { openOverlay, panel, h, esc } from './overlay';

const READ_SECONDS = 8;

export interface DocPanelHooks {
  isRead: (id: string) => boolean;
  onRead: (id: string) => void;
  onGuide: (id: string) => void;
}

/** 위키 문서 패널: 끝까지 스크롤하거나 8초 이상 보면 '읽음' */
export function openDoc(id: string, hooks: DocPanelHooks) {
  const d = docById.get(id);
  if (!d) return;
  const m = roomMeta(d.room);
  const sub = `<span class="room-tag"><i style="background:${m.color}"></i>${esc(m.name)}</span>${d.core ? '<span class="core-tag">핵심 문서</span>' : ''}`;
  const body = h(`<article class="doc">
    <p class="summary">${esc(d.summary)}</p>
    <div class="content">${d.html}</div>
    <div class="tags">${d.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</div>
    <div class="read-state"><span class="lbl"></span><div class="meter"><i></i></div></div>
    ${d.related.length ? `<div class="related"><h3>관련 문서</h3>${d.related.map((r) => {
      const rd = docById.get(r);
      return rd ? `<button type="button" data-id="${rd.id}"><span>${esc(rd.title)}</span><small>${esc(roomMeta(rd.room).name)} · 길 안내</small></button>` : '';
    }).join('')}</div>` : ''}
  </article>`);
  const p = panel(d.title, sub, body);
  const scroller = p.querySelector('.body') as HTMLElement;
  const lbl = body.querySelector('.read-state .lbl')!;
  const bar = body.querySelector('.read-state .meter i') as HTMLElement;
  let done = hooks.isRead(id);
  let t = 0;
  const render = () => {
    lbl.textContent = done ? '읽음 ✓' : d.core ? '읽는 중 · 핵심 문서' : '읽는 중';
    bar.style.width = `${done ? 100 : Math.min(100, (t / READ_SECONDS) * 100)}%`;
  };
  const finish = () => { if (done) return; done = true; render(); hooks.onRead(id); };
  render();
  const timer = setInterval(() => { if (document.hidden) return; t += 0.5; render(); if (t >= READ_SECONDS) finish(); }, 500);
  const checkEnd = () => { if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 24 && scroller.scrollHeight > scroller.clientHeight + 40) finish(); };
  scroller.addEventListener('scroll', checkEnd, { passive: true });
  body.querySelectorAll<HTMLButtonElement>('.related button').forEach((b) => b.addEventListener('click', () => hooks.onGuide(b.dataset.id!)));
  openOverlay(p, () => clearInterval(timer));
}
