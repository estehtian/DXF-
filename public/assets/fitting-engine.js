// AGUSCAD — Virtual Fitting 3000 Physics, 2D-to-3D Panel & Fit Analysis Engine
// Pure ES module (zero DOM dependencies) for browser and node:test.

export const FABRIC_PRESETS = {
  cotton: {
    id: 'cotton',
    name: 'Cotton Woven',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 165,
    thicknessMm: 0.35,
    stretchStiffness: 0.90,
    shearStiffness: 0.72,
    bendStiffness: 0.32,
    damping: 0.985,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.12,
    defaultColor: '#2563eb',
    patternType: 'solid'
  },
  denim: {
    id: 'denim',
    name: 'Denim Twill',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 360,
    thicknessMm: 0.85,
    stretchStiffness: 0.96,
    shearStiffness: 0.88,
    bendStiffness: 0.68,
    damping: 0.982,
    roughness: 0.92,
    metalness: 0.02,
    sheen: 0.05,
    defaultColor: '#1e3a5f',
    patternType: 'twill'
  },
  polyester: {
    id: 'polyester',
    name: 'Polyester Plain',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 130,
    thicknessMm: 0.25,
    stretchStiffness: 0.86,
    shearStiffness: 0.66,
    bendStiffness: 0.28,
    damping: 0.988,
    roughness: 0.56,
    metalness: 0.04,
    sheen: 0.30,
    defaultColor: '#334155',
    patternType: 'solid'
  },
  jersey: {
    id: 'jersey',
    name: 'Jersey Knit',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 180,
    thicknessMm: 0.45,
    stretchStiffness: 0.58,
    shearStiffness: 0.44,
    bendStiffness: 0.16,
    damping: 0.986,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.08,
    defaultColor: '#0284c7',
    patternType: 'knit'
  },
  linen: {
    id: 'linen',
    name: 'Linen Weave',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 195,
    thicknessMm: 0.48,
    stretchStiffness: 0.93,
    shearStiffness: 0.80,
    bendStiffness: 0.46,
    damping: 0.984,
    roughness: 0.91,
    metalness: 0.0,
    sheen: 0.06,
    defaultColor: '#d6ccb8',
    patternType: 'solid'
  },
  knit: {
    id: 'knit',
    name: 'Heavy Rib Knit',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 290,
    thicknessMm: 1.15,
    stretchStiffness: 0.50,
    shearStiffness: 0.38,
    bendStiffness: 0.36,
    damping: 0.980,
    roughness: 0.95,
    metalness: 0.0,
    sheen: 0.04,
    defaultColor: '#374151',
    patternType: 'knit'
  },
  satin: {
    id: 'satin',
    name: 'Satin Charmeuse',
    note: 'Configurable simulation preset (not lab-measured).',
    densityGsm: 115,
    thicknessMm: 0.18,
    stretchStiffness: 0.84,
    shearStiffness: 0.50,
    bendStiffness: 0.10,
    damping: 0.990,
    roughness: 0.28,
    metalness: 0.08,
    sheen: 0.78,
    defaultColor: '#1d4ed8',
    patternType: 'satin'
  }
};

export const SIM_QUALITIES = {
  low: { id: 'low', label: 'Low', cols: 6, rows: 8, iterations: 3 },
  medium: { id: 'medium', label: 'Medium', cols: 9, rows: 12, iterations: 5 },
  high: { id: 'high', label: 'High', cols: 12, rows: 15, iterations: 8 }
};

export const SEAM_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#a855f7', '#ec4899', '#3b82f6'];

export const DEFAULT_AVATAR_MEASUREMENTS = {
  height: 168,
  shoulderWidth: 39,
  chest: 88,
  bust: 90,
  waist: 70,
  hip: 96,
  armLength: 58,
  sleeveLength: 59,
  neck: 35,
  inseam: 78,
  outseam: 102,
  thigh: 55,
  knee: 36,
  ankle: 22,
  footLength: 24
};

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function classifyPanelCategory(name = '', kind = '') {
  const s = `${name} ${kind}`.toUpperCase();
  if (/COLLAR|\bCLR\b|KERAH|NECK/.test(s)) return 'COLLAR';
  if (/CUFF|MANSET/.test(s)) return 'CUFF';
  if (/POCKET|\bPKT\b|SAKU/.test(s)) return 'POCKET';
  if (/SLEEVE|\bSLV\b|LENGAN|TANGAN/.test(s)) return 'SLEEVE';
  if (/PANT|TROUSER|LEG|CELANA|SKIRT|ROK/.test(s)) return 'LOWER';
  if (/WAISTBAND|\bWB\b/.test(s)) return 'WAISTBAND';
  if (/BACK|\bBK\b|BELAKANG/.test(s)) return 'BACK';
  if (/FRONT|\bFRT\b|DEPAN|BODICE/.test(s)) return 'FRONT';
  return 'OTHER';
}

// ---------- Parametric Avatar Collider Rig (meters, Y-up, floor at y=0) ----------

export function buildAvatarCollider(measurements = {}) {
  const m = { ...DEFAULT_AVATAR_MEASUREMENTS };
  for (const k of Object.keys(m)) {
    if (measurements[k] !== null && measurements[k] !== undefined && Number(measurements[k]) > 0) {
      m[k] = Number(measurements[k]);
    }
  }
  const h = num(m.height, 168) / 100; // meters
  const shoulderHalf = (num(m.shoulderWidth, 39) / 100) * 0.5;
  const chestR = (num(m.bust ?? m.chest, 90) / 100) / (2 * Math.PI);
  const waistR = (num(m.waist, 70) / 100) / (2 * Math.PI);
  const hipR = (num(m.hip, 96) / 100) / (2 * Math.PI);
  const neckR = (num(m.neck, 35) / 100) / (2 * Math.PI);
  const thighR = (num(m.thigh, 55) / 100) / (2 * Math.PI);
  const armLen = num(m.armLength, 58) / 100;

  // Approximate anatomical landmarks in meters (Y-up, standing on floor y=0)
  const crotchY = h * 0.46;
  const hipY = h * 0.53;
  const waistY = h * 0.625;
  const chestY = h * 0.725;
  const shoulderY = h * 0.825;
  const neckBaseY = h * 0.855;
  const headCenterY = h * 0.935;

  const torsoShapes = [
    { id: 'pelvis', type: 'ellipsoid', cx: 0, cy: hipY, cz: 0, rx: hipR * 1.24, ry: h * 0.085, rz: hipR * 0.84 },
    { id: 'waist', type: 'ellipsoid', cx: 0, cy: waistY, cz: 0, rx: waistR * 1.18, ry: h * 0.075, rz: waistR * 0.82 },
    { id: 'chest', type: 'ellipsoid', cx: 0, cy: chestY, cz: 0.012, rx: chestR * 1.22, ry: h * 0.085, rz: chestR * 0.86 },
    { id: 'upper_torso', type: 'ellipsoid', cx: 0, cy: (chestY + shoulderY) * 0.5, cz: 0.0, rx: shoulderHalf * 0.94, ry: h * 0.055, rz: chestR * 0.70 },
    { id: 'neck', type: 'cylinderY', cx: 0, cz: 0, yMin: shoulderY, yMax: neckBaseY + h * 0.045, r: neckR * 1.02 },
    { id: 'head', type: 'ellipsoid', cx: 0, cy: headCenterY, cz: 0.005, rx: h * 0.048, ry: h * 0.068, rz: h * 0.055 }
  ];

  // Slight natural A-pose outward angle for arms so sleeves drape naturally
  const armDx = shoulderHalf + 0.02;
  const elbowX = armDx + armLen * 0.14;
  const wristX = armDx + armLen * 0.25;
  const elbowY = shoulderY - armLen * 0.48;
  const wristY = shoulderY - armLen * 0.95;

  const limbs = [
    { id: 'arm_L', type: 'capsule', ax: -armDx, ay: shoulderY - 0.02, az: 0, bx: -wristX, by: wristY, bz: 0.02, r: Math.max(0.036, thighR * 0.42) },
    { id: 'arm_R', type: 'capsule', ax: armDx, ay: shoulderY - 0.02, az: 0, bx: wristX, by: wristY, bz: 0.02, r: Math.max(0.036, thighR * 0.42) },
    { id: 'leg_L', type: 'capsule', ax: -hipR * 0.56, ay: crotchY + 0.03, az: 0, bx: -hipR * 0.54, by: 0.06, bz: 0, r: Math.max(0.052, thighR * 0.88) },
    { id: 'leg_R', type: 'capsule', ax: hipR * 0.56, ay: crotchY + 0.03, az: 0, bx: hipR * 0.54, by: 0.06, bz: 0, r: Math.max(0.052, thighR * 0.88) }
  ];

  return {
    measurements: m,
    heightM: h,
    shoulderHalfM: shoulderHalf,
    chestR,
    waistR,
    hipR,
    neckR,
    thighR,
    armLenM: armLen,
    landmarks: { crotchY, hipY, waistY, chestY, shoulderY, neckBaseY, headCenterY, elbowX, wristX, elbowY, wristY, armDx },
    primitives: [...torsoShapes, ...limbs]
  };
}

export function projectPointOutsideCollider(px, py, pz, collider, marginM = 0.008) {
  let x = px;
  let y = py;
  let z = pz;
  let hit = false;
  let minSignedDist = Infinity;

  for (const pr of collider.primitives) {
    if (pr.type === 'ellipsoid') {
      const rx = pr.rx + marginM;
      const ry = pr.ry + marginM;
      const rz = pr.rz + marginM;
      const nx = (x - pr.cx) / rx;
      const ny = (y - pr.cy) / ry;
      const nz = (z - pr.cz) / rz;
      const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
      const signedEst = (d - 1) * Math.min(rx, rz);
      if (signedEst < minSignedDist) minSignedDist = signedEst;
      if (d < 1.0) {
        const s = d > 1e-6 ? 1.0 / d : 1.0;
        x = pr.cx + nx * s * rx;
        y = pr.cy + ny * s * ry;
        z = pr.cz + nz * s * rz;
        hit = true;
      }
    } else if (pr.type === 'cylinderY') {
      if (y >= pr.yMin - marginM && y <= pr.yMax + marginM) {
        const dx = x - pr.cx;
        const dz = z - pr.cz;
        const d = Math.hypot(dx, dz);
        const r = pr.r + marginM;
        const signedEst = d - r;
        if (signedEst < minSignedDist) minSignedDist = signedEst;
        if (d < r) {
          const s = d > 1e-6 ? r / d : r;
          x = pr.cx + dx * s;
          z = pr.cz + dz * s;
          hit = true;
        }
      }
    } else if (pr.type === 'capsule') {
      const abx = pr.bx - pr.ax;
      const aby = pr.by - pr.ay;
      const abz = pr.bz - pr.az;
      const ab2 = abx * abx + aby * aby + abz * abz;
      const t = ab2 > 1e-9 ? Math.max(0, Math.min(1, ((x - pr.ax) * abx + (y - pr.ay) * aby + (z - pr.az) * abz) / ab2)) : 0;
      const qx = pr.ax + abx * t;
      const qy = pr.ay + aby * t;
      const qz = pr.az + abz * t;
      const dx = x - qx;
      const dy = y - qy;
      const dz = z - qz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const r = pr.r + marginM;
      const signedEst = d - r;
      if (signedEst < minSignedDist) minSignedDist = signedEst;
      if (d < r) {
        const s = d > 1e-6 ? r / d : 1.0;
        x = qx + dx * s;
        y = qy + dy * s;
        z = qz + dz * s;
        hit = true;
      }
    }
  }

  // Floor constraint
  if (y < 0.01) {
    y = 0.01;
    hit = true;
  }

  return { x, y, z, hit, minSignedDist };
}

// ---------- Starter Parametric Garment Templates ----------

export function createStarterGarmentPanels(kind = 'shirt', measurements = {}) {
  const m = { ...DEFAULT_AVATAR_MEASUREMENTS, ...measurements };
  const chest = num(m.bust ?? m.chest, 90);
  const hip = num(m.hip, 96);
  const sleeveLen = num(m.sleeveLength, 56);
  const frontW = Math.round(((chest + 10) / 2) * 10) / 10; // half chest + ease
  const bodyH = kind === 'dress' ? 92 : (kind === 'jacket' ? 66 : 60);

  if (kind === 'trousers') {
    const legW = Math.round(((hip + 12) / 4) * 10) / 10;
    const legH = Math.round(num(m.outseam, 98));
    return buildGarmentPanelsFromPatterns([
      { id: 'st_pant_fl', name: 'FRONT LEFT', category: 'LOWER', side: 'front_L', w: legW, h: legH, poly: rectPoly(legW, legH) },
      { id: 'st_pant_fr', name: 'FRONT RIGHT', category: 'LOWER', side: 'front_R', w: legW, h: legH, poly: rectPoly(legW, legH) },
      { id: 'st_pant_bl', name: 'BACK LEFT', category: 'LOWER', side: 'back_L', w: legW + 2, h: legH, poly: rectPoly(legW + 2, legH) },
      { id: 'st_pant_br', name: 'BACK RIGHT', category: 'LOWER', side: 'back_R', w: legW + 2, h: legH, poly: rectPoly(legW + 2, legH) }
    ]);
  }

  const base = [
    { id: 'st_front', name: 'FRONT BODICE', category: 'FRONT', w: frontW, h: bodyH, poly: bodicePoly(frontW, bodyH, true) },
    { id: 'st_back', name: 'BACK BODICE', category: 'BACK', w: frontW, h: bodyH, poly: bodicePoly(frontW, bodyH, false) },
    { id: 'st_slv_l', name: 'SLEEVE LEFT', category: 'SLEEVE', side: 'L', w: Math.round(sleeveLen * 0.54), h: Math.round(sleeveLen * 0.88), poly: sleevePoly(sleeveLen * 0.54, sleeveLen * 0.88) },
    { id: 'st_slv_r', name: 'SLEEVE RIGHT', category: 'SLEEVE', side: 'R', w: Math.round(sleeveLen * 0.54), h: Math.round(sleeveLen * 0.88), poly: sleevePoly(sleeveLen * 0.54, sleeveLen * 0.88) },
    { id: 'st_collar', name: 'COLLAR BAND', category: 'COLLAR', w: Math.round(num(m.neck, 35) + 3), h: 5.5, poly: rectPoly(Math.round(num(m.neck, 35) + 3), 5.5) }
  ];

  if (kind === 'dress') {
    const skirtW = Math.round((hip + 22) / 2);
    base.push(
      { id: 'st_skirt_f', name: 'SKIRT FRONT', category: 'LOWER', side: 'front', w: skirtW, h: 48, poly: rectPoly(skirtW, 48) },
      { id: 'st_skirt_b', name: 'SKIRT BACK', category: 'LOWER', side: 'back', w: skirtW, h: 48, poly: rectPoly(skirtW, 48) }
    );
  }
  return buildGarmentPanelsFromPatterns(base);
}

function rectPoly(w, h) {
  return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
}

function bodicePoly(w, h, isFront) {
  const neckDip = isFront ? h * 0.10 : h * 0.04;
  return [
    { x: w * 0.12, y: 0 },
    { x: w * 0.34, y: neckDip },
    { x: w * 0.66, y: neckDip },
    { x: w * 0.88, y: 0 },
    { x: w, y: h * 0.24 },
    { x: w * 0.94, y: h * 0.60 },
    { x: w * 0.98, y: h },
    { x: w * 0.02, y: h },
    { x: w * 0.06, y: h * 0.60 },
    { x: 0, y: h * 0.24 }
  ];
}

function sleevePoly(w, h) {
  return [
    { x: w * 0.22, y: 0 },
    { x: w * 0.78, y: 0 },
    { x: w, y: h * 0.22 },
    { x: w * 0.76, y: h },
    { x: w * 0.24, y: h },
    { x: 0, y: h * 0.22 }
  ];
}

// ---------- 2D Pattern -> Construction Panels & Seams ----------

export function buildGarmentPanelsFromPatterns(patterns = []) {
  let cursorX = 12;
  let cursorY = 12;
  let rowH = 0;

  return (patterns || []).map((pat, idx) => {
    const poly = Array.isArray(pat.poly) && pat.poly.length >= 3
      ? pat.poly.map(p => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }))
      : rectPoly(num(pat.w, 30), num(pat.h, 40));

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of poly) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const normPoly = poly.map(p => ({ x: p.x - minX, y: p.y - minY }));
    let area2 = 0;
    for (let i = 0; i < normPoly.length; i++) {
      const a = normPoly[i];
      const b = normPoly[(i + 1) % normPoly.length];
      area2 += a.x * b.y - b.x * a.y;
    }
    const areaCm2 = Math.round(Math.abs(area2) * 5) / 10;

    const category = pat.category || classifyPanelCategory(pat.name, pat.kind);
    const side = pat.side || (/left|kiri|\bl\b/i.test(pat.name || '') ? 'L' : /right|kanan|\br\b/i.test(pat.name || '') ? 'R' : '');

    // Arrange neatly on the 2D Pattern Window grid
    if (cursorX + w > 190 && idx > 0) {
      cursorX = 12;
      cursorY += rowH + 14;
      rowH = 0;
    }
    const layoutX = Number.isFinite(Number(pat.layoutX)) ? Number(pat.layoutX) : cursorX;
    const layoutY = Number.isFinite(Number(pat.layoutY)) ? Number(pat.layoutY) : cursorY;
    cursorX += w + 14;
    if (h > rowH) rowH = h;

    return {
      id: pat.id || `pnl_${idx + 1}`,
      name: String(pat.name || `Panel ${idx + 1}`).trim(),
      category,
      side,
      poly: normPoly,
      w: Math.round(w * 10) / 10,
      h: Math.round(h * 10) / 10,
      areaCm2,
      layoutX,
      layoutY,
      sewingEdges: ['top', 'bottom', 'left', 'right']
    };
  });
}

export function detectDefaultSeams(panels = []) {
  const seams = [];
  let sIdx = 1;
  const front = panels.find(p => p.category === 'FRONT');
  const back = panels.find(p => p.category === 'BACK');
  const addSeam = (a, edgeA, b, edgeB, label) => {
    seams.push({
      id: `sm_${sIdx}`,
      panelAId: a.id,
      edgeA,
      panelBId: b.id,
      edgeB,
      label,
      color: SEAM_COLORS[(sIdx - 1) % SEAM_COLORS.length],
      active: true
    });
    sIdx++;
  };

  if (front && back) {
    addSeam(front, 'left', back, 'left', 'Side Seam L');
    addSeam(front, 'right', back, 'right', 'Side Seam R');
    addSeam(front, 'top', back, 'top', 'Shoulder Seam');
  }

  const lowerFL = panels.find(p => p.category === 'LOWER' && /front_l/i.test(p.side || ''));
  const lowerBL = panels.find(p => p.category === 'LOWER' && /back_l/i.test(p.side || ''));
  const lowerFR = panels.find(p => p.category === 'LOWER' && /front_r/i.test(p.side || ''));
  const lowerBR = panels.find(p => p.category === 'LOWER' && /back_r/i.test(p.side || ''));
  if (lowerFL && lowerBL) {
    addSeam(lowerFL, 'left', lowerBL, 'left', 'Outseam L');
    addSeam(lowerFL, 'right', lowerBL, 'right', 'Inseam L');
  }
  if (lowerFR && lowerBR) {
    addSeam(lowerFR, 'right', lowerBR, 'right', 'Outseam R');
    addSeam(lowerFR, 'left', lowerBR, 'left', 'Inseam R');
  }

  return seams;
}

// ---------- Cloth Physics Simulation (Position-Based Verlet) ----------

function panelEdgeIndices(grid, edge) {
  const { cols, rows } = grid;
  const idx = [];
  if (edge === 'top') {
    for (let c = 0; c <= cols; c++) idx.push(grid.offset + c);
  } else if (edge === 'bottom') {
    for (let c = 0; c <= cols; c++) idx.push(grid.offset + rows * (cols + 1) + c);
  } else if (edge === 'left') {
    for (let r = 0; r <= rows; r++) idx.push(grid.offset + r * (cols + 1));
  } else if (edge === 'right') {
    for (let r = 0; r <= rows; r++) idx.push(grid.offset + r * (cols + 1) + cols);
  }
  return idx;
}

function mapPanelVertexTo3D(panel, u, v, collider) {
  const lm = collider.landmarks;
  const wM = (panel.w / 100);
  const hM = (panel.h / 100);
  const cat = panel.category;

  if (cat === 'FRONT' || cat === 'BACK') {
    const isFront = cat === 'FRONT';
    const sign = isFront ? 1 : -1;
    // Wrap gently in a cylinder arc around the torso so seams start close together
    const theta = (u - 0.5) * Math.PI * 0.94;
    const baseR = collider.chestR * (1 - v * 0.14) + collider.waistR * (v * 0.14) + 0.032;
    const rx = Math.max(baseR * 1.24, wM / (Math.PI * 0.92));
    const rz = baseR * 0.92;
    const x = Math.sin(theta) * rx;
    const z = Math.cos(theta) * rz * sign + (isFront ? 0.012 : 0);
    const y = lm.shoulderY - v * Math.min(hM, collider.heightM * 0.44);
    const pinned = v === 0 && (u >= 0.10 && u <= 0.90);
    return { x, y, z, pinned };
  }

  if (cat === 'SLEEVE') {
    const isLeft = (panel.side === 'L') || /left|kiri/i.test(panel.name);
    const s = isLeft ? -1 : 1;
    const angle = u * Math.PI * 2;
    const r = Math.max(0.058, (wM / (2 * Math.PI)) * (1 - v * 0.34));
    const t = v;
    const cx = s * (lm.armDx + (lm.wristX - lm.armDx) * t);
    const cy = (lm.shoulderY - 0.03) + (lm.wristY - (lm.shoulderY - 0.03)) * t;
    const cz = 0.02 * t;
    return {
      x: cx + Math.cos(angle) * r * 0.45,
      y: cy,
      z: cz + Math.sin(angle) * r,
      pinned: v === 0
    };
  }

  if (cat === 'COLLAR') {
    const angle = (u - 0.5) * Math.PI * 1.85;
    const r = collider.neckR + 0.014;
    return {
      x: Math.sin(angle) * r,
      y: lm.shoulderY + 0.015 + (1 - v) * Math.min(hM, 0.06),
      z: Math.cos(angle) * r,
      pinned: v === 1
    };
  }

  if (cat === 'LOWER') {
    const isTrouserLeg = /_l|_r|left|right|leg|pant/i.test(`${panel.side} ${panel.name}`);
    if (isTrouserLeg) {
      const isFront = !/back|bl|br/i.test(`${panel.side} ${panel.name}`);
      const isLeft = /_l|left/i.test(`${panel.side} ${panel.name}`);
      const signZ = isFront ? 1 : -1;
      const signX = isLeft ? -1 : 1;
      const hipCx = signX * collider.hipR * 0.56;
      const theta = (u - 0.5) * Math.PI * 0.96;
      const legR = collider.thighR * (1 - v * 0.25) + 0.028;
      return {
        x: hipCx + Math.sin(theta) * legR * 1.05,
        y: lm.waistY - v * Math.min(hM, lm.waistY - 0.04),
        z: Math.cos(theta) * legR * signZ,
        pinned: v === 0
      };
    }
    const isFront = panel.side !== 'back';
    const sign = isFront ? 1 : -1;
    const theta = (u - 0.5) * Math.PI * 0.96;
    const r = collider.hipR * 1.18 + 0.032;
    return {
      x: Math.sin(theta) * r * 1.15,
      y: lm.waistY - v * Math.min(hM, 0.52),
      z: Math.cos(theta) * r * 0.88 * sign,
      pinned: v === 0
    };
  }

  // Generic decorative panel (pocket / cuff / other) placed cleanly in front of chest
  return {
    x: (u - 0.5) * Math.min(wM, 0.22) + 0.08,
    y: lm.chestY - v * Math.min(hM, 0.20),
    z: collider.chestR + 0.06,
    pinned: v === 0
  };
}

export function createClothSimulation(panels, seams, collider, fabricPreset, qualityId = 'medium') {
  const quality = SIM_QUALITIES[qualityId] || SIM_QUALITIES.medium;
  const fabric = fabricPreset || FABRIC_PRESETS.cotton;
  const cols = quality.cols;
  const rows = quality.rows;

  const particles = [];
  const springs = [];
  const seamConstraints = [];
  const triangles = [];
  const grids = [];

  for (const panel of panels || []) {
    const pCols = panel.category === 'COLLAR' ? Math.max(8, cols) : cols;
    const pRows = panel.category === 'COLLAR' ? 3 : rows;
    const offset = particles.length;
    const uvs = [];

    for (let r = 0; r <= pRows; r++) {
      const v = r / pRows;
      for (let c = 0; c <= pCols; c++) {
        const u = c / pCols;
        const pt = mapPanelVertexTo3D(panel, u, v, collider);
        particles.push({
          x: pt.x, y: pt.y, z: pt.z,
          px: pt.x, py: pt.y, pz: pt.z,
          rx: pt.x, ry: pt.y, rz: pt.z,
          invMass: pt.pinned ? 0 : 1,
          pinned: pt.pinned,
          panelId: panel.id,
          strain: 0,
          clearanceM: 0.02
        });
        uvs.push(u, 1 - v);
      }
    }

    const idxAt = (r, c) => offset + r * (pCols + 1) + c;
    const addSpring = (a, b, stiffness, kind) => {
      const pa = particles[a];
      const pb = particles[b];
      const rest = Math.max(0.002, Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z));
      springs.push({ a, b, rest, stiffness, kind });
    };

    for (let r = 0; r <= pRows; r++) {
      for (let c = 0; c <= pCols; c++) {
        const i = idxAt(r, c);
        if (c < pCols) addSpring(i, idxAt(r, c + 1), fabric.stretchStiffness, 'stretch');
        if (r < pRows) addSpring(i, idxAt(r + 1, c), fabric.stretchStiffness, 'stretch');
        if (c < pCols && r < pRows) {
          addSpring(i, idxAt(r + 1, c + 1), fabric.shearStiffness, 'shear');
          addSpring(idxAt(r, c + 1), idxAt(r + 1, c), fabric.shearStiffness, 'shear');
          triangles.push(i, idxAt(r + 1, c), idxAt(r, c + 1));
          triangles.push(idxAt(r, c + 1), idxAt(r + 1, c), idxAt(r + 1, c + 1));
        }
        if (c + 2 <= pCols) addSpring(i, idxAt(r, c + 2), fabric.bendStiffness, 'bend');
        if (r + 2 <= pRows) addSpring(i, idxAt(r + 2, c), fabric.bendStiffness, 'bend');
      }
    }

    grids.push({ panelId: panel.id, category: panel.category, cols: pCols, rows: pRows, offset, count: (pCols + 1) * (pRows + 1), uvs });
  }

  const gridMap = new Map(grids.map(g => [g.panelId, g]));
  for (const s of seams || []) {
    if (!s.active) continue;
    const gA = gridMap.get(s.panelAId);
    const gB = gridMap.get(s.panelBId);
    if (!gA || !gB) continue;
    const listA = panelEdgeIndices(gA, s.edgeA);
    const listB = panelEdgeIndices(gB, s.edgeB);
    const n = Math.min(listA.length, listB.length);
    for (let i = 0; i < n; i++) {
      seamConstraints.push({ a: listA[i], b: listB[i], targetDist: 0.008, color: s.color });
    }
  }

  return {
    particles,
    springs,
    seamConstraints,
    triangles,
    grids,
    collider,
    fabric: { ...fabric },
    quality,
    steps: 0,
    metrics: { maxStretchPct: 0, avgStretchPct: 0, minClearanceCm: 2.0, collisionCount: 0 }
  };
}

export function stepClothSimulation(sim, dt = 1 / 60) {
  if (!sim?.particles?.length) return sim;
  const clampedDt = Math.min(0.025, Math.max(0.004, Number(dt) || 1 / 60));
  const dt2 = clampedDt * clampedDt;
  const gravity = -9.81 * (0.35 + (sim.fabric.densityGsm || 165) / 600);
  const damping = Math.max(0.92, Math.min(0.996, sim.fabric.damping || 0.985));
  const marginM = 0.010 + (sim.fabric.thicknessMm || 0.35) / 1000;
  const pts = sim.particles;

  // Verlet integration
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.invMass === 0) continue;
    let vx = (p.x - p.px) * damping;
    let vy = (p.y - p.py) * damping;
    let vz = (p.z - p.pz) * damping;
    // Stabilize max step velocity
    const maxV = 0.04;
    vx = Math.max(-maxV, Math.min(maxV, vx));
    vy = Math.max(-maxV, Math.min(maxV, vy));
    vz = Math.max(-maxV, Math.min(maxV, vz));
    p.px = p.x; p.py = p.y; p.pz = p.z;
    p.x += vx;
    p.y += vy + gravity * dt2;
    p.z += vz;
  }

  // Constraint relaxation iterations
  const iters = sim.quality.iterations || 5;
  for (let it = 0; it < iters; it++) {
    // Fabric springs
    for (let i = 0; i < sim.springs.length; i++) {
      const sp = sim.springs[i];
      const a = pts[sp.a];
      const b = pts[sp.b];
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const diff = ((dist - sp.rest) / dist) * sp.stiffness;
      const corrX = dx * diff;
      const corrY = dy * diff;
      const corrZ = dz * diff;
      if (a.invMass > 0) {
        const wa = a.invMass / wSum;
        a.x += corrX * wa; a.y += corrY * wa; a.z += corrZ * wa;
      }
      if (b.invMass > 0) {
        const wb = b.invMass / wSum;
        b.x -= corrX * wb; b.y -= corrY * wb; b.z -= corrZ * wb;
      }
    }

    // Seam stitching constraints
    for (let i = 0; i < sim.seamConstraints.length; i++) {
      const sm = sim.seamConstraints[i];
      const a = pts[sm.a];
      const b = pts[sm.b];
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      if (dist > sm.targetDist) {
        const diff = ((dist - sm.targetDist) / dist) * 0.55;
        if (a.invMass > 0) {
          const wa = a.invMass / wSum;
          a.x += dx * diff * wa; a.y += dy * diff * wa; a.z += dz * diff * wa;
        }
        if (b.invMass > 0) {
          const wb = b.invMass / wSum;
          b.x -= dx * diff * wb; b.y -= dy * diff * wb; b.z -= dz * diff * wb;
        }
      }
    }

    // Avatar collider projection
    if (it === iters - 1 || it % 2 === 0) {
      let colCount = 0;
      let minClear = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const res = projectPointOutsideCollider(p.x, p.y, p.z, sim.collider, marginM);
        p.clearanceM = res.minSignedDist;
        if (res.minSignedDist < minClear) minClear = res.minSignedDist;
        if (res.hit) {
          p.x = res.x; p.y = res.y; p.z = res.z;
          colCount++;
        }
      }
      if (it === iters - 1) {
        sim.metrics.collisionCount = colCount;
        sim.metrics.minClearanceCm = Math.round(Math.max(0, minClear * 100) * 100) / 100;
      }
    }
  }

  // Compute stretch strain metrics
  for (let i = 0; i < pts.length; i++) pts[i].strain = 0;
  let stretchSum = 0;
  let stretchMax = 0;
  let stretchCount = 0;
  for (let i = 0; i < sim.springs.length; i++) {
    const sp = sim.springs[i];
    if (sp.kind !== 'stretch') continue;
    const a = pts[sp.a];
    const b = pts[sp.b];
    const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const pct = Math.max(0, ((dist - sp.rest) / sp.rest) * 100);
    stretchSum += pct;
    stretchCount++;
    if (pct > stretchMax) stretchMax = pct;
    if (pct > a.strain) a.strain = pct;
    if (pct > b.strain) b.strain = pct;
  }

  sim.metrics.avgStretchPct = stretchCount ? Math.round((stretchSum / stretchCount) * 100) / 100 : 0;
  sim.metrics.maxStretchPct = Math.round(stretchMax * 100) / 100;
  sim.steps++;
  return sim;
}

// ---------- Virtual Fit Analysis ----------

export function computeClothFitAnalysis(sim, collider, panels = []) {
  const m = collider?.measurements || DEFAULT_AVATAR_MEASUREMENTS;
  const front = panels.find(p => p.category === 'FRONT');
  const back = panels.find(p => p.category === 'BACK');
  const sleeve = panels.find(p => p.category === 'SLEEVE');
  const lower = panels.find(p => p.category === 'LOWER');

  const rows = [];
  const evalEase = (bodyCm, garmentCm, minOpt, maxOpt) => {
    if (bodyCm === null || garmentCm === null) return 'mismatch';
    const ease = garmentCm - bodyCm;
    if (ease < -0.5) return 'collision';
    if (ease < minOpt) return 'potential_tension';
    if (ease <= maxOpt) return 'clearance';
    return 'excess_ease';
  };

  if (front || back) {
    const gChest = front && back ? front.w + back.w : (front ? front.w * 2 : back.w * 2);
    const bChest = num(m.bust ?? m.chest, 90);
    const ease = Math.round((gChest - bChest) * 10) / 10;
    rows.push({
      zone: 'Chest / Bust',
      bodyCm: bChest,
      garmentCm: Math.round(gChest * 10) / 10,
      easeCm: ease,
      status: evalEase(bChest, gChest, 4, 16)
    });

    const gWaist = Math.round(gChest * 0.96 * 10) / 10;
    const bWaist = num(m.waist, 70);
    rows.push({
      zone: 'Waist',
      bodyCm: bWaist,
      garmentCm: gWaist,
      easeCm: Math.round((gWaist - bWaist) * 10) / 10,
      status: evalEase(bWaist, gWaist, 4, 28)
    });

    const gLen = front ? front.h : back.h;
    const idealLen = Math.round(num(m.height, 168) * 0.36);
    rows.push({
      zone: 'Body Length',
      bodyCm: idealLen,
      garmentCm: gLen,
      easeCm: Math.round((gLen - idealLen) * 10) / 10,
      status: Math.abs(gLen - idealLen) <= 10 ? 'clearance' : (gLen < idealLen - 10 ? 'potential_tension' : 'excess_ease')
    });
  }

  if (sleeve) {
    const bArm = num(m.sleeveLength ?? m.armLength, 58);
    const gArm = sleeve.h;
    rows.push({
      zone: 'Sleeve Length',
      bodyCm: bArm,
      garmentCm: gArm,
      easeCm: Math.round((gArm - bArm) * 10) / 10,
      status: Math.abs(gArm - bArm) <= 5 ? 'clearance' : (gArm < bArm - 5 ? 'potential_tension' : 'excess_ease')
    });
  }

  if (lower) {
    const bHip = num(m.hip, 96);
    const gHip = Math.round(lower.w * (panels.filter(p => p.category === 'LOWER').length >= 4 ? 4 : 2) * 10) / 10;
    rows.push({
      zone: 'Hip',
      bodyCm: bHip,
      garmentCm: gHip,
      easeCm: Math.round((gHip - bHip) * 10) / 10,
      status: evalEase(bHip, gHip, 3, 20)
    });
  }

  const metrics = sim?.metrics || { avgStretchPct: 0, maxStretchPct: 0, minClearanceCm: 0, collisionCount: 0 };
  if (metrics.maxStretchPct > 12) {
    rows.push({
      zone: 'Peak Cloth Strain',
      bodyCm: 0,
      garmentCm: metrics.maxStretchPct,
      easeCm: metrics.maxStretchPct,
      status: 'potential_tension'
    });
  }

  const hasCollision = rows.some(r => r.status === 'collision');
  const hasTension = rows.some(r => r.status === 'potential_tension');

  return {
    overall: hasCollision ? 'collision' : (hasTension ? 'potential_tension' : 'clearance'),
    rows,
    metrics,
    disclaimer: 'Engineering simulation estimate using parametric cloth physics and configurable fabric presets. Not a guarantee of physical fit.'
  };
}

// ---------- Project Schema, Revisions & AI Assistant ----------

export function createDefaultFittingProject(overrides = {}) {
  const now = new Date().toISOString();
  const measurements = { ...DEFAULT_AVATAR_MEASUREMENTS, ...(overrides.measurements || {}) };
  const panels = Array.isArray(overrides.panels) && overrides.panels.length
    ? overrides.panels
    : createStarterGarmentPanels('shirt', measurements);
  const seams = Array.isArray(overrides.seams) && overrides.seams.length
    ? overrides.seams
    : detectDefaultSeams(panels);

  return {
    schemaVersion: 'virtual-fitting-3000-v1',
    id: overrides.id || `vf_${Date.now().toString(36)}`,
    name: overrides.name || 'AGUSCAD Virtual Fitting',
    avatarProfile: overrides.avatarProfile || { name: 'Standard Dress Form', source: 'procedural', pose: 'standing' },
    measurements,
    panels,
    seams,
    fabricId: overrides.fabricId || 'cotton',
    fabricOverrides: overrides.fabricOverrides || { color: FABRIC_PRESETS.cotton.defaultColor, patternScale: 2, opacity: 1 },
    quality: overrides.quality || 'medium',
    variations: overrides.variations || { sleeveType: 'long', collarType: 'band', lengthDeltaCm: 0 },
    revisions: Array.isArray(overrides.revisions) ? overrides.revisions : [],
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now
  };
}

export function recordRevision(project, label = 'Snapshot') {
  const rev = {
    id: `rev_${Date.now().toString(36)}`,
    label,
    at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    fabricId: project.fabricId,
    fabricOverrides: { ...project.fabricOverrides },
    variations: { ...project.variations },
    panelCount: project.panels.length,
    seamCount: project.seams.length
  };
  project.revisions = [rev, ...(project.revisions || [])].slice(0, 20);
  return rev;
}

export function analyzeFittingDeterministic(project, fitReport) {
  const findings = [];
  const f = FABRIC_PRESETS[project.fabricId] || FABRIC_PRESETS.cotton;
  findings.push(`Active fabric preset: ${f.name} (${f.densityGsm} GSM, bend ${f.bendStiffness}).`);
  findings.push(`Cloth simulation metrics — avg strain: ${fitReport.metrics.avgStretchPct}%, peak strain: ${fitReport.metrics.maxStretchPct}%, min clearance: ${fitReport.metrics.minClearanceCm} cm.`);

  for (const r of fitReport.rows) {
    if (r.status === 'collision') {
      findings.push(`Alert (${r.zone}): Garment (${r.garmentCm} cm) is smaller than body (${r.bodyCm} cm). Increase pattern width or switch to higher-stretch knit.`);
    } else if (r.status === 'potential_tension') {
      findings.push(`Tension (${r.zone}): Tight ease (${r.easeCm} cm). Consider adding ease allowance along side seams.`);
    } else if (r.status === 'excess_ease') {
      findings.push(`Loose (${r.zone}): High ease (${r.easeCm} cm). Verify if relaxed silhouette is intentional.`);
    }
  }
  if (fitReport.overall === 'clearance') {
    findings.push('All monitored engineering zones are within target ease clearance.');
  }
  return { summary: findings.join(' '), findings, overall: fitReport.overall };
}
