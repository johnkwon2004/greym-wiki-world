// 사옥 배치(코드). 방 이름·색·소개 같은 글은 content/rooms.yaml 에 있다.
export const ROOM_IDS = ['branding', 'design', 'marketing', 'content-video', 'seo-aeo-geo'] as const;
export type RoomId = (typeof ROOM_IDS)[number];
export type AreaId = RoomId | 'lobby';

export const WALL_H = 4.2;
export const WALL_T = 0.3;
export const DOOR_W = 2.0;
export const DOOR_H = 2.7;

export type V2 = [number, number];

/** 방의 로컬 좌표: u = 문 벽을 따라, v = 문 벽에서 방 안쪽으로. */
export interface RoomFrame {
  id: RoomId;
  doorMid: V2;   // 문 벽의 가운데(= 문 위치)
  n: V2;         // 로비 → 방 안쪽 방향
  W: number;     // 문 벽 길이
  D: number;     // 방 깊이
  min: V2; max: V2;
}

export const ROOMS: RoomFrame[] = [
  { id: 'branding', doorMid: [-10, -6], n: [-1, 0], W: 12, D: 14, min: [-24, -12], max: [-10, 0] },
  { id: 'marketing', doorMid: [-10, 6], n: [-1, 0], W: 12, D: 14, min: [-24, 0], max: [-10, 12] },
  { id: 'design', doorMid: [10, -6], n: [1, 0], W: 12, D: 14, min: [10, -12], max: [24, 0] },
  { id: 'content-video', doorMid: [10, 6], n: [1, 0], W: 12, D: 14, min: [10, 0], max: [24, 12] },
  { id: 'seo-aeo-geo', doorMid: [0, -12], n: [0, -1], W: 14, D: 12, min: [-7, -24], max: [7, -12] },
];
export const LOBBY = { min: [-10, -12] as V2, max: [10, 12] as V2 };
export const START = { x: 0, z: 9.5, yaw: 0 };

/** u 방향 단위벡터 */
export function tangent(r: RoomFrame): V2 { return [-r.n[1], r.n[0]]; }
export function toWorld(r: RoomFrame, u: number, v: number): V2 {
  const t = tangent(r);
  return [r.doorMid[0] + t[0] * u + r.n[0] * v, r.doorMid[1] + t[1] * u + r.n[1] * v];
}
/** 로컬 방향(du,dv)을 월드 각도(y축 회전, +z를 0으로)로 */
export function yawOf(r: RoomFrame, du: number, dv: number): number {
  const t = tangent(r);
  const x = t[0] * du + r.n[0] * dv, z = t[1] * du + r.n[1] * dv;
  return Math.atan2(x, z);
}

export type Display = 'frame' | 'shelf' | 'desk';
export interface Slot { type: Display; u: number; v: number; face: V2 /* 바라보는 로컬 방향 */ }

/** 방마다 전시 자리. 순서대로 채운다. */
export function roomSlots(r: RoomFrame): Slot[] {
  const slots: Slot[] = [];
  const frames: Slot[] = [];
  const nF = Math.floor((r.W - 2.4) / 2.4) + 1;
  for (let i = 0; i < nF; i++) frames.push({ type: 'frame', u: (i - (nF - 1) / 2) * 2.4, v: r.D - WALL_T / 2, face: [0, -1] });
  frames.sort((a, b) => Math.abs(a.u) - Math.abs(b.u) || a.u - b.u);
  const shelves: Slot[] = [];
  for (let v = 2.5; v <= r.D - 2.4; v += 2.4) {
    shelves.push({ type: 'shelf', u: -r.W / 2 + WALL_T / 2, v, face: [1, 0] });
    shelves.push({ type: 'shelf', u: r.W / 2 - WALL_T / 2, v, face: [-1, 0] });
  }
  shelves.sort((a, b) => b.v - a.v);
  const desks: Slot[] = [];
  for (let v = r.D - 4; v >= 3.5; v -= 2.6) {
    desks.push({ type: 'desk', u: -2.7, v, face: [1, 0] });
    desks.push({ type: 'desk', u: 2.7, v, face: [-1, 0] });
  }
  slots.push(...frames, ...shelves, ...desks);
  return slots;
}

export function areaAt(x: number, z: number): AreaId | null {
  if (x > LOBBY.min[0] && x < LOBBY.max[0] && z > LOBBY.min[1] && z < LOBBY.max[1]) return 'lobby';
  for (const r of ROOMS) if (x > r.min[0] && x < r.max[0] && z > r.min[1] && z < r.max[1]) return r.id;
  return null;
}
