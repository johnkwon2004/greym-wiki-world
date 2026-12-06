import * as THREE from 'three/webgpu';
import { ROOMS, areaAt } from '../../shared/layout';
import type { RoomId } from '../../shared/layout';

// 로비 장애물(안내선이 피해 가도록): [minX, minZ, maxX, maxZ]
const OBST: [number, number, number, number][] = [
  [-3.4, 4.9, -2.2, 6.0], [1.7, 5.0, 3.9, 5.8], // 키오스크, 방명록
  [-7.1, -1.4, -6.1, 1.4], [6.1, -1.4, 7.1, 1.4], // 벤치
];
const HUB = new THREE.Vector2(0, -1);

function segHits(a: THREE.Vector2, b: THREE.Vector2) {
  for (const [x0, z0, x1, z1] of OBST) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, x = a.x + (b.x - a.x) * t, z = a.y + (b.y - a.y) * t;
      if (x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3) return true;
    }
  }
  return false;
}

const room = (id: RoomId) => ROOMS.find((r) => r.id === id)!;
const lobbyPt = (id: RoomId) => { const r = room(id); return new THREE.Vector2(r.doorMid[0] - r.n[0] * 1.6, r.doorMid[1] - r.n[1] * 1.6); };
const insidePt = (id: RoomId) => { const r = room(id); return new THREE.Vector2(r.doorMid[0] + r.n[0] * 1.6, r.doorMid[1] + r.n[1] * 1.6); };

/** 현재 위치 → (방 문) → 로비 → (목표 방 문) → 목표 */
export function planPath(from: THREE.Vector3, to: THREE.Vector3, toRoom: RoomId): THREE.Vector2[] {
  const a = new THREE.Vector2(from.x, from.z);
  const pts = [a];
  const fromArea = areaAt(from.x, from.z) ?? 'lobby';
  if (fromArea === toRoom) { pts.push(new THREE.Vector2(to.x, to.z)); return pts; }
  if (fromArea !== 'lobby') { pts.push(insidePt(fromArea), lobbyPt(fromArea)); }
  const last = pts[pts.length - 1];
  const entry = lobbyPt(toRoom);
  if (segHits(last, entry)) pts.push(HUB.clone());
  pts.push(entry, insidePt(toRoom), new THREE.Vector2(to.x, to.z));
  return pts;
}

/** 바닥에 그리는 빛나는 안내선 + 흐르는 화살표 + 목적지 빛기둥 */
export class GuideLine {
  group = new THREE.Group();
  target: THREE.Vector3 | null = null;
  targetId: string | null = null;
  private strip: THREE.Mesh | null = null;
  private arrows: THREE.InstancedMesh;
  private beacon: THREE.Mesh;
  private path: THREE.Vector2[] = [];
  private len = 0;
  private t = 0;
  private stripMat = new THREE.MeshBasicMaterial({ color: '#f5b335', transparent: true, opacity: 0.8, depthWrite: false });

  constructor() {
    const s = new THREE.Shape();
    s.moveTo(0, 0.16); s.lineTo(0.16, -0.06); s.lineTo(0.06, -0.06); s.lineTo(0, 0.04); s.lineTo(-0.06, -0.06); s.lineTo(-0.16, -0.06); s.closePath();
    const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
    this.arrows = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#fff4d6' }), 120);
    this.arrows.frustumCulled = false;
    this.arrows.count = 0;
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 3.6, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#f2b544', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    this.beacon.visible = false;
    this.group.add(this.arrows, this.beacon);
  }

  set(path: THREE.Vector2[], target: THREE.Vector3, id: string) {
    this.clear();
    this.path = path; this.target = target; this.targetId = id;
    const pos: number[] = [], idx: number[] = [];
    const w = 0.17;
    this.len = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const d = b.clone().sub(a); const L = d.length(); if (L < 1e-3) continue;
      this.len += L;
      const nx = (-d.y / L) * w, nz = (d.x / L) * w;
      const base = pos.length / 3;
      pos.push(a.x + nx, 0.025, a.y + nz, a.x - nx, 0.025, a.y - nz, b.x + nx, 0.025, b.y + nz, b.x - nx, 0.025, b.y - nz);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    this.strip = new THREE.Mesh(geo, this.stripMat);
    this.strip.renderOrder = 2;
    this.group.add(this.strip);
    this.beacon.position.set(target.x, 1.8, target.z);
    this.beacon.visible = true;
  }

  clear() {
    if (this.strip) { this.strip.geometry.dispose(); this.group.remove(this.strip); this.strip = null; }
    this.arrows.count = 0; this.beacon.visible = false; this.target = null; this.targetId = null;
  }

  update(dt: number) {
    if (!this.target) return;
    this.t = (this.t + dt * 1.4) % 0.9;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    let n = 0, acc = 0;
    for (let i = 0; i < this.path.length - 1 && n < 120; i++) {
      const a = this.path[i], b = this.path[i + 1];
      const L = a.distanceTo(b); if (L < 1e-3) continue;
      const yaw = Math.atan2(b.x - a.x, b.y - a.y);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + Math.PI);
      let d = (0.9 - ((acc - this.t) % 0.9 + 0.9) % 0.9) % 0.9;
      for (; d < L && n < 120; d += 0.9) {
        p.set(a.x + ((b.x - a.x) * d) / L, 0.03, a.y + ((b.y - a.y) * d) / L);
        this.arrows.setMatrixAt(n++, m.compose(p, q, s));
      }
      acc += L;
    }
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
    (this.beacon.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(performance.now() / 300) * 0.06;
  }

  get remaining() { return this.len; }
}
