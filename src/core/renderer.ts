import * as THREE from 'three/webgpu';

export type Backend = 'WebGPU' | 'WebGL2';

/** WebGPU를 먼저 쓰고, 안 되면 WebGL2로 자동 전환. ?renderer=webgl 이면 WebGL2 강제. */
export async function createRenderer(parent: HTMLElement) {
  const forceWebGL = new URLSearchParams(location.search).get('renderer') === 'webgl';
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  await renderer.init();
  const backend: Backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  renderer.domElement.id = 'scene';
  parent.prepend(renderer.domElement);
  return { renderer, backend };
}
