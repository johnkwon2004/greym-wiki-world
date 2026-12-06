import * as THREE from 'three/webgpu';
import { ROOMS, toWorld, yawOf } from '../../shared/layout';
import type { RoomFrame } from '../../shared/layout';
import { fixedBox, sensorBall } from '../core/physics';
import type { World } from '../core/physics';
import { canvasTexture, wrap, FONT } from './textures';
import { wiki, roomMeta } from '../wiki';
import type { WikiDoc } from '../wiki';
import type { Interactable } from './building';

const wood = new THREE.MeshStandardMaterial({ color: '#7a5636', roughness: 0.55 });
const oak = new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.5 });
const metal = new THREE.MeshStandardMaterial({ color: '#2f2b28', roughness: 0.35, metalness: 0.7 });
const paper = new THREE.MeshStandardMaterial({ color: '#f7f2ea', roughness: 0.9 });

function posterTexture(doc: WikiDoc, color: string, w: number, h: number) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#fbf8f3'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, 0, w, h * 0.06);
    const pad = w * 0.08;
    g.fillStyle = '#8a7a68'; g.font = `600 ${w * 0.04}px ${FONT}`;
    g.fillText(roomMeta(doc.room).name + (doc.core ? '  ·  핵심 문서' : ''), pad, h * 0.17);
    g.fillStyle = '#2b2622'; g.font = `800 ${w * 0.085}px ${FONT}`;
    const tl = wrap(g, doc.title, w - pad * 2, 3);
    tl.forEach((l, i) => g.fillText(l, pad, h * 0.3 + i * w * 0.105));
    g.fillStyle = '#5a5048'; g.font = `500 ${w * 0.042}px ${FONT}`;
    const sy = h * 0.3 + tl.length * w * 0.105 + w * 0.04;
    wrap(g, doc.summary, w - pad * 2, 4).forEach((l, i) => g.fillText(l, pad, sy + i * w * 0.06));
    g.fillStyle = color; g.font = `600 ${w * 0.036}px ${FONT}`;
    g.fillText(doc.tags.slice(0, 3).map((t) => '#' + t).join('  '), pad, h - pad * 0.9);
  });
}

function plateTexture(doc: WikiDoc, color: string) {
  return canvasTexture(900, 300, (g) => {
    g.fillStyle = '#fbf8f3'; g.fillRect(0, 0, 900, 300);
    g.fillStyle = color; g.fillRect(0, 0, 16, 300);
    g.fillStyle = '#2b2622'; g.font = `800 64px ${FONT}`;
    wrap(g, doc.title, 820, 2).forEach((l, i, a) => g.fillText(l, 52, (a.length === 1 ? 150 : 110) + i * 80));
    if (doc.core) { g.fillStyle = color; g.font = `700 34px ${FONT}`; g.fillText('핵심 문서', 52, 270); }
  });
}

export interface Exhibits {
  group: THREE.Group;
  markRead: (id: string) => void;
  positions: Map<string, THREE.Vector3>; // 문서 → 안내선 목적지(전시물 앞)
}

export function buildExhibits(world: World, inter: Map<number, Interactable>): Exhibits {
  const group = new THREE.Group();
  const markers = new Map<string, THREE.Mesh>();
  const positions = new Map<string, THREE.Vector3>();

  for (const doc of wiki.docs) {
    if (!doc.slot) continue;
    const r = ROOMS.find((x) => x.id === doc.room) as RoomFrame;
    const color = roomMeta(doc.room).color;
    const { type, u, v, face } = doc.slot;
    const yaw = yawOf(r, face[0], face[1]);
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)]; // 바라보는 방향(월드)
    const [sx, sz] = toWorld(r, u, v);
    const g = new THREE.Group();
    g.rotation.y = yaw;
    let standDist = 1.2;

    if (type === 'frame') {
      g.position.set(sx + fx * 0.06, 0, sz + fz * 0.06);
      const tex = posterTexture(doc, color, 760, 560);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.56, 0.06), wood);
      frame.position.set(0, 1.75, 0); frame.castShadow = true;
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.44), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
      art.position.set(0, 1.75, 0.032);
      g.add(frame, art);
      // 액자 위 작은 조명
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.3, 12), metal);
      lamp.rotation.x = Math.PI / 2.6; lamp.position.set(0, 2.72, 0.18);
      g.add(lamp);
      fixedBox(world, sx + fx * 0.06, 1.75, sz + fz * 0.06, 1.04, 0.78, 0.05, yaw);
      standDist = 1.5;
    } else if (type === 'shelf') {
      g.position.set(sx + fx * 0.24, 0, sz + fz * 0.24);
      const W = 1.8, H = 2.1, D = 0.42;
      const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = oak) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b);
      };
      add(0.04, H, D, -W / 2, H / 2, 0); add(0.04, H, D, W / 2, H / 2, 0); add(W, 0.04, D, 0, H, 0); add(W, 0.03, D - 0.02, 0, 0.02, -0.01, wood);
      add(W, H, 0.02, 0, H / 2, -D / 2 + 0.01, wood);
      const levels = [0.08, 0.6, 1.62];
      for (const y of [0.55, 1.07, 1.57]) add(W - 0.04, 0.03, D - 0.02, 0, y, 0);
      // 책(인스턴스 하나로)
      const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 60);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
      const palette = [color, '#efe5d6', '#2b2622', '#b08a64', '#ffffff', new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.5).getStyle()];
      let n = 0, seed = doc.id.length * 17;
      const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (const base of levels) {
        let x = -W / 2 + 0.06;
        while (x < W / 2 - 0.1 && n < 60) {
          const bw = 0.03 + rnd() * 0.04, bh = 0.3 + rnd() * 0.14;
          s.set(bw, bh, 0.24 + rnd() * 0.08);
          p.set(x + bw / 2, base + bh / 2 + 0.02, 0.02);
          q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), rnd() > 0.92 ? 0.15 : 0);
          books.setMatrixAt(n, m.compose(p, q, s));
          books.setColorAt(n, new THREE.Color(palette[Math.floor(rnd() * palette.length)]));
          n++; x += bw + 0.005;
        }
      }
      books.count = n;
      books.castShadow = true;
      g.add(books);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshStandardMaterial({ map: plateTexture(doc, color), roughness: 0.8 }));
      plate.position.set(0, 1.3, D / 2 + 0.01);
      g.add(plate);
      fixedBox(world, sx + fx * 0.24, H / 2, sz + fz * 0.24, W / 2, H / 2, D / 2 + 0.02, yaw);
      standDist = 1.3;
    } else {
      // 작업대: 긴 변이 방 깊이 방향, 사람은 가운데 통로 쪽에서 읽음
      g.position.set(sx, 0, sz);
      const add = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b); return b;
      };
      add(1.8, 0.05, 0.9, 0, 0.82, 0, oak);
      for (const [x, z] of [[-0.82, -0.38], [0.82, -0.38], [-0.82, 0.38], [0.82, 0.38]]) add(0.05, 0.8, 0.05, x, 0.4, z, metal);
      const tex = posterTexture(doc, color, 720, 500);
      const board = add(1.05, 0.73, 0.03, 0, 1.12, -0.12, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      board.rotation.x = -0.6;
      const stand = add(0.06, 0.3, 0.06, 0, 0.98, -0.25, metal);
      stand.rotation.x = 0.3;
      add(0.32, 0.02, 0.24, -0.6, 0.855, 0.15, paper).rotation.y = 0.2;
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      mug.position.set(0.65, 0.9, 0.2); g.add(mug);
      fixedBox(world, sx, 0.55, sz, 0.92, 0.55, 0.48, yaw);
      standDist = 1.25;
    }
    group.add(g);

    // 바닥 표시(읽으면 채워짐)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    ring.rotation.x = -Math.PI / 2;
    const gx = sx + fx * (standDist + (type === 'frame' ? 0.06 : type === 'shelf' ? 0.24 : 0) - 0.15), gz = sz + fz * (standDist + (type === 'frame' ? 0.06 : type === 'shelf' ? 0.24 : 0) - 0.15);
    ring.position.set(gx, 0.012, gz);
    group.add(ring);
    markers.set(doc.id, ring);
    positions.set(doc.id, new THREE.Vector3(gx, 0, gz));

    // 읽기 감지 구역(센서)
    const sensor = sensorBall(world, gx, 0.9, gz, 1.5);
    inter.set(sensor.handle, { kind: 'doc', id: doc.id, label: doc.title, pos: new THREE.Vector3(gx - fx * 0.6, 1.4, gz - fz * 0.6) });
  }

  const markRead = (id: string) => {
    const ring = markers.get(id);
    if (!ring || ring.userData.read) return;
    ring.userData.read = true;
    ring.geometry.dispose();
    ring.geometry = new THREE.CircleGeometry(0.34, 40);
  };

  return { group, markRead, positions };
}
