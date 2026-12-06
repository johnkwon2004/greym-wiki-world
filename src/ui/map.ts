import { wiki, roomMeta } from '../wiki';
import type { Progress } from '../progress';
import { drawPlan, planTransform } from './mapdraw';
import type { AreaId } from '../../shared/layout';
import { openOverlay, panel, h, esc } from './overlay';

export interface MapState {
  player: { x: number; z: number; yaw: number };
  area: AreaId;
  target: { x: number; z: number } | null;
  docs: Map<string, { x: number; z: number }>;
  progress: Progress;
}

export function drawMarkers(g: CanvasRenderingContext2D, size: number, st: MapState, pad = 10, big = false) {
  const { toPx, s } = planTransform(size, pad);
  if (big) {
    for (const [id, p] of st.docs) {
      const [x, y] = toPx(p.x, p.z);
      g.beginPath(); g.arc(x, y, s * 0.42, 0, Math.PI * 2);
      g.fillStyle = st.progress.reads.has(id) ? '#2b2622' : '#fbf8f3'; g.fill();
      g.strokeStyle = '#2b2622'; g.lineWidth = 1.5; g.stroke();
    }
  }
  if (st.target) {
    const [x, y] = toPx(st.target.x, st.target.z);
    g.beginPath(); g.arc(x, y, Math.max(5, s * 0.8), 0, Math.PI * 2);
    g.fillStyle = '#f2b544'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  }
  const [px, py] = toPx(st.player.x, st.player.z);
  g.save(); g.translate(px, py); g.rotate(-st.player.yaw + Math.PI);
  const r = Math.max(6, s * 1.0);
  g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r * 0.9, r); g.lineTo(0, r * 0.45); g.lineTo(-r * 0.9, r); g.closePath();
  g.fillStyle = '#2b2622'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  g.restore();
}

export class MiniMap {
  canvas: HTMLCanvasElement;
  private t = 0;
  private base: HTMLCanvasElement;
  private lastArea: AreaId | null = null;
  constructor(root: HTMLElement, onClick: () => void) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'minimap';
    this.canvas.setAttribute('aria-label', '미니맵 (누르면 전체 지도)');
    root.append(this.canvas);
    this.canvas.addEventListener('click', onClick);
    this.base = document.createElement('canvas');
  }
  update(dt: number, st: MapState) {
    this.t += dt;
    if (this.t < 0.1) return;
    this.t = 0;
    const css = this.canvas.clientWidth || 168;
    const size = Math.round(css * Math.min(2, devicePixelRatio));
    if (this.canvas.width !== size || this.lastArea !== st.area) {
      this.canvas.width = this.canvas.height = size;
      this.base.width = this.base.height = size;
      drawPlan(this.base.getContext('2d')!, wiki, { size, pad: size * 0.05 }, st.area);
      this.lastArea = st.area;
    }
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, size, size);
    g.drawImage(this.base, 0, 0);
    drawMarkers(g, size, st, size * 0.05);
  }
}

export function openMap(st: MapState) {
  const body = h(`<div><div class="map-wrap"><canvas id="bigmap" width="1120" height="1120"></canvas></div><div class="legend"></div></div>`);
  const legend = body.querySelector('.legend')!;
  legend.innerHTML = `<span><i style="background:#2b2622;border-radius:50%"></i>읽은 문서</span><span><i style="background:#fbf8f3;border:1.5px solid #2b2622;border-radius:50%"></i>안 읽은 문서</span><span><i style="background:#f2b544;border-radius:50%"></i>안내 목적지</span>` +
    wiki.rooms.map((r) => { const c = st.progress.roomCount(r.id); return `<span><i style="background:${r.color}"></i>${esc(r.name)} ${c.read}/${c.total}${st.progress.stamps.has(r.id) ? ' ✓' : ''}</span>`; }).join('');
  openOverlay(panel('전체 지도', `<span class="room-tag">지금 위치 · ${esc(roomMeta(st.area).name)}</span>`, body));
  // 화면에 붙인 뒤에 그려야 글꼴이 적용됨(템플릿 안의 캔버스는 글꼴을 못 씀)
  const g = (body.querySelector('canvas') as HTMLCanvasElement).getContext('2d')!;
  drawPlan(g, wiki, { size: 1120, pad: 40, labels: true }, st.area);
  drawMarkers(g, 1120, st, 40, true);
}
