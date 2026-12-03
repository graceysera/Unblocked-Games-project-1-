import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, renderer, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (renderer) {
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  tex.needsUpdate = true;
  return tex;
}

export function createRoadTexture(renderer) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#20242e';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 26 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 9})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Sidewalk curb edge highlights
  ctx.fillStyle = '#333a4a';
  ctx.fillRect(0, 0, 10, 256);
  ctx.fillRect(246, 0, 10, 256);

  // Double yellow center line
  ctx.fillStyle = '#eab308';
  ctx.fillRect(123, 0, 3, 256);
  ctx.fillRect(130, 0, 3, 256);

  // Dashed lane lines
  ctx.fillStyle = 'rgba(244, 244, 245, 0.55)';
  for (let y = 12; y < 256; y += 48) {
    ctx.fillRect(62, y, 3, 24);
    ctx.fillRect(191, y, 3, 24);
  }

  return finalizeTexture(c, renderer, 1, 1);
}

export function createSidewalkTexture(renderer) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#6c7382';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    const v = 95 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  ctx.strokeStyle = 'rgba(20, 24, 32, 0.35)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
  }

  return finalizeTexture(c, renderer, 24, 24);
}

export function createSandTexture(renderer) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9b980';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const warm = 195 + Math.floor(Math.random() * 36);
    ctx.fillStyle = `rgb(${warm},${warm - 30},${warm - 85})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  return finalizeTexture(c, renderer, 6, 36);
}

export function createBuildingFacadeTexture(styleIndex, renderer) {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');

  const themes = [
    { wall: '#2a3444', frame: '#1b2330', lit: '#fde68a', dark: '#142030', accent: '#38bdf8' },
    { wall: '#e2c9b0', frame: '#b49478', lit: '#fef3c7', dark: '#374151', accent: '#ff5a1f' },
    { wall: '#363b48', frame: '#232732', lit: '#fcd34d', dark: '#181c26', accent: '#10b981' },
    { wall: '#c7b8c9', frame: '#8c7a91', lit: '#fef08a', dark: '#272438', accent: '#f59e0b' },
  ];
  const t = themes[styleIndex % themes.length];

  ctx.fillStyle = t.wall;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical pilasters
  ctx.fillStyle = t.frame;
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 8, 512);
  }

  // Floors & window panes
  const rows = 10;
  const cols = 4;
  const cellW = 64;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal floor slab
    ctx.fillStyle = t.frame;
    ctx.fillRect(0, r * cellH, 256, 6);

    for (let col = 0; col < cols; col++) {
      const wx = col * cellW + 13;
      const wy = r * cellH + 11;
      const ww = 38;
      const wh = cellH - 18;

      const isLit = ((r * 7 + col * 13 + styleIndex * 5) % 5) < 2;
      ctx.fillStyle = isLit ? t.lit : t.dark;
      ctx.fillRect(wx, wy, ww, wh);

      // Window reflection diagonal highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(wx + 3, wy + 3, 6, wh - 6);

      // Mullion crossbars
      ctx.fillStyle = t.frame;
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
    }
  }

  // Ground-floor lobby accent strip
  ctx.fillStyle = t.accent;
  ctx.fillRect(0, 512 - 48, 256, 4);

  return finalizeTexture(c, renderer, 2, 2);
}

export function createMaterialLibrary(renderer) {
  const roadTex = createRoadTexture(renderer);
  const sidewalkTex = createSidewalkTexture(renderer);
  const sandTex = createSandTexture(renderer);

  const facades = [0, 1, 2, 3].map((idx) => {
    const tex = createBuildingFacadeTexture(idx, renderer);
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: idx === 0 ? 0.3 : 0.72,
      metalness: idx === 0 ? 0.45 : 0.08,
    });
  });

  return {
    roadMat: new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.86,
      metalness: 0.05,
    }),
    sidewalkMat: new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.9,
      metalness: 0.04,
    }),
    sandMat: new THREE.MeshStandardMaterial({
      map: sandTex,
      roughness: 0.94,
      metalness: 0.02,
    }),
    oceanMat: new THREE.MeshPhysicalMaterial({
      color: 0x0e7490,
      roughness: 0.15,
      metalness: 0.1,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.9,
    }),
    facades,
    roofMat: new THREE.MeshStandardMaterial({
      color: 0x3f4654,
      roughness: 0.88,
      metalness: 0.1,
    }),
    concreteMat: new THREE.MeshStandardMaterial({
      color: 0x525866,
      roughness: 0.85,
      metalness: 0.08,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x17191f,
      roughness: 0.92,
      metalness: 0.05,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.22,
      metalness: 0.9,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x111827,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
    headlightMat: new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
    taillightMat: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
    woodMat: new THREE.MeshStandardMaterial({
      color: 0x7c5c3e,
      roughness: 0.88,
      metalness: 0.04,
    }),
    trunkMat: new THREE.MeshStandardMaterial({
      color: 0x6b4f35,
      roughness: 0.92,
      metalness: 0.02,
    }),
    frondMat: new THREE.MeshStandardMaterial({
      color: 0x1f7a3e,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  };
}
