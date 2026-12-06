import * as THREE from 'three/webgpu';
import { RAPIER, G, groups } from '../core/physics';
import type { World } from '../core/physics';

/** 3인칭 카메라: 주인공 뒤에서 따라가고, 벽에 가리면 앞으로 당겨짐 */
export class FollowCamera {
  yaw = 0;
  pitch = 0.36;
  dist = 5.4;
  private cur = 5.4;
  private target = new THREE.Vector3();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

  camera: THREE.PerspectiveCamera;
  private world: World;
  constructor(camera: THREE.PerspectiveCamera, world: World) { this.camera = camera; this.world = world; }

  look(dx: number, dy: number, zoom: number) {
    this.yaw -= dx * 0.0055;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.05, 1.05);
    this.dist = THREE.MathUtils.clamp(this.dist + zoom, 2.2, 7.5);
  }

  update(pos: THREE.Vector3, dt: number, snap = false) {
    const t = this.target.set(pos.x, pos.y + 1.45, pos.z);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    this.ray.origin = { x: t.x, y: t.y, z: t.z };
    this.ray.dir = { x: dir.x, y: dir.y, z: dir.z };
    const hit = this.world.castRay(this.ray, this.dist, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(0xffff, G.WORLD | G.DOOR));
    const want = hit ? Math.max(0.5, hit.timeOfImpact - 0.25) : this.dist;
    // 가까워질 땐 바로, 멀어질 땐 천천히
    this.cur = snap || want < this.cur ? want : this.cur + (want - this.cur) * Math.min(1, dt * 4);
    this.camera.position.copy(t).addScaledVector(dir, this.cur);
    this.camera.lookAt(t);
  }
}
