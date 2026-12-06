import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };
export type World = InstanceType<typeof RAPIER.World>;
export type Collider = InstanceType<typeof RAPIER.Collider>;

/** 충돌 그룹: 위 16비트 = 소속, 아래 16비트 = 부딪힐 상대 */
export const G = { WORLD: 0x0001, DOOR: 0x0002, PLAYER: 0x0004, SENSOR: 0x0008 } as const;
export const groups = (member: number, filter: number) => ((member & 0xffff) << 16) | (filter & 0xffff);
export const GROUP_STATIC = groups(G.WORLD, 0xffff);
export const GROUP_DOOR = groups(G.DOOR, G.PLAYER); // 문짝은 벽과 부딪히지 않고 주인공과만
export const GROUP_PLAYER = groups(G.PLAYER, G.WORLD | G.DOOR | G.SENSOR);
export const GROUP_SENSOR = groups(G.SENSOR, G.PLAYER); // 감지 구역은 주인공만 감지

export async function createWorld() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  return world;
}

/** 움직이지 않는 상자(바닥·벽·천장·가구): 고정 몸체 + 상자 콜라이더 */
export function fixedBox(world: World, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(yawQuat(yaw)));
  return world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setCollisionGroups(GROUP_STATIC), body);
}

/** 감지 구역(센서): 부딪히지 않고 주인공이 들어왔는지만 알려 줌 */
export function sensorBox(world: World, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(yawQuat(yaw)));
  return world.createCollider(
    RAPIER.ColliderDesc.cuboid(hx, hy, hz).setSensor(true).setCollisionGroups(GROUP_SENSOR)
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT | RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED),
    body,
  );
}
export function sensorBall(world: World, x: number, y: number, z: number, r: number) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
  return world.createCollider(
    RAPIER.ColliderDesc.ball(r).setSensor(true).setCollisionGroups(GROUP_SENSOR)
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT | RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED),
    body,
  );
}

export function yawQuat(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}
