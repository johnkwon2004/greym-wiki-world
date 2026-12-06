import * as THREE from 'three/webgpu';
import { RAPIER, GROUP_PLAYER, G, groups } from '../core/physics';
import type { World } from '../core/physics';

const RADIUS = 0.35, HALF = 0.5; // 키 1.7m 캡슐
const WALK = 3.2, RUN = 5.6;

/** 주인공: 운동학 몸체 + 캡슐 + 캐릭터 컨트롤러 */
export class Player {
  body; collider; controller;
  mesh = new THREE.Group();
  prev = new THREE.Vector3();
  curr = new THREE.Vector3();
  facing = Math.PI;
  speed = 0;
  private vy = 0;
  private legs: THREE.Mesh[] = [];
  private arms: THREE.Mesh[] = [];
  private phase = 0;

  constructor(world: World, x: number, z: number, color = '#3d4a5c') {
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, HALF + RADIUS + 0.02, z));
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(HALF, RADIUS).setCollisionGroups(GROUP_PLAYER).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      this.body,
    );
    this.controller = world.createCharacterController(0.02);
    this.controller.enableAutostep(0.25, 0.2, false);
    this.controller.enableSnapToGround(0.3);
    this.controller.setSlideEnabled(true);
    this.controller.setApplyImpulsesToDynamicBodies(false);
    this.curr.set(x, 0, z); this.prev.copy(this.curr);

    const coat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
    const skin = new THREE.MeshStandardMaterial({ color: '#efcfb3', roughness: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.8 });
    const scarf = new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.8 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y: number, x = 0, z = 0) => {
      const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true; this.mesh.add(mesh); return mesh;
    };
    add(new THREE.CapsuleGeometry(0.27, 0.5, 6, 16), coat, 1.08);
    add(new THREE.SphereGeometry(0.19, 24, 16), skin, 1.6);
    add(new THREE.SphereGeometry(0.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), dark, 1.64).rotation.x = -0.25;
    add(new THREE.TorusGeometry(0.17, 0.05, 8, 20), scarf, 1.38).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      const leg = add(new THREE.CapsuleGeometry(0.09, 0.42, 4, 8), dark, 0.36, s * 0.12);
      this.legs.push(leg);
      const arm = add(new THREE.CapsuleGeometry(0.07, 0.42, 4, 8), coat, 1.1, s * 0.33);
      this.arms.push(arm);
    }
    // 앞 표시(가방 끈 느낌의 작은 점)
    add(new THREE.SphereGeometry(0.035, 8, 8), scarf, 1.2, 0, 0.27);
  }

  /** 고정 스텝(1/60초)마다: 입력 → 원하는 이동 → 컨트롤러가 충돌을 고려해 고친 이동 */
  step(dt: number, move: { x: number; y: number }, run: boolean, camYaw: number) {
    const fwd = { x: -Math.sin(camYaw), z: -Math.cos(camYaw) };
    const right = { x: Math.cos(camYaw), z: -Math.sin(camYaw) };
    const mag = Math.min(1, Math.hypot(move.x, move.y));
    const sp = (run ? RUN : WALK) * mag;
    let dx = 0, dz = 0;
    if (mag > 0.05) {
      const vx = right.x * move.x + fwd.x * move.y, vz = right.z * move.x + fwd.z * move.y;
      const l = Math.hypot(vx, vz) || 1;
      dx = (vx / l) * sp * dt; dz = (vz / l) * sp * dt;
      const target = Math.atan2(vx, vz);
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    }
    this.vy = this.controller.computedGrounded() ? -0.5 : this.vy - 9.81 * dt;
    this.controller.computeColliderMovement(
      this.collider, { x: dx, y: this.vy * dt, z: dz },
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(G.PLAYER, G.WORLD | G.DOOR),
    );
    const m = this.controller.computedMovement();
    const p = this.body.translation();
    this.prev.copy(this.curr);
    const nx = p.x + m.x, ny = p.y + m.y, nz = p.z + m.z;
    this.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    this.curr.set(nx, ny - HALF - RADIUS, nz);
    this.speed = Math.hypot(m.x, m.z) / dt;
  }

  /** 그리기 직전: 두 물리 스텝 사이를 보간 + 걷기 애니메이션 */
  render(alpha: number, dt: number) {
    this.mesh.position.lerpVectors(this.prev, this.curr, alpha);
    this.mesh.rotation.y = this.facing;
    const moving = this.speed > 0.3;
    this.phase += dt * (moving ? this.speed * 2.6 : 0);
    const swing = moving ? Math.sin(this.phase) * Math.min(0.7, this.speed * 0.15) : 0;
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.8; this.arms[1].rotation.x = swing * 0.8;
    this.mesh.children[0].position.y = 1.08 + (moving ? Math.abs(Math.cos(this.phase)) * 0.03 : 0);
  }

  get position() { return this.mesh.position; }
  teleport(x: number, z: number, facing: number) {
    this.body.setTranslation({ x, y: HALF + RADIUS + 0.02, z }, true);
    this.curr.set(x, 0.02, z); this.prev.copy(this.curr); this.facing = facing;
  }
}
