import './style.css';
import * as THREE from 'three/webgpu';
import { createRenderer } from './core/renderer';
import { Quality, PRESETS, LEVEL_NAMES } from './core/quality';

const app = document.getElementById('app')!;
const debug = new URLSearchParams(location.search).has('debug');

async function boot() {
  let r;
  try { r = await createRenderer(app); }
  catch (e) {
    document.getElementById('loading-text')!.textContent = '이 브라우저에서는 3D를 표시할 수 없어요. 최신 Chrome·Edge·Safari로 열어 주세요.';
    console.warn(e);
    return;
  }
  const { renderer, backend } = r;
  const quality = new Quality();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e2d8');
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  camera.position.set(0, 3, 10);
  camera.lookAt(0, 1, 0);
  scene.add(new THREE.HemisphereLight('#fff6ea', '#8a7a68', 1.5));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 24), new THREE.MeshStandardMaterial({ color: '#c9a77f' }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const badge = document.createElement('div');
  badge.id = 'badge';
  app.append(badge);

  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, PRESETS[quality.level].dpr));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop((t) => {
    timer.update(t);
    const dt = Math.min(timer.getDelta(), 0.1);
    if (quality.tick(dt)) resize();
    badge.textContent = `${backend} · 품질 ${LEVEL_NAMES[quality.level]}${debug ? ` · ${quality.fps.toFixed(0)} FPS` : ''}`;
    renderer.render(scene, camera);
  });
  document.getElementById('loading')!.classList.add('done');
  Object.assign(window, { __app: { backend, quality } });
}
boot();
