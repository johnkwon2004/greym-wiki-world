import * as THREE from 'three/webgpu';
import { ROOMS, LOBBY, WALL_H, WALL_T, DOOR_W, DOOR_H, toWorld, yawOf } from '../../shared/layout';
import type { AreaId, RoomFrame } from '../../shared/layout';
import { fixedBox, sensorBox } from '../core/physics';
import type { World, Collider } from '../core/physics';
import { canvasTexture, concreteTexture, woodTexture, wrap, FONT } from './textures';
import { wiki, roomMeta } from '../wiki';
import { drawPlan } from '../ui/mapdraw';

export interface Interactable {
  kind: 'doc' | 'kiosk' | 'guestbook' | 'stamps' | 'welcome';
  id?: string;
  label: string;
  pos: THREE.Vector3;
}

export interface Building {
  group: THREE.Group;
  areaSensors: Map<number, AreaId>;
  interactables: Map<number, Interactable>;
  sun: THREE.DirectionalLight;
  roomLights: THREE.PointLight[];
  stampBoard: { redraw: (stamps: Set<string>) => void };
}

const mats = {
  wall: new THREE.MeshStandardMaterial({ color: '#efe8de', roughness: 0.92 }),
  trimDark: new THREE.MeshStandardMaterial({ color: '#3b332c', roughness: 0.6 }),
  oak: new THREE.MeshStandardMaterial({ color: '#b98d5f', roughness: 0.55 }),
  oakDark: new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.55 }),
  ceiling: new THREE.MeshStandardMaterial({ color: '#efe9e1', roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: '#2f2b28', roughness: 0.35, metalness: 0.7 }),
  pot: new THREE.MeshStandardMaterial({ color: '#d9cfc2', roughness: 0.8 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#5d7f52', roughness: 0.75 }),
  fabric: new THREE.MeshStandardMaterial({ color: '#cbb59a', roughness: 0.95 }),
};

const tint = (hex: string, t: number, to = '#ffffff') => new THREE.Color(hex).lerp(new THREE.Color(to), t);

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, yaw = 0, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 축에 맞춘 벽 1개를 문 구멍만큼 나눠 만든다(화면 + 고정 콜라이더). */
function buildWall(world: World, group: THREE.Group, axis: 'x' | 'z', at: number, from: number, to: number, doors: number[] = []) {
  const cuts = [...doors].sort((a, b) => a - b);
  const pieces: [number, number][] = [];
  let start = from - WALL_T / 2;
  for (const c of cuts) {
    pieces.push([start, c - DOOR_W / 2]);
    start = c + DOOR_W / 2;
  }
  pieces.push([start, to + WALL_T / 2]);
  const place = (a: number, b: number, y0: number, y1: number) => {
    const len = b - a, mid = (a + b) / 2, h = y1 - y0, cy = (y0 + y1) / 2;
    if (len <= 0.01) return;
    const [x, z, w, d] = axis === 'x' ? [at, mid, WALL_T, len] : [mid, at, len, WALL_T];
    group.add(box(w, h, d, mats.wall, x, cy, z));
    fixedBox(world, x, cy, z, w / 2, h / 2, d / 2);
  };
  for (const [a, b] of pieces) place(a, b, 0, WALL_H);
  for (const c of cuts) place(c - DOOR_W / 2, c + DOOR_W / 2, DOOR_H, WALL_H);
}

function signTexture(name: string, color: string, sub?: string, w = 1024, h = 256) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#fbf8f3'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, 0, 18, h);
    g.fillStyle = '#2b2622';
    g.font = `800 ${sub ? 92 : 110}px ${FONT}`;
    g.textBaseline = 'middle';
    g.fillText(name, 64, sub ? h * 0.38 : h / 2);
    if (sub) {
      g.fillStyle = '#6b5f55';
      g.font = `500 44px ${FONT}`;
      g.fillText(wrap(g, sub, w - 100, 1)[0] ?? '', 66, h * 0.76);
    }
  });
}

function plane(w: number, h: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return m;
}

export function buildBuilding(world: World): Building {
  const group = new THREE.Group();
  const areaSensors = new Map<number, AreaId>();
  const interactables = new Map<number, Interactable>();
  const roomLights: THREE.PointLight[] = [];

  // ── 바닥 ──
  const wood = woodTexture();
  wood.repeat.set(5, 6);
  const lobbyFloor = plane(20, 24, new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 }));
  lobbyFloor.rotation.x = -Math.PI / 2;
  lobbyFloor.receiveShadow = true;
  group.add(lobbyFloor);
  fixedBox(world, 0, -0.25, -6, 25, 0.25, 19); // 바닥 전체(고정 콜라이더)
  fixedBox(world, 0, WALL_H + 0.25, -6, 25, 0.25, 19); // 천장(카메라가 뚫고 나가지 않게)

  const conc = concreteTexture();
  for (const r of ROOMS) {
    const meta = roomMeta(r.id);
    const w = r.max[0] - r.min[0], d = r.max[1] - r.min[1];
    const t = conc.clone(); t.repeat.set(w / 3, d / 3); t.needsUpdate = true;
    const f = plane(w, d, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    f.rotation.x = -Math.PI / 2;
    f.position.set((r.min[0] + r.max[0]) / 2, 0, (r.min[1] + r.max[1]) / 2);
    f.receiveShadow = true;
    group.add(f);
    // 문에서 안쪽 벽까지 이어지는 방 색 러그
    const [rx, rz] = toWorld(r, 0, r.D / 2);
    const rug = plane(1.8, r.D - 1.2, new THREE.MeshStandardMaterial({ color: tint(meta.color, 0.2), roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.rotation.z = yawOf(r, 0, 1);
    rug.position.set(rx, 0.006, rz);
    rug.receiveShadow = true;
    group.add(rug);
  }

  // ── 천장(아래에서만 보임) ──
  const ceil = (cx: number, cz: number, w: number, d: number) => {
    const c = plane(w, d, mats.ceiling);
    c.rotation.x = Math.PI / 2;
    c.position.set(cx, WALL_H, cz);
    group.add(c);
  };
  ceil(0, 0, 20, 24);
  for (const r of ROOMS) ceil((r.min[0] + r.max[0]) / 2, (r.min[1] + r.max[1]) / 2, r.max[0] - r.min[0], r.max[1] - r.min[1]);

  // ── 벽 ──
  buildWall(world, group, 'x', -10, -12, 12, [-6, 6]);
  buildWall(world, group, 'x', 10, -12, 12, [-6, 6]);
  buildWall(world, group, 'z', -12, -10, 10, [0]);
  buildWall(world, group, 'z', 12, -10, 10);
  buildWall(world, group, 'x', -24, -12, 12);
  buildWall(world, group, 'z', -12, -24, -10);
  buildWall(world, group, 'z', 12, -24, -10);
  buildWall(world, group, 'z', 0, -24, -10);
  buildWall(world, group, 'x', 24, -12, 12);
  buildWall(world, group, 'z', -12, 10, 24);
  buildWall(world, group, 'z', 12, 10, 24);
  buildWall(world, group, 'z', 0, 10, 24);
  buildWall(world, group, 'x', -7, -24, -12);
  buildWall(world, group, 'x', 7, -24, -12);
  buildWall(world, group, 'z', -24, -7, 7);

  // ── 방마다: 포인트 벽, 문틀, 간판, 조명, 감지 구역 ──
  for (const r of ROOMS) buildRoomDressing(world, group, r, roomLights, areaSensors);

  // 로비 감지 구역
  areaSensors.set(sensorBox(world, 0, 1.5, 0, (LOBBY.max[0] - LOBBY.min[0]) / 2 - 0.2, 1.5, (LOBBY.max[1] - LOBBY.min[1]) / 2 - 0.2).handle, 'lobby');

  // ── 로비 꾸밈 ──
  const stampBoard = buildLobby(world, group, interactables, roomLights);

  // ── 조명 ──
  const hemi = new THREE.HemisphereLight('#fff4e6', '#9c8670', 0.75);
  group.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0dc', 1.25);
  sun.position.set(10, 30, 14);
  sun.target.position.set(0, 0, -6);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -27; sc.right = 27; sc.top = 22; sc.bottom = -22; sc.near = 5; sc.far = 70;
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = 0.04;
  group.add(sun, sun.target);

  return { group, areaSensors, interactables, sun, roomLights, stampBoard };
}

function buildRoomDressing(world: World, group: THREE.Group, r: RoomFrame, lights: THREE.PointLight[], sensors: Map<number, AreaId>) {
  const meta = roomMeta(r.id);
  const color = meta.color;
  const accentMat = new THREE.MeshStandardMaterial({ color: tint(color, 0.3), roughness: 0.95 });
  const colorMat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const backYaw = yawOf(r, 0, -1); // 안쪽 벽이 바라보는 방향(문 쪽)

  // 안쪽 벽 포인트 판
  const [bx, bz] = toWorld(r, 0, r.D - WALL_T / 2 - 0.012);
  const accent = plane(r.W - 0.5, WALL_H - 0.35, accentMat);
  accent.position.set(bx, (WALL_H - 0.35) / 2 + 0.05, bz);
  accent.rotation.y = backYaw;
  accent.receiveShadow = true;
  group.add(accent);

  // 안쪽 벽 위쪽 방 이름
  const nameTex = canvasTexture(1400, 300, (g) => {
    g.fillStyle = '#2b2622';
    g.font = `800 120px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(meta.name, 700, 110);
    g.font = `500 52px ${FONT}`;
    g.fillStyle = '#4a4038';
    g.fillText(meta.intro, 700, 230);
  });
  const nameMat = new THREE.MeshBasicMaterial({ map: nameTex, transparent: true });
  const [nx, nz] = toWorld(r, 0, r.D - WALL_T / 2 - 0.02);
  const name = plane(5.6, 1.2, nameMat);
  name.position.set(nx, 3.35, nz);
  name.rotation.y = backYaw;
  group.add(name);

  // 천장 아래 방 색 간접조명(안쪽 벽 위)
  const [cx, cz] = toWorld(r, 0, r.D - WALL_T / 2 - 0.08);
  const cove = box(r.W - 0.6, 0.06, 0.06, new THREE.MeshBasicMaterial({ color: tint(color, 0.15) }), cx, WALL_H - 0.08, cz, backYaw, false);
  group.add(cove);

  // 문틀(방 색)
  const t = [-r.n[1], r.n[0]];
  const doorYaw = yawOf(r, 0, 1);
  for (const s of [-1, 1]) {
    const px = r.doorMid[0] + t[0] * s * (DOOR_W / 2 + 0.04), pz = r.doorMid[1] + t[1] * s * (DOOR_W / 2 + 0.04);
    group.add(box(0.08, DOOR_H, WALL_T + 0.06, colorMat, px, DOOR_H / 2, pz, doorYaw));
  }
  group.add(box(DOOR_W + 0.16, 0.08, WALL_T + 0.06, colorMat, r.doorMid[0], DOOR_H + 0.04, r.doorMid[1], doorYaw));

  // 로비 쪽 문 위 간판
  const sign = plane(2.6, 0.65, new THREE.MeshStandardMaterial({ map: signTexture(meta.name, color, undefined, 1024, 256), roughness: 0.7 }));
  sign.position.set(r.doorMid[0] - r.n[0] * (WALL_T / 2 + 0.015), 3.25, r.doorMid[1] - r.n[1] * (WALL_T / 2 + 0.015));
  sign.rotation.y = Math.atan2(-r.n[0], -r.n[1]);
  group.add(sign);

  // 천장 조명 띠 2줄
  const lampMat = new THREE.MeshBasicMaterial({ color: tint(color, 0.8) });
  for (const u of [-r.W / 4, r.W / 4]) {
    const [lx, lz] = toWorld(r, u, r.D / 2);
    const lamp = box(0.22, 0.04, r.D - 3, lampMat, lx, WALL_H - 0.03, lz, doorYaw, false);
    group.add(lamp);
  }
  const [px, pz] = toWorld(r, 0, r.D * 0.55);
  const light = new THREE.PointLight(tint(color, 0.45), 22, 18, 1.3);
  light.position.set(px, 3.5, pz);
  group.add(light);
  lights.push(light);

  // 방 감지 구역
  const w = r.max[0] - r.min[0], d = r.max[1] - r.min[1];
  const id = sensorBox(world, (r.min[0] + r.max[0]) / 2, 1.5, (r.min[1] + r.max[1]) / 2, w / 2 - 0.3, 1.5, d / 2 - 0.3).handle;
  sensors.set(id, r.id);
}

function buildLobby(world: World, group: THREE.Group, inter: Map<number, Interactable>, lights: THREE.PointLight[]) {
  const addInteract = (c: Collider, it: Interactable) => inter.set(c.handle, it);

  // 바닥 가운데 전체 지도
  const mapTex = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = '#f6efe4'; g.beginPath(); g.arc(512, 512, 512, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(112, 112);
    drawPlan(g, wiki, { size: 800, pad: 0, labels: true, noClear: true });
    g.restore();
    g.strokeStyle = '#8a6440'; g.lineWidth = 10; g.beginPath(); g.arc(512, 512, 505, 0, Math.PI * 2); g.stroke();
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.6 }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(0, 0.008, 0);
  disc.receiveShadow = true;
  group.add(disc);

  // 검색 키오스크
  const kiosk = new THREE.Group();
  kiosk.add(box(0.55, 1.0, 0.4, mats.oakDark, 0, 0.5, 0));
  const screenTex = canvasTexture(640, 420, (g) => {
    g.fillStyle = '#2b2622'; g.fillRect(0, 0, 640, 420);
    g.fillStyle = '#fbf8f3'; g.font = `800 64px ${FONT}`; g.fillText('검색', 44, 110);
    g.font = `500 34px ${FONT}`; g.fillStyle = '#d8cbbb';
    g.fillText('키워드로 문서를 찾고', 44, 180); g.fillText('안내선을 따라가세요', 44, 228);
    g.fillStyle = '#fbf8f3'; g.beginPath(); g.roundRect(44, 290, 552, 76, 38); g.fill();
    g.fillStyle = '#8a7a68'; g.font = `500 32px ${FONT}`; g.fillText('예: 브랜드, AEO, 숏폼', 80, 340);
  });
  const scr = box(0.78, 0.52, 0.05, new THREE.MeshBasicMaterial({ map: screenTex }), 0, 1.28, 0.05);
  scr.rotation.x = -0.35;
  kiosk.add(scr);
  kiosk.add(box(0.84, 0.58, 0.04, mats.metal, 0, 1.28, 0.02));
  (kiosk.children[2] as THREE.Mesh).rotation.x = -0.35;
  kiosk.position.set(-2.8, 0, 5.4);
  group.add(kiosk);
  fixedBox(world, -2.8, 0.7, 5.4, 0.42, 0.7, 0.3);
  addInteract(sensorBox(world, -2.8, 1, 6.3, 1.1, 1, 0.9), { kind: 'kiosk', label: '검색 키오스크 열기', pos: new THREE.Vector3(-2.8, 1.2, 5.4) });

  // 방명록 보드
  const gb = new THREE.Group();
  const gbTex = canvasTexture(800, 560, (g) => {
    g.fillStyle = '#fbf8f3'; g.fillRect(0, 0, 800, 560);
    g.fillStyle = '#b08a64'; g.fillRect(0, 0, 800, 14);
    g.fillStyle = '#2b2622'; g.font = `800 84px ${FONT}`; g.fillText('방명록', 50, 140);
    g.font = `500 38px ${FONT}`; g.fillStyle = '#6b5f55';
    g.fillText('다녀간 흔적을 남겨 주세요', 52, 210);
    g.fillStyle = '#efe5d6';
    const notes = [[60, 270, -0.04], [300, 290, 0.05], [540, 265, -0.02]] as const;
    for (const [x, y, a] of notes) { g.save(); g.translate(x + 90, y + 100); g.rotate(a); g.fillRect(-90, -100, 180, 200); g.restore(); }
  });
  gb.add(box(1.7, 1.2, 0.06, new THREE.MeshStandardMaterial({ map: gbTex, roughness: 0.8 }), 0, 1.45, 0));
  gb.add(box(0.06, 2.0, 0.06, mats.oakDark, -0.75, 1.0, -0.05), box(0.06, 2.0, 0.06, mats.oakDark, 0.75, 1.0, -0.05));
  gb.position.set(2.8, 0, 5.4);
  group.add(gb);
  fixedBox(world, 2.8, 1.0, 5.4, 0.9, 1.0, 0.12);
  addInteract(sensorBox(world, 2.8, 1, 6.3, 1.1, 1, 0.9), { kind: 'guestbook', label: '방명록 보기', pos: new THREE.Vector3(2.8, 1.4, 5.4) });

  // 북쪽 벽: 큰 글자 + 도장판 + 안내판
  const titleTex = canvasTexture(2048, 256, (g) => {
    g.fillStyle = '#2b2622'; g.font = `800 150px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.letterSpacing = '24px';
    g.fillText('GREYM STUDIO WIKI', 1024, 128);
  });
  const title = plane(9, 1.12, new THREE.MeshBasicMaterial({ map: titleTex, transparent: true }));
  title.position.set(0, 3.82, -12 + WALL_T / 2 + 0.02);
  group.add(title);

  const stampCanvas = document.createElement('canvas');
  stampCanvas.width = 1024; stampCanvas.height = 600;
  const stampTex = new THREE.CanvasTexture(stampCanvas);
  stampTex.colorSpace = THREE.SRGBColorSpace;
  const redraw = (stamps: Set<string>) => {
    const g = stampCanvas.getContext('2d')!;
    g.fillStyle = '#fbf8f3'; g.fillRect(0, 0, 1024, 600);
    g.fillStyle = '#2b2622'; g.font = `800 72px ${FONT}`; g.fillText('그레이엠 패스', 56, 110);
    g.font = `500 34px ${FONT}`; g.fillStyle = '#6b5f55';
    g.fillText('방마다 핵심 문서 3개를 읽으면 도장', 58, 170);
    wiki.rooms.forEach((r, i) => {
      const x = 130 + i * 190, y = 380;
      const on = stamps.has(r.id);
      g.lineWidth = 8;
      g.setLineDash(on ? [] : [14, 10]);
      g.strokeStyle = on ? r.color : '#cfc4b6';
      g.fillStyle = on ? r.color : 'transparent';
      g.beginPath(); g.arc(x, y, 76, 0, Math.PI * 2);
      if (on) g.fill();
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = on ? '#fff' : '#a89a8a';
      g.font = `700 26px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      wrap(g, r.name, 130, 2).forEach((l, j, arr) => g.fillText(l, x, y + (j - (arr.length - 1) / 2) * 32));
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    });
    stampTex.needsUpdate = true;
  };
  redraw(new Set());
  const board = box(2.6, 1.52, 0.05, new THREE.MeshStandardMaterial({ map: stampTex, roughness: 0.8 }), -5.2, 1.75, -12 + WALL_T / 2 + 0.03);
  group.add(board);
  group.add(box(2.7, 1.62, 0.03, mats.oakDark, -5.2, 1.75, -12 + WALL_T / 2 + 0.01));
  addInteract(sensorBox(world, -5.2, 1, -10.6, 1.4, 1, 1.0), { kind: 'stamps', label: '도장판 보기', pos: new THREE.Vector3(-5.2, 1.75, -11.8) });

  const welcomeTex = canvasTexture(1024, 600, (g) => {
    g.fillStyle = '#fbf8f3'; g.fillRect(0, 0, 1024, 600);
    g.fillStyle = '#2b2622'; g.font = `800 64px ${FONT}`; g.fillText('어서 오세요', 56, 104);
    g.font = `500 34px ${FONT}`; g.fillStyle = '#4a4038';
    const lines = ['액자·책장·작업대에 다가가면 문서가 열려요', '키오스크에서 검색하면 길을 알려 드려요', '방마다 핵심 문서 3개 → 도장 1개', '도장 5개를 모으면 그레이엠 패스 완성'];
    lines.forEach((l, i) => { g.fillStyle = '#b08a64'; g.fillRect(60, 178 + i * 92, 14, 14); g.fillStyle = '#4a4038'; g.fillText(l, 96, 192 + i * 92); });
  });
  group.add(box(2.6, 1.52, 0.05, new THREE.MeshStandardMaterial({ map: welcomeTex, roughness: 0.8 }), 5.2, 1.75, -12 + WALL_T / 2 + 0.03));
  group.add(box(2.7, 1.62, 0.03, mats.oakDark, 5.2, 1.75, -12 + WALL_T / 2 + 0.01));

  // 벤치 2개
  for (const sx of [-6.6, 6.6]) {
    const b = new THREE.Group();
    b.add(box(0.55, 0.1, 2.4, mats.oak, 0, 0.45, 0));
    b.add(box(0.5, 0.4, 0.08, mats.metal, 0, 0.2, -1.0), box(0.5, 0.4, 0.08, mats.metal, 0, 0.2, 1.0));
    b.position.set(sx, 0, 0);
    group.add(b);
    fixedBox(world, sx, 0.25, 0, 0.3, 0.25, 1.22);
  }
  // 화분 4개
  for (const [px, pz] of [[-8.7, -10.7], [8.7, -10.7], [-8.7, 10.7], [8.7, 10.7]]) {
    const p = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.7, 24), mats.pot);
    pot.position.y = 0.35; pot.castShadow = true; pot.receiveShadow = true;
    p.add(pot);
    for (let i = 0; i < 5; i++) {
      const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 - i * 0.03, 1), mats.leaf);
      lf.position.set(Math.sin(i * 2.4) * 0.18, 0.95 + i * 0.22, Math.cos(i * 2.4) * 0.18);
      lf.castShadow = true;
      p.add(lf);
    }
    p.position.set(px, 0, pz);
    group.add(p);
    fixedBox(world, px, 0.7, pz, 0.45, 0.7, 0.45);
  }

  // 남쪽 입구 유리(밖은 밝은 빛)
  const glow = plane(5.6, 3.2, new THREE.MeshBasicMaterial({ color: '#fff8ec' }));
  glow.position.set(0, 1.7, 12 - WALL_T / 2 - 0.02);
  glow.rotation.y = Math.PI;
  group.add(glow);
  for (const x of [-2.8, -0.93, 0.93, 2.8]) group.add(box(0.08, 3.2, 0.08, mats.metal, x, 1.7, 12 - WALL_T / 2 - 0.05, 0, false));
  group.add(box(5.7, 0.08, 0.08, mats.metal, 0, 3.3, 12 - WALL_T / 2 - 0.05, 0, false));

  // 로비 천장 조명 + 따뜻한 등
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fff4e3' });
  for (const x of [-5, 0, 5]) group.add(box(0.24, 0.04, 18, lampMat, x, WALL_H - 0.03, 0, 0, false));
  for (const z of [-6, 6]) {
    const l = new THREE.PointLight('#ffe7c7', 20, 18, 1.3);
    l.position.set(0, 3.6, z);
    group.add(l);
    lights.push(l);
  }

  return { redraw };
}
