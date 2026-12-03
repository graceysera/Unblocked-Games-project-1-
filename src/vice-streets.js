import * as THREE from 'three';
import { createMaterialLibrary } from './vice3d/materials.js';
import { createHumanModel, createVehicleModel } from './vice3d/models.js';
import {
  BEACH_START,
  CITY_MIN,
  OCEAN_START,
  ROAD_COORDS,
  SPRAY_BAY,
  buildCityWorld,
  createRenderer,
  detectSoftwareGl,
  setupEnvironmentAndLights,
} from './vice3d/world.js';

const CAR_SPECS = [
  { name: 'Banshee GT', color: 0xff5a1f, accent: 0xfef3c7, length: 4.5, width: 2.05, maxSpd: 28, accel: 19, turn: 2.5, spoiler: true },
  { name: 'Leonida Muscle', color: 0xf59e0b, accent: 0x18181b, length: 4.7, width: 2.1, maxSpd: 25, accel: 17, turn: 2.25, spoiler: false },
  { name: 'Coastal Coupe', color: 0x0ea5e9, accent: 0xf8fafc, length: 4.2, width: 1.98, maxSpd: 24, accel: 16, turn: 2.65, spoiler: true },
  { name: 'Vice Cab', color: 0xeab308, accent: 0x18181b, length: 4.4, width: 2.0, maxSpd: 21, accel: 15, turn: 2.3, spoiler: false },
  { name: 'Emerald Sedan', color: 0x10b981, accent: 0xd1fae5, length: 4.45, width: 2.0, maxSpd: 22.5, accel: 15.5, turn: 2.4, spoiler: false },
];

const CONTRACTS = [
  { label: 'Ocean Drive Drop', x: 116, z: 0, reward: 350 },
  { label: 'Midtown Vault Stash', x: 0, z: -58, reward: 450 },
  { label: 'Boardwalk Pier Pickup', x: 146, z: 58, reward: 500 },
  { label: 'Westside Garage Run', x: -116, z: 58, reward: 400 },
  { label: 'North Club Escape', x: -58, z: -116, reward: 425 },
  { label: 'South Bay Courier', x: 58, z: 116, reward: 375 },
];

// Reusable math objects (zero GC in loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
const _aimHit = new THREE.Vector3();

// DOM references
const canvas = document.getElementById('gameCanvas');
const minimap = document.getElementById('minimap');
const mmCtx = minimap.getContext('2d');
const cashEl = document.getElementById('cashEl');
const starsEl = document.getElementById('starsEl');
const hpText = document.getElementById('hpText');
const hpFill = document.getElementById('hpFill');
const contractsEl = document.getElementById('contractsEl');
const contractDesc = document.getElementById('contractDesc');
const vehicleEl = document.getElementById('vehicleEl');
const promptBanner = document.getElementById('promptBanner');
const overlay = document.getElementById('overlay');
const ovTitle = document.getElementById('ovTitle');
const ovSub = document.getElementById('ovSub');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const restartBtn = document.getElementById('restartBtn');
const camBtn = document.getElementById('camBtn');
const audioBtn = document.getElementById('audioBtn');
const dockToggleBtn = document.getElementById('dockToggleBtn');
const bottomDock = document.getElementById('bottomDock');
const fallbackBox = document.getElementById('webglFallback');

let isSoftwareGl = detectSoftwareGl();
let renderer = null;
let scene = null;
let camera = null;
let sunLight = null;
let mats = null;
let world = null;

try {
  renderer = createRenderer(canvas, isSoftwareGl);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 420);
  const lights = setupEnvironmentAndLights(scene, renderer);
  sunLight = lights.sun;
  mats = createMaterialLibrary(renderer);
  world = buildCityWorld(scene, mats);
} catch {
  fallbackBox.classList.remove('hidden');
}

// WebGL context safety
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  paused = true;
  fallbackBox.classList.remove('hidden');
});
canvas.addEventListener('webglcontextrestored', () => {
  fallbackBox.classList.add('hidden');
});

// Synthesized Web Audio FX
let audioCtx = null;
let muted = false;
function playTone(freq, dur, type = 'triangle', gainVal = 0.05) {
  if (muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    // Audio blocked before interaction
  }
}

// Game Entities
const actorsGroup = new THREE.Group();
if (scene) scene.add(actorsGroup);

let player = null;
let playerMesh = null;
let vehicles = [];
let peds = [];
let bullets = [];
let pickups = [];
let particles = [];
let contract = null;
let beaconGroup = null;

let keys = {};
let mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false };
let camMode = 'chase'; // 'chase' | 'high'
let camYaw = 0;
let camPosCurrent = new THREE.Vector3(0, 12, -22);
let camLookCurrent = new THREE.Vector3(0, 1.5, 0);

let running = false;
let paused = false;
let elapsed = 0;
let frameId = 0;
const clock = new THREE.Clock();

const sharedBulletGeo = new THREE.SphereGeometry(0.14, 6, 6);
const sharedBulletMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
const sharedCashGeo = new THREE.BoxGeometry(0.65, 0.25, 0.4);
const sharedCashMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.7 });
const sharedSparkGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);

function clearActors() {
  while (actorsGroup.children.length > 0) {
    actorsGroup.remove(actorsGroup.children[0]);
  }
  vehicles = [];
  peds = [];
  bullets = [];
  pickups = [];
  particles = [];
}

function spawnVehicle(x, z, rotY, spec, isCop = false, occupied = true) {
  const mesh = createVehicleModel(spec, mats, isCop);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = rotY;
  actorsGroup.add(mesh);

  const car = {
    mesh,
    x,
    z,
    rotY,
    speed: 0,
    steerAngle: 0,
    name: isCop ? 'Leonida PD' : spec.name,
    maxSpd: isCop ? 27 : spec.maxSpd,
    accel: isCop ? 19 : spec.accel,
    turn: spec.turn,
    isCop,
    occupied,
    radius: 2.0,
    wheelSpin: 0,
  };
  vehicles.push(car);
  return car;
}

function spawnPed(x, z, seed, isCop = false) {
  const mesh = createHumanModel({ isPlayer: false, isCop, seed });
  mesh.position.set(x, 0, z);
  actorsGroup.add(mesh);
  const ped = {
    mesh,
    x,
    z,
    rotY: Math.random() * Math.PI * 2,
    speed: isCop ? 5.2 : 2.3 + Math.random() * 0.9,
    alive: true,
    isCop,
    walkPhase: Math.random() * 6,
    turnTimer: 2 + Math.random() * 4,
    shootTimer: 1.0,
  };
  peds.push(ped);
  return ped;
}

function spawnContractBeacon() {
  if (beaconGroup) actorsGroup.remove(beaconGroup);
  beaconGroup = new THREE.Group();
  beaconGroup.position.set(contract.x, 0.1, contract.z);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.1, 32),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;

  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 28, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
  );
  column.position.y = 14;

  beaconGroup.add(ring, column);
  actorsGroup.add(beaconGroup);
}

function nextContract() {
  const pool = CONTRACTS.filter((c) => !contract || c.label !== contract.label);
  contract = pool[Math.floor(Math.random() * pool.length)];
  contractDesc.textContent = `${contract.label} (+$${contract.reward})`;
  spawnContractBeacon();
}

function spawnParticles(x, y, z, colorHex, count = 6) {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(sharedSparkGeo, mat);
    mesh.position.set(x, y, z);
    actorsGroup.add(mesh);
    const a = Math.random() * Math.PI * 2;
    const sp = 3 + Math.random() * 6;
    particles.push({
      mesh,
      vx: Math.cos(a) * sp,
      vy: 2 + Math.random() * 4,
      vz: Math.sin(a) * sp,
      life: 0.45,
    });
  }
}

function startGame() {
  if (!scene) return;
  clearActors();

  playerMesh = createHumanModel({ isPlayer: true, seed: 1 });
  playerMesh.position.set(0, 0, 8);
  actorsGroup.add(playerMesh);

  player = {
    x: 0,
    z: 8,
    rotY: 0,
    hp: 100,
    maxHp: 100,
    cash: 250,
    contracts: 0,
    wanted: 0,
    maxWanted: 0,
    heatTimer: 0,
    car: null,
    shootCooldown: 0,
    walkPhase: 0,
    moving: false,
  };

  // Parked starter sports cars nearby
  spawnVehicle(4.8, 12, 0, CAR_SPECS[0], false, false);
  spawnVehicle(-5.5, -10, Math.PI * 0.5, CAR_SPECS[1], false, false);
  spawnVehicle(122, 14, 0, CAR_SPECS[2], false, false);

  // Ambient traffic cars
  for (let i = 0; i < 14; i++) {
    const horiz = i % 2 === 0;
    const spec = CAR_SPECS[i % CAR_SPECS.length];
    if (horiz) {
      const rz = ROAD_COORDS[i % ROAD_COORDS.length];
      const x = -100 + i * 15;
      const dir = i % 4 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      spawnVehicle(x, rz + (dir > 0 ? 3.2 : -3.2), dir, spec, false, true);
    } else {
      const rx = ROAD_COORDS[i % ROAD_COORDS.length];
      const z = -95 + i * 14;
      const dir = i % 4 === 1 ? 0 : Math.PI;
      spawnVehicle(rx + (dir === 0 ? -3.2 : 3.2), z, dir, spec, false, true);
    }
  }

  // Initial Police Cruisers
  spawnVehicle(-58, -58, 0, CAR_SPECS[0], true, true);
  spawnVehicle(58, 58, Math.PI, CAR_SPECS[0], true, true);

  // Pedestrians strolling sidewalks
  for (let i = 0; i < 22; i++) {
    const rx = ROAD_COORDS[i % ROAD_COORDS.length];
    const rz = ROAD_COORDS[(i * 2) % ROAD_COORDS.length];
    spawnPed(rx + (i % 2 === 0 ? -9.5 : 9.5), rz + ((i * 7) % 24) - 12, i, false);
  }

  nextContract();
  camYaw = 0;
  camPosCurrent.set(player.x, 10, player.z - 16);
  camLookCurrent.set(player.x, 1.5, player.z);

  running = true;
  paused = false;
  pauseBtn.textContent = 'Pause';
  overlay.classList.add('hidden');
  updateHUD();

  if (!isSoftwareGl && renderer && !renderer.userData?.compiled) {
    renderer.compile(scene, camera);
    renderer.userData = { compiled: true };
  }
}

function addWanted(amount) {
  player.wanted = Math.min(5, player.wanted + amount);
  player.maxWanted = Math.max(player.maxWanted, player.wanted);
  player.heatTimer = 10;

  const activeCops = vehicles.filter((v) => v.isCop).length;
  if (player.wanted > 0 && activeCops < player.wanted + 1) {
    const rx = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
    const rz = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
    if (Math.hypot(rx - player.x, rz - player.z) > 48) {
      spawnVehicle(rx, rz, 0, CAR_SPECS[0], true, true);
    }
  }
}

function resolveColliders(entity, radius) {
  entity.x = Math.max(CITY_MIN, Math.min(OCEAN_START - radius, entity.x));
  entity.z = Math.max(CITY_MIN, Math.min(126, entity.z));

  let hit = false;
  for (const b of world.buildingColliders) {
    const cx = Math.max(b.minX, Math.min(entity.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(entity.z, b.maxZ));
    const dx = entity.x - cx;
    const dz = entity.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) || 0.001;
      const push = radius - dist;
      entity.x += (dx / dist) * push;
      entity.z += (dz / dist) * push;
      hit = true;
    }
  }
  return hit;
}

function toggleVehicle() {
  if (!running || paused) return;
  if (player.car) {
    const c = player.car;
    c.occupied = false;
    player.x = c.x + Math.cos(c.rotY) * 2.4;
    player.z = c.z - Math.sin(c.rotY) * 2.4;
    player.car = null;
    playerMesh.visible = true;
    resolveColliders(player, 0.7);
    playTone(220, 0.12);
    return;
  }

  let bestCar = null;
  let bestDist = 4.8;
  for (const c of vehicles) {
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (d < bestDist) {
      bestDist = d;
      bestCar = c;
    }
  }

  if (bestCar) {
    if (bestCar.occupied) {
      addWanted(bestCar.isCop ? 2 : 1);
      spawnParticles(bestCar.x, 1.2, bestCar.z, 0xf59e0b, 6);
    }
    bestCar.occupied = true;
    player.car = bestCar;
    playerMesh.visible = false;
    playTone(330, 0.14, 'sawtooth', 0.04);
  }
}

function fireWeapon() {
  if (!running || paused || player.car || player.shootCooldown > 0) return;
  player.shootCooldown = 0.24;

  const sinR = Math.sin(player.rotY);
  const cosR = Math.cos(player.rotY);
  const bx = player.x + sinR * 0.95;
  const bz = player.z + cosR * 0.95;

  const mesh = new THREE.Mesh(sharedBulletGeo, sharedBulletMat);
  mesh.position.set(bx, 1.05, bz);
  actorsGroup.add(mesh);

  bullets.push({
    mesh,
    x: bx,
    y: 1.05,
    z: bz,
    vx: sinR * 48,
    vz: cosR * 48,
    life: 1.1,
    fromPlayer: true,
  });

  spawnParticles(bx, 1.05, bz, 0xfde047, 3);
  playTone(150, 0.09, 'square', 0.05);
  if (Math.random() < 0.3) addWanted(1);
}

function animateHuman(mesh, phase, moving, dt, isArmed) {
  const { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot } = mesh.userData.limbs;
  const targetLeg = moving ? Math.sin(phase) * 0.72 : 0;
  leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, targetLeg, 14, dt);
  rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, -targetLeg, 14, dt);
  leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, -targetLeg * 0.8, 14, dt);

  if (isArmed) {
    rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, -1.35, 14, dt);
  } else {
    rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, targetLeg * 0.8, 14, dt);
  }
}

function update(dt) {
  elapsed += dt;
  if (player.shootCooldown > 0) player.shootCooldown -= dt;

  // Rotate camera yaw smoothly with Q/E keys if pressed
  if (keys.q || keys.Q) camYaw += 1.9 * dt;
  if (keys.e || keys.E) camYaw -= 1.9 * dt;

  // Player controls
  if (player.car) {
    const c = player.car;
    const throttle = (keys.w || keys.W || keys.ArrowUp ? 1 : 0) - (keys.s || keys.S || keys.ArrowDown ? 1 : 0);
    const steer = (keys.a || keys.A || keys.ArrowLeft ? 1 : 0) - (keys.d || keys.D || keys.ArrowRight ? 1 : 0);
    const drifting = Boolean(keys[' ']);

    if (throttle > 0) c.speed = Math.min(c.maxSpd, c.speed + c.accel * dt);
    else if (throttle < 0) c.speed = Math.max(-c.maxSpd * 0.42, c.speed - c.accel * 1.25 * dt);
    else c.speed *= Math.pow(drifting ? 0.45 : 0.62, dt);

    const speedRatio = Math.min(1, Math.abs(c.speed) / 6);
    if (Math.abs(c.speed) > 0.4) {
      const dirSign = c.speed >= 0 ? 1 : -1;
      c.rotY += steer * c.turn * dirSign * speedRatio * (drifting ? 1.35 : 1) * dt;
    }

    c.steerAngle = THREE.MathUtils.damp(c.steerAngle, steer * 0.42, 12, dt);
    c.x += Math.sin(c.rotY) * c.speed * dt;
    c.z += Math.cos(c.rotY) * c.speed * dt;

    if (resolveColliders(c, c.radius)) {
      if (Math.abs(c.speed) > 6) {
        spawnParticles(c.x, 0.8, c.z, 0xfbbf24, 5);
        playTone(95, 0.14, 'sawtooth', 0.04);
      }
      c.speed *= -0.35;
    }

    // Visual body roll & pitch suspension
    const bodyGroup = c.mesh.userData.bodyGroup;
    bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, -steer * speedRatio * 0.07, 10, dt);
    bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, -throttle * 0.04, 10, dt);

    player.x = c.x;
    player.z = c.z;
    player.rotY = c.rotY;
    camYaw = c.rotY; // smoothly swing camera behind vehicle
  } else {
    const moveFwd = (keys.w || keys.W || keys.ArrowUp ? 1 : 0) - (keys.s || keys.S || keys.ArrowDown ? 1 : 0);
    const moveSide = (keys.a || keys.A || keys.ArrowLeft ? 1 : 0) - (keys.d || keys.D || keys.ArrowRight ? 1 : 0);

    // Move relative to camera yaw
    const sinC = Math.sin(camYaw);
    const cosC = Math.cos(camYaw);
    let vx = sinC * moveFwd + cosC * moveSide;
    let vz = cosC * moveFwd - sinC * moveSide;

    const len = Math.hypot(vx, vz);
    player.moving = len > 0.01;
    if (player.moving) {
      const runSpd = keys.Shift ? 10.5 : 6.8;
      vx = (vx / len) * runSpd;
      vz = (vz / len) * runSpd;
      player.x += vx * dt;
      player.z += vz * dt;
      player.walkPhase += dt * (keys.Shift ? 14 : 10);
      if (!mouse.down) {
        player.rotY = Math.atan2(vx, vz);
      }
    }

    // Raycast mouse onto ground plane to aim toward cursor
    _pointerNdc.set((mouse.x / window.innerWidth) * 2 - 1, -(mouse.y / window.innerHeight) * 2 + 1);
    _raycaster.setFromCamera(_pointerNdc, camera);
    if (_raycaster.ray.intersectPlane(_aimPlane, _aimHit)) {
      const dx = _aimHit.x - player.x;
      const dz = _aimHit.z - player.z;
      if (Math.hypot(dx, dz) > 0.5) {
        player.rotY = Math.atan2(dx, dz);
      }
    }

    resolveColliders(player, 0.7);
    playerMesh.position.set(player.x, 0, player.z);
    playerMesh.rotation.y = player.rotY;
    animateHuman(playerMesh, player.walkPhase, player.moving, dt, true);

    if (mouse.down || keys[' ']) fireWeapon();
  }

  // Hijack prompt check
  if (!player.car) {
    const nearCar = vehicles.some((c) => Math.hypot(c.x - player.x, c.z - player.z) < 4.8);
    promptBanner.classList.toggle('hidden', !nearCar);
  } else {
    promptBanner.classList.add('hidden');
  }

  // Spray Bay check
  if (Math.hypot(player.x - SPRAY_BAY.x, player.z - SPRAY_BAY.z) < SPRAY_BAY.radius) {
    if (player.wanted > 0 || player.hp < player.maxHp) {
      player.cash = Math.max(0, player.cash - Math.min(player.cash, 100));
      player.wanted = 0;
      player.hp = player.maxHp;
      if (player.car && !player.car.isCop) {
        player.car.mesh.userData.paintMat.color.setHex(CAR_SPECS[Math.floor(Math.random() * CAR_SPECS.length)].color);
      }
      spawnParticles(player.x, 1.5, player.z, 0x10b981, 12);
      playTone(620, 0.18, 'sine', 0.06);
    }
  }

  // Contract waypoint check
  if (contract && Math.hypot(player.x - contract.x, player.z - contract.z) < 4.2) {
    player.cash += contract.reward;
    player.contracts++;
    spawnParticles(contract.x, 1.5, contract.z, 0xf59e0b, 14);
    playTone(760, 0.2, 'triangle', 0.06);
    nextContract();
  }

  if (beaconGroup) {
    beaconGroup.rotation.y += dt * 1.6;
  }

  // Update Vehicles (AI & animations)
  let copNear = false;
  for (const c of vehicles) {
    if (c !== player.car) {
      if (c.isCop && player.wanted > 0 && c.occupied) {
        const dist = Math.hypot(player.x - c.x, player.z - c.z);
        if (dist < 52) copNear = true;
        const desired = Math.atan2(player.x - c.x, player.z - c.z);
        let diff = desired - c.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.rotY += Math.max(-2.2 * dt, Math.min(2.2 * dt, diff));
        c.speed = Math.min(18 + player.wanted * 1.5, c.speed + 12 * dt);
        c.x += Math.sin(c.rotY) * c.speed * dt;
        c.z += Math.cos(c.rotY) * c.speed * dt;
        if (resolveColliders(c, c.radius)) {
          c.rotY += 1.1;
          c.speed *= 0.4;
        }
        if (dist < 28 && Math.random() < dt * (0.4 + player.wanted * 0.25)) {
          const mesh = new THREE.Mesh(sharedBulletGeo, sharedBulletMat);
          mesh.position.set(c.x, 1.1, c.z);
          actorsGroup.add(mesh);
          bullets.push({
            mesh, x: c.x, y: 1.1, z: c.z,
            vx: Math.sin(desired) * 32, vz: Math.cos(desired) * 32,
            life: 1.0, fromPlayer: false,
          });
        }
      } else if (c.occupied) {
        c.speed = Math.min(9.5, c.speed + 6 * dt);
        c.x += Math.sin(c.rotY) * c.speed * dt;
        c.z += Math.cos(c.rotY) * c.speed * dt;
        if (c.x < -122 || c.x > 122 || c.z < -122 || c.z > 122 || resolveColliders(c, c.radius)) {
          c.rotY += Math.PI * 0.5;
          c.x += Math.sin(c.rotY) * 1.5;
          c.z += Math.cos(c.rotY) * 1.5;
        }
      } else {
        c.speed *= Math.pow(0.25, dt);
      }

      // Collision with player car
      if (player.car && Math.hypot(player.car.x - c.x, player.car.z - c.z) < 3.4) {
        const pushAng = Math.atan2(c.x - player.car.x, c.z - player.car.z);
        c.x += Math.sin(pushAng) * 1.2;
        c.z += Math.cos(pushAng) * 1.2;
        if (Math.abs(player.car.speed) > 9) {
          spawnParticles((c.x + player.car.x) * 0.5, 1.0, (c.z + player.car.z) * 0.5, 0xf59e0b, 6);
          if (c.isCop && player.wanted < 2) addWanted(1);
        }
        player.car.speed *= 0.68;
      }
    }

    c.mesh.position.set(c.x, 0, c.z);
    c.mesh.rotation.y = c.rotY;

    // Spin & steer 3D wheels
    c.wheelSpin += (c.speed / 0.36) * dt;
    for (const w of c.mesh.userData.wheels) {
      w.spinPivot.rotation.x = c.wheelSpin;
      if (w.isFront) w.steerPivot.rotation.y = c.steerAngle;
    }

    // Police lightbar flash
    if (c.isCop && c.mesh.userData.sirenRed) {
      const flash = Math.floor(elapsed * 8) % 2 === 0;
      c.mesh.userData.sirenRed.material.emissiveIntensity = flash ? 2.8 : 0.2;
      c.mesh.userData.sirenBlue.material.emissiveIntensity = flash ? 0.2 : 2.8;
    }
  }

  // Wanted cooldown
  if (player.wanted > 0) {
    if (copNear) player.heatTimer = 10;
    else {
      player.heatTimer -= dt;
      if (player.heatTimer <= 0) {
        player.wanted--;
        player.heatTimer = 7;
      }
    }
  }

  // Pedestrians
  for (const p of peds) {
    if (!p.alive) continue;
    p.turnTimer -= dt;
    if (p.turnTimer <= 0) {
      p.rotY += (Math.random() - 0.5) * 1.8;
      p.turnTimer = 2 + Math.random() * 4;
    }
    p.x += Math.sin(p.rotY) * p.speed * dt;
    p.z += Math.cos(p.rotY) * p.speed * dt;
    p.walkPhase += dt * 7.5;
    if (resolveColliders(p, 0.6)) p.rotY += Math.PI;

    p.mesh.position.set(p.x, 0, p.z);
    p.mesh.rotation.y = p.rotY;
    animateHuman(p.mesh, p.walkPhase, true, dt, false);

    if (player.car && Math.abs(player.car.speed) > 7 && Math.hypot(p.x - player.x, p.z - player.z) < 2.4) {
      p.alive = false;
      actorsGroup.remove(p.mesh);
      addWanted(1);
      spawnCash(p.x, p.z, 40 + Math.floor(Math.random() * 40));
      spawnParticles(p.x, 1.0, p.z, 0xef4444, 8);
    }
  }

  // Bullets
  for (const b of bullets) {
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.life -= dt;
    b.mesh.position.set(b.x, b.y, b.z);

    for (const box of world.buildingColliders) {
      if (b.x > box.minX && b.x < box.maxX && b.z > box.minZ && b.z < box.maxZ) {
        b.life = 0;
        spawnParticles(b.x, b.y, b.z, 0xfde047, 4);
        break;
      }
    }
    if (b.life <= 0) continue;

    if (b.fromPlayer) {
      for (const p of peds) {
        if (p.alive && Math.hypot(b.x - p.x, b.z - p.z) < 1.1) {
          p.alive = false;
          b.life = 0;
          actorsGroup.remove(p.mesh);
          addWanted(1);
          spawnCash(p.x, p.z, 45);
          spawnParticles(p.x, 1.0, p.z, 0xef4444, 8);
          break;
        }
      }
    } else if (Math.hypot(b.x - player.x, b.z - player.z) < (player.car ? 2.1 : 0.95)) {
      b.life = 0;
      player.hp = Math.max(0, player.hp - (player.car ? 5 : 11));
      spawnParticles(player.x, 1.1, player.z, 0xef4444, 6);
      if (player.hp <= 0) {
        endGame();
        return;
      }
    }
  }
  bullets = bullets.filter((b) => {
    if (b.life <= 0) {
      actorsGroup.remove(b.mesh);
      return false;
    }
    return true;
  });

  // Cash pickups
  pickups = pickups.filter((pk) => {
    pk.mesh.rotation.y += dt * 2.5;
    if (Math.hypot(pk.x - player.x, pk.z - player.z) < 2.6) {
      player.cash += pk.val;
      actorsGroup.remove(pk.mesh);
      playTone(880, 0.1, 'sine', 0.05);
      return false;
    }
    return true;
  });

  // Particles
  particles = particles.filter((pt) => {
    pt.life -= dt;
    pt.vy -= 14 * dt;
    pt.mesh.position.x += pt.vx * dt;
    pt.mesh.position.y = Math.max(0.1, pt.mesh.position.y + pt.vy * dt);
    pt.mesh.position.z += pt.vz * dt;
    if (pt.life <= 0) {
      actorsGroup.remove(pt.mesh);
      return false;
    }
    return true;
  });

  // Keep shadow frustum centered near player for razor-sharp shadows everywhere
  if (sunLight) {
    sunLight.position.set(player.x + 70, 105, player.z + 55);
    sunLight.target.position.set(player.x, 0, player.z);
  }

  // Smooth Third-Person Chase Camera
  const distBack = camMode === 'high' ? 22 : player.car ? 12.5 : 8.5;
  const heightUp = camMode === 'high' ? 19 : player.car ? 5.6 : 4.2;
  _vecA.set(
    player.x - Math.sin(camYaw) * distBack,
    heightUp,
    player.z - Math.cos(camYaw) * distBack
  );
  _vecB.set(player.x, player.car ? 1.5 : 1.7, player.z);

  camPosCurrent.x = THREE.MathUtils.damp(camPosCurrent.x, _vecA.x, 8, dt);
  camPosCurrent.y = THREE.MathUtils.damp(camPosCurrent.y, _vecA.y, 8, dt);
  camPosCurrent.z = THREE.MathUtils.damp(camPosCurrent.z, _vecA.z, 8, dt);

  camLookCurrent.x = THREE.MathUtils.damp(camLookCurrent.x, _vecB.x, 12, dt);
  camLookCurrent.y = THREE.MathUtils.damp(camLookCurrent.y, _vecB.y, 12, dt);
  camLookCurrent.z = THREE.MathUtils.damp(camLookCurrent.z, _vecB.z, 12, dt);

  camera.position.copy(camPosCurrent);
  camera.lookAt(camLookCurrent);

  const targetFov = player.car ? 60 + Math.min(16, Math.abs(player.car.speed) * 0.55) : 58;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
    camera.updateProjectionMatrix();
  }

  updateHUD();
}

function spawnCash(x, z, val) {
  const mesh = new THREE.Mesh(sharedCashGeo, sharedCashMat);
  mesh.position.set(x, 0.45, z);
  actorsGroup.add(mesh);
  pickups.push({ mesh, x, z, val });
}

function updateHUD() {
  cashEl.textContent = `$${player.cash.toLocaleString()}`;
  hpText.textContent = `${player.hp}%`;
  hpFill.style.width = `${player.hp}%`;
  contractsEl.textContent = String(player.contracts);

  let sHtml = '';
  for (let i = 1; i <= 5; i++) {
    sHtml += i <= player.wanted ? '<span class="lit">★</span>' : '★';
  }
  starsEl.innerHTML = sHtml;

  if (player.car) {
    const mph = Math.round(Math.abs(player.car.speed) * 4.2);
    vehicleEl.textContent = `${player.car.name} · ${mph} MPH`;
  } else {
    vehicleEl.textContent = 'On Foot · 0 MPH';
  }

  drawMinimap();
}

function drawMinimap() {
  const w = minimap.width;
  const h = minimap.height;
  mmCtx.fillStyle = '#111520';
  mmCtx.fillRect(0, 0, w, h);

  const toMapX = (wx) => ((wx - CITY_MIN) / (OCEAN_START + 30 - CITY_MIN)) * w;
  const toMapZ = (wz) => ((wz - CITY_MIN) / (136 - CITY_MIN)) * h;

  // Ocean strip
  mmCtx.fillStyle = '#0c4a6e';
  mmCtx.fillRect(toMapX(OCEAN_START), 0, w, h);
  mmCtx.fillStyle = '#a18757';
  mmCtx.fillRect(toMapX(BEACH_START), 0, toMapX(OCEAN_START) - toMapX(BEACH_START), h);

  // Roads
  mmCtx.strokeStyle = '#2b3242';
  mmCtx.lineWidth = 4;
  ROAD_COORDS.forEach((rc) => {
    const mx = toMapX(rc);
    const mz = toMapZ(rc);
    mmCtx.beginPath(); mmCtx.moveTo(mx, 0); mmCtx.lineTo(mx, h); mmCtx.stroke();
    mmCtx.beginPath(); mmCtx.moveTo(0, mz); mmCtx.lineTo(toMapX(BEACH_START), mz); mmCtx.stroke();
  });

  // Spray Bay
  mmCtx.fillStyle = '#10b981';
  mmCtx.beginPath();
  mmCtx.arc(toMapX(SPRAY_BAY.x), toMapZ(SPRAY_BAY.z), 4, 0, Math.PI * 2);
  mmCtx.fill();

  // Contract waypoint
  if (contract) {
    mmCtx.fillStyle = '#f59e0b';
    mmCtx.beginPath();
    mmCtx.arc(toMapX(contract.x), toMapZ(contract.z), 4.5, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // Police dots
  vehicles.forEach((v) => {
    if (!v.isCop) return;
    mmCtx.fillStyle = '#3b82f6';
    mmCtx.fillRect(toMapX(v.x) - 1.5, toMapZ(v.z) - 1.5, 3, 3);
  });

  // Player dot
  mmCtx.fillStyle = '#ff5a1f';
  mmCtx.beginPath();
  mmCtx.arc(toMapX(player.x), toMapZ(player.z), 4, 0, Math.PI * 2);
  mmCtx.fill();
}

function endGame() {
  running = false;
  ovTitle.textContent = player.wanted > 0 ? 'Busted' : 'Wasted';
  ovSub.textContent = `Cash: $${player.cash.toLocaleString()} · Contracts: ${player.contracts} · Peak Wanted: ${player.maxWanted}★`;
  startBtn.textContent = 'Respawn in Leonida';
  overlay.classList.remove('hidden');
}

function afterDraw(cb) {
  const gl = renderer.getContext();
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      frameId = window.setTimeout(poll, 5);
    } else {
      if (sync) gl.deleteSync(sync);
      frameId = window.setTimeout(cb, 80);
    }
  };
  frameId = window.setTimeout(poll, 5);
}

function tick() {
  const dt = Math.min(0.05, clock.getDelta());
  if (running && !paused) {
    update(dt);
  } else if (camera && !running) {
    // Gentle skyline orbit on title screen
    const a = clock.getElapsedTime() * 0.14;
    camera.position.set(Math.sin(a) * 65, 28, Math.cos(a) * 65);
    camera.lookAt(0, 6, 0);
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }

  if (isSoftwareGl) afterDraw(tick);
  else frameId = requestAnimationFrame(tick);
}

// Event Listeners
window.addEventListener('resize', () => {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
    e.preventDefault();
  }
  keys[e.key] = true;
  if ((e.key === 'f' || e.key === 'F') && !e.repeat) toggleVehicle();
  if ((e.key === 'h' || e.key === 'H') && !e.repeat) toggleDock();
  if ((e.key === 'm' || e.key === 'M') && !e.repeat) toggleAudio();
});

window.addEventListener('keyup', (e) => {
  keys[e.key] = false;
});

canvas.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) mouse.down = true;
});
window.addEventListener('mouseup', () => {
  mouse.down = false;
});

function toggleDock() {
  const collapsed = bottomDock.classList.toggle('is-collapsed');
  dockToggleBtn.textContent = collapsed ? '▴ Show Controls' : '▾ Hide Controls';
}

function toggleAudio() {
  muted = !muted;
  audioBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);
pauseBtn.addEventListener('click', () => {
  if (!running) return;
  paused = !paused;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
});
camBtn.addEventListener('click', () => {
  camMode = camMode === 'chase' ? 'high' : 'chase';
  camBtn.textContent = camMode === 'chase' ? 'Cam: Chase' : 'Cam: Aerial';
});
audioBtn.addEventListener('click', toggleAudio);
dockToggleBtn.addEventListener('click', toggleDock);

window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(frameId);
  clearTimeout(frameId);
  if (renderer) renderer.dispose();
});

tick();
