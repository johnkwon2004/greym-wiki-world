import { wiki } from '../wiki';
import type { Progress } from '../progress';
import { openOverlay, panel, h, esc } from './overlay';
import { FONT } from '../world/textures';

function drawPass(c: HTMLCanvasElement, nick: string, p: Progress) {
  const W = 1200, H = 720;
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#2b2622'); grad.addColorStop(1, '#4a3d33');
  g.fillStyle = grad; g.beginPath(); g.roundRect(0, 0, W, H, 40); g.fill();
  g.fillStyle = '#f4ede4';
  g.font = `800 34px ${FONT}`; g.fillText('GREYM STUDIO', 70, 100);
  g.font = `800 84px ${FONT}`; g.fillText('그레이엠 패스', 70, 205);
  g.fillStyle = '#d8cbbb'; g.font = `500 32px ${FONT}`;
  const date = p.completedAt ? new Date(p.completedAt).toLocaleDateString('ko-KR') : '';
  g.fillText(`${nick} · ${date} 완성`, 72, 262);
  wiki.rooms.forEach((r, i) => {
    const x = 160 + i * 220, y = 470;
    g.fillStyle = r.color; g.beginPath(); g.arc(x, y, 88, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 74, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#fff'; g.font = `700 28px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const name = r.name.replace(/방$/, '');
    const lines = name.includes('·') ? name.split(/(?<=·)(?=[^·]+$)/) : name.split('/').map((t, j, a) => (j < a.length - 1 ? t + '/' : t));
    lines.forEach((l, j) => g.fillText(l, x, y + (j - (lines.length - 1) / 2) * 34));
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  });
  g.fillStyle = '#d8cbbb'; g.font = `500 26px ${FONT}`;
  g.fillText('브랜딩 · 디자인 · 마케팅 · 콘텐츠/영상 · SEO·AEO·GEO 핵심 문서를 모두 읽었어요', 72, 650);
}

export function openPass(p: Progress, nick: string | null) {
  const body = h(`<div>
    <div class="stamps">${wiki.rooms.map((r) => `<div class="stamp ${p.stamps.has(r.id) ? 'on' : ''}" style="${p.stamps.has(r.id) ? `background:${r.color};border-color:${r.color}` : ''}">${esc(r.name)}</div>`).join('')}</div>
    <div class="room-progress">${wiki.rooms.map((r) => { const c = p.roomCount(r.id); return `<div><b>${esc(r.name)}</b><span class="meter"><i style="width:${c.total ? (c.read / c.total) * 100 : 0}%;background:${r.color}"></i></span><span>${c.read}/${c.total}</span></div>`; }).join('')}</div>
    <div class="pass-done" style="margin-top:18px"></div>
  </div>`);
  const done = body.querySelector('.pass-done')!;
  const n = p.stamps.size;
  openOverlay(panel(p.complete ? '그레이엠 패스 완성!' : `도장 ${n} / 5`, '<span class="room-tag">방마다 핵심 문서 3개를 읽으면 도장</span>', body));
  if (p.complete) {
    const c = document.createElement('canvas');
    c.id = 'pass-canvas';
    done.append(c);
    drawPass(c, nick ?? '손님', p);
    const a = h(`<a class="btn" download="greym-pass.png" style="display:inline-block;text-decoration:none">이미지로 저장</a>`) as HTMLAnchorElement;
    c.toBlob((b) => { if (b) a.href = URL.createObjectURL(b); });
    done.append(a);
  } else {
    done.innerHTML = `<p class="muted">${n === 0 ? '아직 도장이 없어요. 가까운 방부터 둘러보세요.' : `${5 - n}개 방이 남았어요.`} 지도(M)에서 안 읽은 문서를 확인할 수 있어요.</p>`;
  }
}
