import * as THREE from 'three';

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const SHIRT_COLORS = [0xff5a1f, 0x0ea5e9, 0xf43f5e, 0xf59e0b, 0x10b981, 0xf8fafc, 0x8b5cf6];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x27272a, 0x475569, 0x78716c];

// Shared unit geometries for humans to keep draw calls fast
const GEO = {
  shoe: new THREE.BoxGeometry(0.16, 0.1, 0.28),
  leg: new THREE.CylinderGeometry(0.08, 0.065, 0.68, 8),
  torso: new THREE.BoxGeometry(0.46, 0.62, 0.26),
  collar: new THREE.BoxGeometry(0.32, 0.1, 0.28),
  arm: new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8),
  hand: new THREE.SphereGeometry(0.06, 8, 8),
  neck: new THREE.CylinderGeometry(0.07, 0.08, 0.12, 8),
  head: new THREE.SphereGeometry(0.16, 14, 12),
  hair: new THREE.SphereGeometry(0.168, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
  sunglasses: new THREE.BoxGeometry(0.24, 0.055, 0.08),
  pistolBody: new THREE.BoxGeometry(0.05, 0.1, 0.24),
};

/**
 * Builds an articulated 12-part 3D human character grounded at y = 0.
 * Exposes limb pivots in userData.limbs for walk/run animation.
 */
export function createHumanModel({ isPlayer = false, isCop = false, seed = 0 } = {}) {
  const group = new THREE.Group();

  const skinColor = isPlayer ? 0xe0ac69 : SKIN_TONES[seed % SKIN_TONES.length];
  const shirtColor = isPlayer ? 0xff5a1f : isCop ? 0x1e3a8a : SHIRT_COLORS[seed % SHIRT_COLORS.length];
  const pantsColor = isPlayer ? 0x1e293b : isCop ? 0x0f172a : PANTS_COLORS[seed % PANTS_COLORS.length];
  const hairColor = isCop ? 0x111827 : [0x1c1917, 0x451a03, 0x713f12, 0x09090b][seed % 4];

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.68, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.55, metalness: 0.1 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.88, metalness: 0.02 });

  // Left Leg pivot at hip (y = 0.78)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.78, 0);
  const lLeg = new THREE.Mesh(GEO.leg, pantsMat);
  lLeg.position.y = -0.34;
  lLeg.castShadow = true;
  const lShoe = new THREE.Mesh(GEO.shoe, isCop ? pantsMat : shoeMat);
  lShoe.position.set(0, -0.73, 0.05);
  lShoe.castShadow = true;
  leftLegPivot.add(lLeg, lShoe);

  // Right Leg pivot at hip (y = 0.78)
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.78, 0);
  const rLeg = new THREE.Mesh(GEO.leg, pantsMat);
  rLeg.position.y = -0.34;
  rLeg.castShadow = true;
  const rShoe = new THREE.Mesh(GEO.shoe, isCop ? pantsMat : shoeMat);
  rShoe.position.set(0, -0.73, 0.05);
  rShoe.castShadow = true;
  rightLegPivot.add(rLeg, rShoe);

  // Torso
  const torso = new THREE.Mesh(GEO.torso, shirtMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  torso.receiveShadow = true;

  const collar = new THREE.Mesh(
    GEO.collar,
    new THREE.MeshStandardMaterial({ color: isPlayer ? 0xfef3c7 : isCop ? 0xfacc15 : 0xf4f4f5, roughness: 0.7 })
  );
  collar.position.set(0, 1.38, 0);

  // Left Arm pivot at shoulder (y = 1.34)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.3, 1.34, 0);
  const lArm = new THREE.Mesh(GEO.arm, shirtMat);
  lArm.position.y = -0.26;
  lArm.castShadow = true;
  const lHand = new THREE.Mesh(GEO.hand, skinMat);
  lHand.position.y = -0.56;
  leftArmPivot.add(lArm, lHand);

  // Right Arm pivot at shoulder
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.3, 1.34, 0);
  const rArm = new THREE.Mesh(GEO.arm, shirtMat);
  rArm.position.y = -0.26;
  rArm.castShadow = true;
  const rHand = new THREE.Mesh(GEO.hand, skinMat);
  rHand.position.y = -0.56;
  rightArmPivot.add(rArm, rHand);

  if (isPlayer || isCop) {
    const gun = new THREE.Mesh(
      GEO.pistolBody,
      new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.85, roughness: 0.3 })
    );
    gun.position.set(0, -0.55, 0.14);
    rightArmPivot.add(gun);
  }

  // Head assembly
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0);
  const neck = new THREE.Mesh(GEO.neck, skinMat);
  neck.position.y = 0.04;
  const head = new THREE.Mesh(GEO.head, skinMat);
  head.position.y = 0.2;
  head.castShadow = true;

  const hair = new THREE.Mesh(GEO.hair, hairMat);
  hair.position.y = 0.215;
  hair.rotation.x = -0.15;

  const shades = new THREE.Mesh(
    GEO.sunglasses,
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.15, metalness: 0.8 })
  );
  shades.position.set(0, 0.21, 0.14);

  headPivot.add(neck, head, hair, shades);

  if (isCop) {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.3 })
    );
    visor.position.set(0, 0.31, 0.14);
    headPivot.add(visor);
  }

  group.add(leftLegPivot, rightLegPivot, torso, collar, leftArmPivot, rightArmPivot, headPivot);
  group.userData.limbs = { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot, headPivot };
  return group;
}

/**
 * Builds a composite 11-part 3D Vehicle using extruded sports profile,
 * tinted glass greenhouse, spinning wheels, spoiler/lightbar, and glowing lamps.
 * Forward direction is +Z.
 */
export function createVehicleModel(spec, mats, isCop = false) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: isCop ? 0x18181b : spec.color,
    roughness: 0.28,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: isCop ? 0xf8fafc : spec.accent,
    roughness: 0.35,
    metalness: 0.4,
  });

  const length = spec.length || 4.4;
  const width = spec.width || 2.05;

  // 1. Primary sculpted side profile extruded along X then centered
  const shape = new THREE.Shape();
  const hl = length / 2;
  shape.moveTo(-hl, 0.28);
  shape.lineTo(hl, 0.28);
  shape.lineTo(hl, 0.68);
  shape.lineTo(hl * 0.62, 0.84);
  shape.lineTo(hl * 0.28, 1.32);
  shape.lineTo(-hl * 0.42, 1.32);
  shape.lineTo(-hl * 0.78, 0.88);
  shape.lineTo(-hl, 0.82);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.18,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  bodyGeo.center();
  // Rotate so length is along +Z and width is along X
  bodyGeo.rotateY(-Math.PI / 2);

  const chassis = new THREE.Mesh(bodyGeo, paintMat);
  chassis.position.y = 0.82;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // 2. Cop white doors / racing stripe accent band
  const doorBand = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.02, 0.36, length * 0.42),
    trimMat
  );
  doorBand.position.set(0, 0.64, 0.02);
  bodyGroup.add(doorBand);

  // 3. Tinted greenhouse glass wrap
  const cabinGlass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.24, 0.42, length * 0.44),
    mats.glassMat
  );
  cabinGlass.position.set(0, 1.13, -0.1);
  bodyGroup.add(cabinGlass);

  // 4. Front & rear bumpers + grille
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.22), mats.concreteMat);
  frontBumper.position.set(0, 0.36, hl - 0.04);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.22), mats.concreteMat);
  rearBumper.position.set(0, 0.36, -hl + 0.04);
  bodyGroup.add(frontBumper, rearBumper);

  // 5. Headlights & Taillights
  [-0.68, 0.68].forEach((lx) => {
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.1), mats.headlightMat);
    headL.position.set(lx, 0.64, hl + 0.01);
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.1), mats.taillightMat);
    tailL.position.set(lx, 0.68, -hl - 0.01);
    bodyGroup.add(headL, tailL);
  });

  // 6. Side mirrors
  [-width / 2 - 0.06, width / 2 + 0.06].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.14), paintMat);
    mirror.position.set(mx, 0.96, 0.55);
    bodyGroup.add(mirror);
  });

  // 7. Spoiler on sports/muscle or Lightbar on Police Cruiser
  let sirenRed = null;
  let sirenBlue = null;
  if (isCop) {
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.24), mats.concreteMat);
    barBase.position.set(0, 1.42, -0.05);
    sirenRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.11, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 })
    );
    sirenRed.position.set(-0.32, 1.44, -0.05);
    sirenBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.11, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.5 })
    );
    sirenBlue.position.set(0.32, 1.44, -0.05);
    bodyGroup.add(barBase, sirenRed, sirenBlue);
  } else if (spec.spoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.07, 0.34), paintMat);
    wing.position.set(0, 1.06, -hl + 0.24);
    bodyGroup.add(wing);
  }

  // 8. Four Wheel Assemblies (tire + alloy hub) pivoted for steering & spin
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheels = [];
  const wheelOffsets = [
    [-width / 2 + 0.05, 0.36, hl * 0.62, true],
    [width / 2 - 0.05, 0.36, hl * 0.62, true],
    [-width / 2 + 0.05, 0.36, -hl * 0.62, false],
    [width / 2 - 0.05, 0.36, -hl * 0.62, false],
  ];

  wheelOffsets.forEach(([wx, wy, wz, isFront]) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    const spinPivot = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, mats.tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, mats.chromeMat);
    spinPivot.add(tire, rim);
    steerPivot.add(spinPivot);
    root.add(steerPivot);
    wheels.push({ steerPivot, spinPivot, isFront });
  });

  root.userData.bodyGroup = bodyGroup;
  root.userData.wheels = wheels;
  root.userData.sirenRed = sirenRed;
  root.userData.sirenBlue = sirenBlue;
  root.userData.paintMat = paintMat;
  return root;
}

/**
 * Builds a detailed multi-story coastal building grounded at y = 0.
 */
export function createBuildingGroup(bx, bz, bw, bd, height, styleIdx, mats, hasPool = false) {
  const group = new THREE.Group();
  group.position.set(bx, 0, bz);

  const facadeMat = mats.facades[styleIdx % mats.facades.length];
  const accentColors = [0x38bdf8, 0xff5a1f, 0x10b981, 0xf59e0b];
  const neonMat = new THREE.MeshStandardMaterial({
    color: accentColors[styleIdx % accentColors.length],
    emissive: accentColors[styleIdx % accentColors.length],
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });

  // 1. Ground-floor retail podium + overhanging awning
  const podiumH = 4.2;
  const podium = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.6, podiumH, bd + 0.6), mats.concreteMat);
  podium.position.y = podiumH / 2;
  podium.castShadow = true;
  podium.receiveShadow = true;
  group.add(podium);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(bw + 1.5, 0.35, bd + 1.5), neonMat);
  awning.position.y = podiumH + 0.15;
  group.add(awning);

  // 2. Main tower shaft
  const shaftH = height - podiumH;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(bw, shaftH, bd), facadeMat);
  shaft.position.y = podiumH + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // 3. Stepped upper architectural setback on taller towers
  let topY = height;
  if (height > 26) {
    const tierH = 6.5;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, tierH, bd * 0.72), facadeMat);
    tier.position.y = height + tierH / 2;
    tier.castShadow = true;
    tier.receiveShadow = true;
    group.add(tier);
    topY += tierH;
  }

  // 4. Rooftop parapet + HVAC unit / penthouse / pool
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw * (height > 26 ? 0.74 : 1.02), 0.7, bd * (height > 26 ? 0.74 : 1.02)), mats.roofMat);
  parapet.position.y = topY + 0.35;
  parapet.receiveShadow = true;
  group.add(parapet);

  const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.2), mats.concreteMat);
  hvac.position.set(-bw * 0.16, topY + 1.0, -bd * 0.14);
  hvac.castShadow = true;
  group.add(hvac);

  if (hasPool) {
    const pool = new THREE.Mesh(
      new THREE.BoxGeometry(bw * 0.45, 0.22, bd * 0.36),
      new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.1, clearcoat: 1 })
    );
    pool.position.set(bw * 0.12, topY + 0.75, bd * 0.12);
    group.add(pool);
  } else if (height > 28) {
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 6, 8), mats.chromeMat);
    spire.position.set(0, topY + 3.5, 0);
    group.add(spire);
  }

  return group;
}

/**
 * Builds a multi-part 3D coastal palm tree grounded at y = 0.
 */
export function createPalmTree(x, z, scale, mats) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Curved 3-segment trunk
  const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 3.2, 8), mats.trunkMat);
  seg1.position.y = 1.6;
  seg1.rotation.z = 0.06;
  seg1.castShadow = true;

  const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.0, 8), mats.trunkMat);
  seg2.position.set(-0.18, 4.5, 0);
  seg2.rotation.z = 0.1;
  seg2.castShadow = true;

  const crown = new THREE.Group();
  crown.position.set(-0.34, 5.9, 0);

  for (let i = 0; i < 7; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.4, 5), mats.frondMat);
    frond.scale.set(1, 1, 0.18);
    const angle = (i / 7) * Math.PI * 2;
    frond.rotation.y = angle;
    frond.rotation.x = 1.15;
    frond.position.set(Math.sin(angle) * 1.4, -0.25, Math.cos(angle) * 1.4);
    frond.castShadow = true;
    crown.add(frond);
  }

  group.add(seg1, seg2, crown);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Builds a coastal streetlight grounded at y = 0.
 */
export function createStreetLight(x, z, rotY, mats) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 5.6, 8), mats.chromeMat);
  pole.position.y = 2.8;
  pole.castShadow = true;

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), mats.chromeMat);
  arm.position.set(0, 5.55, 0.7);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.45), mats.headlightMat);
  bulb.position.set(0, 5.48, 1.35);

  g.add(pole, arm, bulb);
  return g;
}
