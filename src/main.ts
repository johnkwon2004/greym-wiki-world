import './style.css';
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRenderer } from './core/renderer';
import { Quality, PRESETS, LEVEL_NAMES, isMobile } from './core/quality';
import { createWorld } from './core/physics';
import { buildBuilding } from './world/building';
import { Doors } from './world/doors';
import { buildExhibits } from './world/exhibits';
import type { Interactable } from './world/building';
import { openDoc } from './ui/docPanel';
import { overlayState } from './ui/overlay';
import { Progress } from './progress';
import { GuideLine, planPath } from './world/guide';
import { openSearch } from './ui/search';
import { MiniMap, openMap } from './ui/map';
import type { MapState } from './ui/map';
import { docById } from './wiki';
import { api, session } from './api';
import { openWelcome } from './ui/welcome';
import { openPass } from './ui/pass';
import { openGuestbook } from './ui/guestbook';
import { Player } from './player/player';
import { FollowCamera } from './player/camera';
import { Input } from './player/input';
import { Hud } from './ui/hud';
import { wiki } from './wiki';
import { START } from '../shared/layout';
import type { AreaId } from '../shared/layout';
import { FONT } from './world/textures';

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const touch = matchMedia('(pointer: coarse)').matches;

async function loadFonts() {
  const text = [
    wiki.lobby.name, wiki.lobby.intro, ...wiki.rooms.flatMap((r) => [r.name, r.intro]),
    ...wiki.docs.flatMap((d) => [d.title, d.summary]),
    '검색키오스크로문서를찾고안내선을따라가세요예브랜드숏폼방명록다녀간흔적을남겨주세요그레이엠패스방마다핵심문서개읽으면도장어서오세요액자책장작업대에다가가면열려요검색하면길을알려드려모으면완성GREYMSTUDIOWIKI0123456789',
  ].join('');
  try {
    await Promise.race([
      Promise.all([document.fonts.load(`800 64px ${FONT}`, text), document.fonts.load(`500 32px ${FONT}`, text)]),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  } catch { /* 글꼴이 늦어도 계속 */ }
}

async function boot() {
  const loadingText = document.getElementById('loading-text')!;
  let r;
  try { r = await createRenderer(app); }
  catch (e) {
    loadingText.textContent = '이 브라우저에서는 3D를 표시할 수 없어요. 최신 Chrome·Edge·Safari로 열어 주세요.';
    console.warn(e);
    return;
  }
  const { renderer, backend } = r;
  const quality = new Quality();
  const [world] = await Promise.all([createWorld(), loadFonts()]);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e2d8');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;

  const building = buildBuilding(world);
  scene.add(building.group);
  const doors = new Doors(world);
  const exhibits = buildExhibits(world, building.interactables);
  scene.add(exhibits.group);
  const progress = new Progress();
  for (const id of progress.reads) exhibits.markRead(id);
  scene.add(doors.group);

  const player = new Player(world, START.x, START.z);
  scene.add(player.mesh);
  const camera = new THREE.PerspectiveCamera(touch && innerWidth < innerHeight ? 68 : 58, 1, 0.1, 120);
  const follow = new FollowCamera(camera, world);
  follow.yaw = START.yaw;

  const hud = new Hud(app, touch);
  const input = new Input(renderer.domElement, app);

  const applyQuality = () => {
    const p = PRESETS[quality.level];
    renderer.setPixelRatio(Math.min(devicePixelRatio, p.dpr));
    renderer.shadowMap.enabled = p.shadows;
    building.sun.castShadow = p.shadows;
    if (building.sun.shadow.mapSize.x !== p.shadowSize) {
      building.sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      building.sun.shadow.map?.dispose();
      (building.sun.shadow as { map: unknown }).map = null;
    }
    for (const l of building.roomLights) l.visible = p.roomLights;
  };
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = touch && innerWidth < innerHeight ? 68 : 58;
    camera.updateProjectionMatrix();
  };
  applyQuality();
  resize();
  addEventListener('resize', resize);

  // 다가가서 읽기/열기
  let near: Interactable | null = null;
  const promptText = (it: Interactable) => (it.kind === 'doc' ? `읽기 · ${it.label}` : it.label);
  const stampName = (r: string) => wiki.rooms.find((x) => x.id === r)?.name ?? r;
  const celebrate = (gained: string[]) => {
    if (!gained.length) return;
    if (progress.complete) { hud.say('다섯 방 도장을 모두 모았어요! 그레이엠 패스 완성 🎉', 4500); setTimeout(() => openPass(progress, session.nickname), 900); }
    else hud.say(`도장 획득! ${gained.map(stampName).join(', ')} (${progress.stamps.size}/5)`, 3500);
  };
  // 읽음 보내기: 한 번에 하나씩 순서대로(겹쳐 보내지 않음), 실패하면 남겨 두었다가 다음에
  let syncing = false;
  const syncPending = async () => {
    if (!session.token || syncing) return;
    syncing = true;
    try {
      while (progress.pendingReads.size) {
        const d = progress.pendingReads.values().next().value as string;
        const r = await api.read(d).catch(() => null);
        if (!r) break;
        progress.pendingReads.delete(d);
        progress.applyServer(r);
      }
    } finally { syncing = false; }
  };
  addEventListener('online', () => syncPending());
  const onRead = (id: string) => {
    exhibits.markRead(id);
    celebrate(progress.markRead(id)); // 화면에는 바로 표시
    syncPending(); // 서버가 도장을 다시 판정해 저장(서버 결과가 기준)
  };

  const openDocById = (id: string) => openDoc(id, { isRead: (d) => progress.reads.has(d), onRead, onGuide: (d) => guideTo(d) });
  const guide = new GuideLine();
  scene.add(guide.group);
  const guideTo = (id: string) => {
    const target = exhibits.positions.get(id);
    const d = docById.get(id);
    if (!target || !d) return;
    guide.set(planPath(player.position, target, d.room), target, id);
    hud.say(`안내선을 따라 '${d.title}'(으)로 가세요`, 3200);
  };
  const mapState = (): MapState => ({
    player: { x: player.position.x, z: player.position.z, yaw: player.facing },
    area, target: guide.target ? { x: guide.target.x, z: guide.target.z } : null,
    docs: new Map([...exhibits.positions].map(([k, v]) => [k, { x: v.x, z: v.z }])), progress,
  });
  const minimap = new MiniMap(app, () => openMap(mapState()));
  hud.addButton('지도', '🗺', () => openMap(mapState()));
  hud.addButton('검색', '🔍', () => openSearch(guideTo));
  const passBtn = hud.addButton('패스', '🎫', () => openPass(progress, session.nickname));
  progress.onChange = () => {
    passBtn.querySelector('.count')!.textContent = `${progress.stamps.size}/5`;
    building.stampBoard.redraw(progress.stamps);
    for (const id of progress.reads) exhibits.markRead(id);
  };
  progress.onChange();
  const interact = () => {
    if (!near || overlayState.open) return;
    if (near.kind === 'doc' && near.id) openDocById(near.id);
    else if (near.kind === 'kiosk') openSearch(guideTo);
    else if (near.kind === 'stamps') openPass(progress, session.nickname);
    else if (near.kind === 'guestbook') openGuestbookPanel();
  };
  hud.prompt.addEventListener('click', interact);
  input.onKey = (code) => {
    if (overlayState.open) return;
    if (code === 'KeyE' || code === 'Enter') interact();
    if (code === 'KeyM') openMap(mapState());
  };
  overlayState.onChange = (open) => {
    input.enabled = !open;
    input.reset();
    hud.setPrompt(!open && near ? promptText(near) : null, touch);
  };

  const openGuestbookPanel = () => openGuestbook(() => openWelcome((n) => { onNick(n); if (n) openGuestbookPanel(); }));

  // 방문 기록(같은 방은 서버에서 10분에 1번만 셈)
  const recordVisit = (room: AreaId) => {
    progress.visits.set(room, (progress.visits.get(room) ?? 0) + 1);
    if (session.token) api.visit(room).catch(() => {});
  };

  // 감지 구역 확인
  let area: AreaId = 'lobby';
  const touching = new Set<number>();
  const readSensors = () => {
    touching.clear();
    world.intersectionPairsWith(player.collider, (c) => { touching.add(c.handle); });
    let now: AreaId | null = null;
    for (const h of touching) { const a = building.areaSensors.get(h); if (a) { now = a; if (a !== 'lobby') break; } }
    let best: Interactable | null = null, bd = Infinity;
    for (const h of touching) {
      const it = building.interactables.get(h);
      if (!it) continue;
      const d = (it.pos.x - player.position.x) ** 2 + (it.pos.z - player.position.z) ** 2;
      if (d < bd) { bd = d; best = it; }
    }
    if (best !== near) { near = best; hud.setPrompt(near && !overlayState.open ? promptText(near) : null, touch); }
    if (now && now !== area) {
      area = now;
      hud.setArea(area);
      if (area !== 'lobby') { hud.showRoomIntro(area); recordVisit(area); }
    }
  };

  // 고정 스텝 물리 + 보간 그리기
  const STEP = 1 / 60;
  let acc = 0;
  const timer = new THREE.Timer();
  timer.connect(document);
  follow.update(player.position, 0, true);
  renderer.setAnimationLoop((t) => {
    timer.update(t);
    const dt = Math.min(timer.getDelta(), 0.1);
    input.update();
    const l = input.consumeLook();
    follow.look(l.dx, l.dy, input.consumeZoom());
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      player.step(STEP, input.move, input.run, follow.yaw);
      world.step();
      acc -= STEP; steps++;
    }
    if (steps === 5) acc = 0;
    readSensors();
    doors.update(touching);
    doors.render();
    player.render(acc / STEP, dt);
    follow.update(player.position, dt);
    guide.update(dt);
    if (guide.target && guide.target.distanceTo(new THREE.Vector3(player.position.x, 0, player.position.z)) < 1.2) {
      guide.clear();
      hud.say(touch ? '도착! 읽기 버튼을 눌러 보세요' : '도착! E 키를 눌러 읽어 보세요');
    }
    minimap.update(dt, mapState());
    if (quality.tick(dt)) { applyQuality(); hud.say(`화면이 느려서 품질을 '${LEVEL_NAMES[quality.level]}'으로 낮췄어요`); }
    hud.badge.textContent = `${backend} · 품질 ${LEVEL_NAMES[quality.level]}${debug ? ` · ${quality.fps.toFixed(0)} FPS` : ''}`;
    renderer.render(scene, camera);
  });

  document.getElementById('loading')!.classList.add('done');
  hud.setArea('lobby');
  const nickChip = hud.addButton(session.nickname ?? '손님', '👤', () => { if (!session.token) openWelcome(onNick); });
  const onNick = (nick: string | null) => {
    nickChip.querySelector('.label')!.textContent = nick ?? '손님';
    if (nick) { hud.say(`${nick}님, 반가워요! 로비 키오스크에서 검색해 보세요`, 3500); syncPending(); }
  };
  if (!session.token) openWelcome(onNick);
  else api.me().then(async (m) => {
    onNick(m.nickname);
    // 오프라인일 때 읽은 문서를 서버에 보내고 서버 진행도로 맞춤
    const pending = [...progress.pendingReads].filter((d) => !m.reads.includes(d));
    progress.applyServer(m);
    for (const d of pending) progress.pendingReads.add(d);
    await syncPending();
  }).catch(() => { if (!session.token) onNick(null); });
  Object.assign(window, {
    __app: {
      backend, quality, player, follow, world, input, building, doors, exhibits, progress, openDoc: openDocById, get near() { return near; }, guide, guideTo, api, session, onRead,
      get area() { return area; },
      teleport: (x: number, z: number, yaw = 0) => { player.teleport(x, z, yaw); follow.yaw = yaw; },
      isMobile,
    },
  });
}
boot();
