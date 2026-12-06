import { ROOMS, LOBBY } from '../../shared/layout';
import type { AreaId } from '../../shared/layout';
import type { WikiData } from '../wiki';
import { FONT } from '../world/textures';

// 지도 범위(월드 x: -24~24, z: -24~12)
const X0 = -25, X1 = 25, Z0 = -25, Z1 = 13;

export interface PlanView { size: number; pad?: number; labels?: boolean; noClear?: boolean }

export function planTransform(size: number, pad = 10) {
  const s = (size - pad * 2) / Math.max(X1 - X0, Z1 - Z0);
  const ox = pad + ((size - pad * 2) - (X1 - X0) * s) / 2;
  const oy = pad + ((size - pad * 2) - (Z1 - Z0) * s) / 2;
  return { s, toPx: (x: number, z: number): [number, number] => [ox + (x - X0) * s, oy + (z - Z0) * s] };
}

export function drawPlan(g: CanvasRenderingContext2D, wiki: WikiData, v: PlanView, highlight?: AreaId | null) {
  const { size } = v;
  const { s, toPx } = planTransform(size, v.pad);
  if (!v.noClear) g.clearRect(0, 0, size, size);
  const rect = (min: [number, number], max: [number, number], fill: string, stroke: string) => {
    const [x0, y0] = toPx(min[0], min[1]);
    const [x1, y1] = toPx(max[0], max[1]);
    g.fillStyle = fill; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = stroke; g.lineWidth = Math.max(1, s * 0.25); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  };
  rect(LOBBY.min, LOBBY.max, highlight === 'lobby' ? '#efe0c9' : '#f6efe4', '#8a7a68');
  for (const r of ROOMS) {
    const meta = wiki.rooms.find((m) => m.id === r.id)!;
    rect(r.min, r.max, meta.color + (highlight === r.id ? 'cc' : '66'), '#8a7a68');
    // 문
    const [dx, dy] = toPx(r.doorMid[0], r.doorMid[1]);
    g.fillStyle = '#fbf8f3';
    const w = s * 2, t = s * 0.6;
    if (r.n[0] !== 0) g.fillRect(dx - t / 2, dy - w / 2, t, w); else g.fillRect(dx - w / 2, dy - t / 2, w, t);
    if (v.labels) {
      const [cx, cy] = toPx((r.min[0] + r.max[0]) / 2, (r.min[1] + r.max[1]) / 2);
      g.fillStyle = '#2b2622';
      g.font = `700 ${Math.round(s * 1.25)}px ${FONT}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(meta.name, cx, cy);
    }
  }
  if (v.labels) {
    const [cx, cy] = toPx(0, 0);
    g.fillStyle = '#2b2622';
    g.font = `700 ${Math.round(s * 1.25)}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(wiki.lobby.name, cx, cy);
  }
}
