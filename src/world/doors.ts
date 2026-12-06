import * as THREE from 'three/webgpu';
import { ROOMS, DOOR_W, DOOR_H, tangent } from '../../shared/layout';
import { RAPIER, GROUP_DOOR, sensorBox, yawQuat } from '../core/physics';
import type { World } from '../core/physics';
import { roomMeta } from '../wiki';

const OPEN = 1.65; // 약 95°

/** 문: 문틀(고정 몸체) + 문짝(동적 몸체) + 회전 관절 + 위치 모터. 문 앞 센서가 열고 닫는다. */
export class Doors {
  group = new THREE.Group();
  private items: { joint: InstanceType<typeof RAPIER.RevoluteImpulseJoint>; leaf: InstanceType<typeof RAPIER.RigidBody>; mesh: THREE.Object3D; sensor: number; open: number; isOpen: boolean }[] = [];

  private yaw0: number[] = [];
  constructor(world: World) {
    for (const r of ROOMS) {
      const t = tangent(r);
      const color = roomMeta(r.id).color;
      const hw = DOOR_W / 2 - 0.05; // 문짝 반폭
      const hinge = { x: r.doorMid[0] - t[0] * (DOOR_W / 2 - 0.02), z: r.doorMid[1] - t[1] * (DOOR_W / 2 - 0.02) };
      const yaw = Math.atan2(t[1], t[0]) * -1; // 문짝 로컬 x축 = 문 벽 방향(t)
      const frame = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(hinge.x, DOOR_H / 2, hinge.z).setRotation(yawQuat(yaw))); // 문틀과 문짝의 기준 방향을 맞춰 '각도 0 = 닫힘'
      const leaf = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(hinge.x + t[0] * hw, DOOR_H / 2, hinge.z + t[1] * hw)
          .setRotation(yawQuat(yaw))
          .setGravityScale(0)
          .setAngularDamping(2)
          .setLinearDamping(2)
          .setCanSleep(true),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(hw, DOOR_H / 2 - 0.04, 0.04).setDensity(40).setCollisionGroups(GROUP_DOOR), leaf);
      const jd = RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: -hw, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
      const joint = world.createImpulseJoint(jd, frame, leaf, true) as InstanceType<typeof RAPIER.RevoluteImpulseJoint>;
      // 방 안쪽으로 열리는 방향: 축(y) 회전으로 t가 n 쪽으로 가는 부호
      const sign = Math.sign(t[1] * r.n[0] - t[0] * r.n[1]) || 1;
      const open = sign * OPEN;
      joint.setLimits(Math.min(0, open) - 0.05, Math.max(0, open) + 0.05);
      joint.configureMotorPosition(0, 90, 19);

      // 화면: 나무 테두리 + 반투명 유리 + 방 색 손잡이
      const mesh = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.5 });
      const glass = new THREE.MeshStandardMaterial({ color: '#dfe9ea', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.38 });
      const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 });
      const H = DOOR_H - 0.08, W = hw * 2;
      const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = m !== glass; mesh.add(o); return o; };
      add(new THREE.BoxGeometry(0.12, H, 0.08), wood, -W / 2 + 0.06, 0);
      add(new THREE.BoxGeometry(0.12, H, 0.08), wood, W / 2 - 0.06, 0);
      add(new THREE.BoxGeometry(W, 0.12, 0.08), wood, 0, H / 2 - 0.06);
      add(new THREE.BoxGeometry(W, 0.3, 0.08), wood, 0, -H / 2 + 0.15);
      add(new THREE.BoxGeometry(W - 0.24, H - 0.42, 0.02), glass, 0, 0.09);
      add(new THREE.BoxGeometry(W - 0.24, 0.05, 0.03), accent, 0, 0.05);
      add(new THREE.BoxGeometry(0.04, 0.5, 0.12), accent, W / 2 - 0.2, 0);
      this.group.add(mesh);

      // 문 앞뒤를 덮는 감지 구역
      const s2 = sensorBox(world, r.doorMid[0], 1.3, r.doorMid[1],
        Math.abs(t[0]) * 1.6 + Math.abs(r.n[0]) * 4.6, 1.3, Math.abs(t[1]) * 1.6 + Math.abs(r.n[1]) * 4.6);
      this.items.push({ joint, leaf, mesh, sensor: s2.handle, open, isOpen: false });
      this.yaw0.push(yaw);
    }
  }

  /** 주인공이 닿아 있는 센서 목록으로 문을 열고 닫는다 */
  update(touching: Set<number>) {
    for (const d of this.items) {
      const want = touching.has(d.sensor);
      if (want !== d.isOpen) {
        d.isOpen = want;
        d.joint.configureMotorPosition(want ? d.open : 0, 90, 19);
        d.leaf.wakeUp();
      }
    }
  }

  render() {
    for (const d of this.items) {
      const p = d.leaf.translation(), q = d.leaf.rotation();
      d.mesh.position.set(p.x, p.y, p.z);
      d.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  get sensors() { return new Set(this.items.map((d) => d.sensor)); }
  isOpen(i: number) { return this.items[i].isOpen; }
  /** 문짝이 닫힌 상태에서 돌아간 각도(라디안) */
  angle(i: number) {
    const q = this.items[i].leaf.rotation();
    const yaw = 2 * Math.atan2(q.y, q.w);
    const d = yaw - this.yaw0[i];
    return Math.atan2(Math.sin(d), Math.cos(d));
  }
  /** 문짝 끝이 방 안쪽(n)으로 갔는지 확인용 */
  leafCenter(i: number) { const p = this.items[i].leaf.translation(); return [p.x, p.z]; }
}
