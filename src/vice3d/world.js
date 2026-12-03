import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createBuildingGroup, createPalmTree, createStreetLight } from './models.js';

export const ROAD_COORDS = [-116, -58, 0, 58, 116];
export const ROAD_WIDTH = 14;
export const CITY_MIN = -126;
export const CITY_MAX = 126;
export const BEACH_START = 128;
export const OCEAN_START = 160;
export const SPRAY_BAY = { x: 0, z: 58, radius: 7.5 };

export function detectSoftwareGl() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createRenderer(canvas, isSoftwareGl) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  return renderer;
}

export function setupEnvironmentAndLights(scene, renderer) {
  const skyColor = 0x26324d;
  scene.background = new THREE.Color(skyColor);
  scene.fog = new THREE.FogExp2(skyColor, 0.0038);

  // Studio / sky PMREM reflections for metallic paint & glass towers
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // Warm golden-hour coastal sunlight
  const sun = new THREE.DirectionalLight(0xffd2a6, 2.2);
  sun.position.set(85, 115, 65);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  const d = 75;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 280;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  // Cool twilight sky / warm tarmac bounce hemisphere fill
  const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x332a24, 0.85);
  scene.add(hemi);

  // Warm sunset rim light from western horizon
  const rim = new THREE.DirectionalLight(0xff7e47, 0.75);
  rim.position.set(-120, 45, -40);
  scene.add(rim);

  return { sun };
}

export function buildCityWorld(scene, mats) {
  const buildingColliders = [];

  // 1. Extended suburban terrain base (prevents world from floating in a void)
  const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mats.sidewalkMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.set(-200, -0.04, 0);
  baseGround.receiveShadow = true;
  scene.add(baseGround);

  // 2. Golden Beach sand strip
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(42, 900), mats.sandMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(BEACH_START + 18, -0.02, 0);
  beach.receiveShadow = true;
  scene.add(beach);

  // 3. Ocean water extending far to the eastern horizon
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(480, 900, 24, 24), mats.oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(OCEAN_START + 235, -0.18, 0);
  scene.add(ocean);

  // 4. Wooden Ocean Pier
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.4, 8), mats.woodMat);
  pierDeck.position.set(OCEAN_START + 14, 0.65, 58);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  scene.add(pierDeck);

  for (let px = OCEAN_START + 2; px <= OCEAN_START + 30; px += 7) {
    [-3.4, 3.4].forEach((pz) => {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 8), mats.trunkMat);
      piling.position.set(px, -0.1, 58 + pz);
      scene.add(piling);
    });
  }

  // 5. Road network (offset at y = 0.02 to prevent coplanar Z-fighting)
  const roadMatX = mats.roadMat.clone();
  roadMatX.map = mats.roadMat.map.clone();
  roadMatX.map.repeat.set(1, 20);
  roadMatX.map.needsUpdate = true;

  ROAD_COORDS.forEach((rx) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 260), roadMatX);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(rx, 0.02, 0);
    strip.receiveShadow = true;
    scene.add(strip);
  });

  const roadMatZ = mats.roadMat.clone();
  roadMatZ.map = mats.roadMat.map.clone();
  roadMatZ.map.repeat.set(1, 20);
  roadMatZ.map.needsUpdate = true;

  ROAD_COORDS.forEach((rz) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 256), roadMatZ);
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = Math.PI / 2;
    strip.position.set(0, 0.03, rz);
    strip.receiveShadow = true;
    scene.add(strip);
  });

  // 6. City Blocks with multi-story buildings & sidewalks
  for (let ix = 0; ix < ROAD_COORDS.length - 1; ix++) {
    for (let iz = 0; iz < ROAD_COORDS.length - 1; iz++) {
      const cx = (ROAD_COORDS[ix] + ROAD_COORDS[ix + 1]) / 2;
      const cz = (ROAD_COORDS[iz] + ROAD_COORDS[iz + 1]) / 2;
      const blockW = ROAD_COORDS[ix + 1] - ROAD_COORDS[ix] - ROAD_WIDTH - 6;
      const blockD = ROAD_COORDS[iz + 1] - ROAD_COORDS[iz] - ROAD_WIDTH - 6;

      // Two distinct towers per city block
      const subW = blockW * 0.44;
      const offsets = [-blockW * 0.25, blockW * 0.25];
      offsets.forEach((ox, subIdx) => {
        const bx = cx + ox;
        const bz = cz + (subIdx === 0 ? -2 : 2);
        const bw = subW - 2;
        const bd = blockD - 6;
        const seed = ix * 7 + iz * 11 + subIdx * 3;
        const height = 14 + ((seed * 13) % 24);
        const hasPool = (ix + iz + subIdx) % 4 === 0;

        const bGroup = createBuildingGroup(bx, bz, bw, bd, height, seed, mats, hasPool);
        scene.add(bGroup);

        buildingColliders.push({
          minX: bx - bw / 2 - 0.5,
          maxX: bx + bw / 2 + 0.5,
          minZ: bz - bd / 2 - 0.5,
          maxZ: bz + bd / 2 + 0.5,
        });
      });
    }
  }

  // Distant skyline silhouette towers beyond playable west/north/south blocks
  for (let i = -3; i <= 3; i++) {
    const distantNorth = createBuildingGroup(i * 42, -165, 24, 24, 24 + (Math.abs(i) % 3) * 10, i + 4, mats, false);
    const distantSouth = createBuildingGroup(i * 42, 165, 24, 24, 20 + (Math.abs(i) % 2) * 12, i + 7, mats, false);
    const distantWest = createBuildingGroup(-168, i * 42, 24, 24, 26 + (Math.abs(i) % 3) * 9, i + 9, mats, false);
    scene.add(distantNorth, distantSouth, distantWest);
  }

  // 7. Palm trees along Ocean Drive & Beachfront
  for (let z = -124; z <= 124; z += 18) {
    scene.add(createPalmTree(125.5, z, 0.95 + ((Math.abs(z) % 5) * 0.04), mats));
    scene.add(createPalmTree(138 + ((z * 7) % 10), z + 6, 1.05, mats));
  }

  // 8. Streetlights at major avenue corners
  ROAD_COORDS.forEach((rx) => {
    ROAD_COORDS.forEach((rz) => {
      scene.add(createStreetLight(rx - 8.5, rz - 8.5, Math.PI * 0.25, mats));
      scene.add(createStreetLight(rx + 8.5, rz + 8.5, -Math.PI * 0.75, mats));
    });
  });

  // 9. Pay 'n' Spray Emerald Repair Zone marker
  const sprayRing = new THREE.Mesh(
    new THREE.RingGeometry(SPRAY_BAY.radius - 0.8, SPRAY_BAY.radius, 36),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
  );
  sprayRing.rotation.x = -Math.PI / 2;
  sprayRing.position.set(SPRAY_BAY.x, 0.08, SPRAY_BAY.z);
  scene.add(sprayRing);

  const sprayArch = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.35, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.9 })
  );
  sprayArch.position.set(SPRAY_BAY.x, 0.2, SPRAY_BAY.z);
  scene.add(sprayArch);

  return { buildingColliders, ocean };
}
