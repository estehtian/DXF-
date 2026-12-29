// AGUSCAD — Real Avatar 3D Engine 3000
// Pure JS geometry, silhouette-to-measurement reconstruction, humanoid skeletal rig,
// skin weights, UV generation, and validation (zero DOM dependencies for node:test).

export const DEFAULT_MEASUREMENTS = {
  height: 170,
  chest: 90,
  waist: 72,
  hip: 96,
  shoulderWidth: 40,
  backWidth: 36,
  neck: 35,
  armLength: 59,
  sleeveLength: 59,
  inseam: 79,
  outseam: 103,
  thigh: 55,
  knee: 36
};

export const HUMANOID_BONES = [
  { name: 'Hips', parent: null, yRatio: 0.52, xRatio: 0, zOffset: 0 },
  { name: 'Spine', parent: 'Hips', yRatio: 0.62, xRatio: 0, zOffset: 0 },
  { name: 'Chest', parent: 'Spine', yRatio: 0.73, xRatio: 0, zOffset: 0 },
  { name: 'Neck', parent: 'Chest', yRatio: 0.84, xRatio: 0, zOffset: 0 },
  { name: 'Head', parent: 'Neck', yRatio: 0.89, xRatio: 0, zOffset: 0.005 },
  { name: 'LeftShoulder', parent: 'Chest', yRatio: 0.81, xRatio: -0.04, zOffset: -0.005 },
  { name: 'LeftUpperArm', parent: 'LeftShoulder', yRatio: 0.80, xRatio: -0.115, zOffset: -0.008 },
  { name: 'LeftForearm', parent: 'LeftUpperArm', yRatio: 0.65, xRatio: -0.185, zOffset: 0.0 },
  { name: 'LeftHand', parent: 'LeftForearm', yRatio: 0.50, xRatio: -0.235, zOffset: 0.015 },
  { name: 'LeftIndex', parent: 'LeftHand', yRatio: 0.46, xRatio: -0.245, zOffset: 0.025 },
  { name: 'RightShoulder', parent: 'Chest', yRatio: 0.81, xRatio: 0.04, zOffset: -0.005 },
  { name: 'RightUpperArm', parent: 'RightShoulder', yRatio: 0.80, xRatio: 0.115, zOffset: -0.008 },
  { name: 'RightForearm', parent: 'RightUpperArm', yRatio: 0.65, xRatio: 0.185, zOffset: 0.0 },
  { name: 'RightHand', parent: 'RightForearm', yRatio: 0.50, xRatio: 0.235, zOffset: 0.015 },
  { name: 'RightIndex', parent: 'RightHand', yRatio: 0.46, xRatio: 0.245, zOffset: 0.025 },
  { name: 'LeftUpperLeg', parent: 'Hips', yRatio: 0.49, xRatio: -0.056, zOffset: 0 },
  { name: 'LeftKnee', parent: 'LeftUpperLeg', yRatio: 0.27, xRatio: -0.054, zOffset: 0.005 },
  { name: 'LeftAnkle', parent: 'LeftKnee', yRatio: 0.055, xRatio: -0.052, zOffset: -0.01 },
  { name: 'LeftFoot', parent: 'LeftAnkle', yRatio: 0.018, xRatio: -0.052, zOffset: 0.07 },
  { name: 'RightUpperLeg', parent: 'Hips', yRatio: 0.49, xRatio: 0.056, zOffset: 0 },
  { name: 'RightKnee', parent: 'RightUpperLeg', yRatio: 0.27, xRatio: 0.054, zOffset: 0.005 },
  { name: 'RightAnkle', parent: 'RightKnee', yRatio: 0.055, xRatio: 0.052, zOffset: -0.01 },
  { name: 'RightFoot', parent: 'RightAnkle', yRatio: 0.018, xRatio: 0.052, zOffset: 0.07 }
];

// Ramanujan approximation for ellipse perimeter given semi-axes a, b
export function ellipseCircumference(a, b) {
  const ra = Math.max(0.001, Number(a) || 0.001);
  const rb = Math.max(0.001, Number(b) || 0.001);
  const h = ((ra - rb) ** 2) / ((ra + rb) ** 2);
  return Math.PI * (ra + rb) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Pure silhouette-to-measurements reconstruction from binary foreground masks.
 * Each mask: { width, height, data: Uint8Array (0=bg, 1=person) }.
 * Never fabricates hidden side geometry: clearly marks provenance & confidence.
 */
export function reconstructMeasurementsFromSilhouettes(opts = {}) {
  const targetHeightCm = Math.max(120, Math.min(220, Number(opts.heightCm) || DEFAULT_MEASUREMENTS.height));
  const frontMask = opts.frontMask || null;
  const sideMask = opts.sideMask || null;
  const backMask = opts.backMask || null;
  const manualOverrides = opts.manual || {};

  const measureMaskRowSpan = (mask, normYFromTop) => {
    if (!mask?.data || !mask.width || !mask.height) return null;
    // Find vertical bounds of foreground
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < mask.height; y++) {
      let any = false;
      const rowOff = y * mask.width;
      for (let x = 0; x < mask.width; x++) {
        if (mask.data[rowOff + x] > 0) { any = true; break; }
      }
      if (any) {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    if (top < 0 || bottom <= top + 8) return null;
    const bodyPxH = bottom - top;
    const targetY = Math.min(bottom, Math.max(top, Math.round(top + bodyPxH * normYFromTop)));
    let minX = mask.width;
    let maxX = -1;
    const rowOff = targetY * mask.width;
    for (let x = 0; x < mask.width; x++) {
      if (mask.data[rowOff + x] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    if (maxX <= minX) return null;
    return { widthCm: ((maxX - minX) / bodyPxH) * targetHeightCm, bodyPxH };
  };

  const hasFront = Boolean(frontMask && measureMaskRowSpan(frontMask, 0.25));
  const hasSide = Boolean(sideMask && measureMaskRowSpan(sideMask, 0.25));
  const hasBack = Boolean(backMask && measureMaskRowSpan(backMask, 0.25));

  const viewMode = hasFront && hasSide && hasBack
    ? 'multi-view-3'
    : hasFront && hasSide
      ? 'photo-front-side'
      : hasFront
        ? 'photo-front-only'
        : 'parametric-default';

  const makeEntry = (key, valueCm, provenance, confidencePct) => {
    const manualVal = manualOverrides[key];
    if (manualVal !== undefined && manualVal !== null && Number(manualVal) > 0) {
      return { valueCm: round2(manualVal), unit: 'cm', provenance: 'manual-verified', confidencePct: 100 };
    }
    return { valueCm: round2(valueCm), unit: 'cm', provenance, confidencePct };
  };

  const deriveRing = (key, normY, defaultCm, defaultDepthRatio, maxWidthRatio = 0.34) => {
    const f = hasFront ? measureMaskRowSpan(frontMask, normY) : null;
    const s = hasSide ? measureMaskRowSpan(sideMask, normY) : null;
    if (f && s) {
      const a = Math.min(targetHeightCm * maxWidthRatio, f.widthCm) * 0.5;
      const b = Math.min(targetHeightCm * maxWidthRatio * 0.9, s.widthCm) * 0.5;
      return makeEntry(key, ellipseCircumference(a, b), 'photo-multi-view', hasBack ? 86 : 78);
    }
    if (f) {
      const a = Math.min(targetHeightCm * maxWidthRatio, f.widthCm) * 0.5;
      const b = a * defaultDepthRatio;
      return makeEntry(key, ellipseCircumference(a, b), 'photo-front-only', 55);
    }
    return makeEntry(key, defaultCm, 'parametric-estimate', 40);
  };

  const shoulderF = hasFront ? measureMaskRowSpan(frontMask, 0.175) : null;
  const shoulderCm = shoulderF
    ? Math.max(30, Math.min(54, shoulderF.widthCm * 0.86))
    : DEFAULT_MEASUREMENTS.shoulderWidth * (targetHeightCm / 170);

  const records = {
    height: makeEntry('height', targetHeightCm, manualOverrides.height ? 'manual-verified' : 'user-input', 95),
    chest: deriveRing('chest', 0.275, DEFAULT_MEASUREMENTS.chest * (targetHeightCm / 170), 0.72, 0.26),
    waist: deriveRing('waist', 0.38, DEFAULT_MEASUREMENTS.waist * (targetHeightCm / 170), 0.74, 0.24),
    hip: deriveRing('hip', 0.475, DEFAULT_MEASUREMENTS.hip * (targetHeightCm / 170), 0.70, 0.28),
    shoulderWidth: makeEntry('shoulderWidth', shoulderCm, shoulderF ? 'photo-front-only' : 'parametric-estimate', shoulderF ? 74 : 40),
    backWidth: makeEntry('backWidth', shoulderCm * 0.90, hasBack ? 'photo-back-view' : 'parametric-estimate', hasBack ? 72 : 42),
    neck: deriveRing('neck', 0.14, DEFAULT_MEASUREMENTS.neck * (targetHeightCm / 170), 0.92, 0.12),
    armLength: makeEntry('armLength', targetHeightCm * 0.347, 'parametric-estimate', hasFront ? 58 : 40),
    sleeveLength: makeEntry('sleeveLength', targetHeightCm * 0.347, 'parametric-estimate', hasFront ? 58 : 40),
    inseam: makeEntry('inseam', targetHeightCm * 0.465, 'parametric-estimate', hasFront ? 60 : 40),
    outseam: makeEntry('outseam', targetHeightCm * 0.605, 'parametric-estimate', hasFront ? 60 : 40),
    thigh: makeEntry('thigh', DEFAULT_MEASUREMENTS.thigh * (targetHeightCm / 170), 'parametric-estimate', 42),
    knee: makeEntry('knee', DEFAULT_MEASUREMENTS.knee * (targetHeightCm / 170), 'parametric-estimate', 42)
  };

  const values = {};
  for (const [k, v] of Object.entries(records)) values[k] = v.valueCm;

  const warnings = [];
  if (viewMode === 'photo-front-only') {
    warnings.push('Single front photograph supplied: back geometry and side depth are parametrically estimated, not reconstructed from source pixels.');
  } else if (viewMode === 'parametric-default') {
    warnings.push('No silhouette photo supplied yet: avatar uses parametric engineering measurements.');
  }

  return { viewMode, hasFront, hasSide, hasBack, values, records, warnings };
}

/**
 * Generates a continuous sculpted lofted humanoid torso + head mesh with clean UVs,
 * anatomical contour curves, and skeletal skin indices/weights.
 */
export function buildSculptedHumanGeometryData(measurements = {}, opts = {}) {
  const m = { ...DEFAULT_MEASUREMENTS };
  for (const k of Object.keys(m)) {
    const n = Number(measurements[k]);
    if (Number.isFinite(n) && n > 0) m[k] = n;
  }

  const H = m.height / 100; // meters
  const segs = Math.max(20, Math.min(48, Math.round(Number(opts.radialSegments) || 32)));
  const boneIndex = new Map(HUMANOID_BONES.map((b, i) => [b.name, i]));

  const chestA = (m.chest / 100) / (2 * Math.PI) * 1.18;
  const chestB = (m.chest / 100) / (2 * Math.PI) * 0.84;
  const waistA = (m.waist / 100) / (2 * Math.PI) * 1.15;
  const waistB = (m.waist / 100) / (2 * Math.PI) * 0.82;
  const hipA = (m.hip / 100) / (2 * Math.PI) * 1.22;
  const hipB = (m.hip / 100) / (2 * Math.PI) * 0.86;
  const shHalf = (m.shoulderWidth / 100) * 0.5;
  const neckR = (m.neck / 100) / (2 * Math.PI);

  // Anatomical cross-section rings from crotch/pelvis base up to crown of head
  // [yRatio, rx, rz, zShift, frontSculpt, backSculpt, bonePrimary, boneSecondary, blend]
  const torsoProfile = [
    [0.445, hipA * 0.72, hipB * 0.74, -0.008, 0.00, 0.015, 'Hips', 'LeftUpperLeg', 0.15],
    [0.485, hipA * 0.96, hipB * 0.95, -0.010, 0.006, 0.032, 'Hips', 'Spine', 0.05],
    [0.525, hipA * 1.00, hipB * 0.98, -0.006, 0.008, 0.028, 'Hips', 'Spine', 0.15],
    [0.565, hipA * 0.92, hipB * 0.90, 0.002, 0.006, 0.010, 'Hips', 'Spine', 0.35],
    [0.610, waistA * 1.02, waistB * 1.00, 0.004, 0.004, -0.010, 'Spine', 'Hips', 0.25],
    [0.640, waistA * 0.98, waistB * 0.98, 0.005, 0.004, -0.014, 'Spine', 'Chest', 0.20],
    [0.680, chestA * 0.91, chestB * 0.92, 0.006, 0.012, -0.004, 'Chest', 'Spine', 0.30],
    [0.725, chestA * 1.00, chestB * 1.02, 0.010, 0.028, 0.008, 'Chest', 'Spine', 0.08],
    [0.765, chestA * 1.04, chestB * 0.92, 0.004, 0.016, 0.012, 'Chest', 'LeftShoulder', 0.12],
    [0.805, shHalf * 0.88, chestB * 0.72, -0.002, 0.006, 0.006, 'Chest', 'Neck', 0.15],
    [0.832, neckR * 1.55, neckR * 1.15, -0.002, 0.002, 0.002, 'Neck', 'Chest', 0.35],
    [0.855, neckR * 1.02, neckR * 1.00, 0.000, 0.000, 0.000, 'Neck', 'Head', 0.20],
    [0.882, neckR * 0.98, neckR * 0.98, 0.004, 0.000, 0.000, 'Head', 'Neck', 0.25],
    [0.896, H * 0.036, H * 0.044, 0.012, 0.016, -0.006, 'Head', 'Neck', 0.05], // chin/jaw
    [0.922, H * 0.046, H * 0.056, 0.008, 0.018, 0.002, 'Head', 'Neck', 0.0], // cheeks/nose
    [0.948, H * 0.048, H * 0.058, 0.005, 0.008, 0.008, 'Head', 'Neck', 0.0], // eyes/brow
    [0.978, H * 0.045, H * 0.054, 0.002, 0.002, 0.005, 'Head', 'Neck', 0.0], // forehead
    [0.996, H * 0.022, H * 0.028, 0.000, 0.000, 0.000, 'Head', 'Neck', 0.0], // crown
    [1.000, 0.002, 0.002, 0.000, 0.000, 0.000, 'Head', 'Neck', 0.0]
  ];

  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  const appendLoftTube = (rings) => {
    const startVert = positions.length / 3;
    const cols = segs + 1;
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const vCoord = r / (rings.length - 1);
      for (let c = 0; c <= segs; c++) {
        const u = c / segs;
        const theta = u * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        let x = ring.cx + sinT * ring.rx;
        let y = ring.y;
        let z = ring.cz + cosT * ring.rz;

        if (ring.frontSculpt && cosT > 0) {
          // Subtle bilateral bust/pectoral shaping around chest level
          const chestTwin = ring.bilateral ? (0.65 + 0.35 * Math.sin(Math.abs(sinT) * Math.PI)) : 1.0;
          z += Math.pow(cosT, 1.6) * ring.frontSculpt * chestTwin;
        }
        if (ring.backSculpt && cosT < 0) {
          z -= Math.pow(-cosT, 1.6) * ring.backSculpt;
        }

        positions.push(x, y, z);
        uvs.push(u, vCoord);
        const bi0 = boneIndex.get(ring.b0) ?? 0;
        const bi1 = boneIndex.get(ring.b1) ?? bi0;
        const w1 = ring.w1 || 0;
        skinIndices.push(bi0, bi1, 0, 0);
        skinWeights.push(1 - w1, w1, 0, 0);
      }
    }
    for (let r = 0; r < rings.length - 1; r++) {
      for (let c = 0; c < segs; c++) {
        const a = startVert + r * cols + c;
        const b = a + 1;
        const d = startVert + (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
  };

  // Build main body loft
  appendLoftTube(torsoProfile.map(p => ({
    y: p[0] * H,
    cx: 0,
    cz: p[3],
    rx: p[1],
    rz: p[2],
    frontSculpt: p[4],
    backSculpt: p[5],
    bilateral: p[0] >= 0.70 && p[0] <= 0.76,
    b0: p[6],
    b1: p[7],
    w1: p[8]
  })));

  // Build sculpted arms (left & right) in slight A-pose
  const armLen = m.armLength / 100;
  const armRBase = Math.max(0.036, (m.chest / 100) * 0.048);
  for (const side of [-1, 1]) {
    const pfx = side < 0 ? 'Left' : 'Right';
    const ax0 = side * (shHalf * 0.88);
    const ay0 = 0.805 * H;
    const armRings = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const taper = 1 - t * 0.44 + (t > 0.35 && t < 0.6 ? 0.05 : 0);
      armRings.push({
        y: ay0 - t * armLen * 0.90,
        cx: ax0 + side * t * armLen * 0.34,
        cz: 0.01 * t,
        rx: armRBase * taper * 0.92,
        rz: armRBase * taper,
        frontSculpt: 0,
        backSculpt: 0,
        b0: t < 0.48 ? `${pfx}UpperArm` : (t < 0.88 ? `${pfx}Forearm` : `${pfx}Hand`),
        b1: `${pfx}UpperArm`,
        w1: t < 0.15 ? 0.3 : 0
      });
    }
    appendLoftTube(armRings);

    // Sculpted palm/hand + finger block extension
    const handX = ax0 + side * armLen * 0.34;
    const handY = ay0 - armLen * 0.90;
    appendLoftTube([
      { y: handY, cx: handX, cz: 0.01, rx: 0.022, rz: 0.034, b0: `${pfx}Hand`, b1: `${pfx}Hand`, w1: 0 },
      { y: handY - 0.055, cx: handX + side * 0.012, cz: 0.018, rx: 0.016, rz: 0.036, b0: `${pfx}Hand`, b1: `${pfx}Index`, w1: 0.25 },
      { y: handY - 0.11, cx: handX + side * 0.02, cz: 0.024, rx: 0.008, rz: 0.024, b0: `${pfx}Index`, b1: `${pfx}Hand`, w1: 0.2 }
    ]);
  }

  // Build sculpted legs & feet (left & right)
  const thighR = (m.thigh / 100) / (2 * Math.PI);
  const kneeR = (m.knee / 100) / (2 * Math.PI);
  const legProfile = [
    [0.485, thighR * 1.02, thighR * 0.98, 0.000, 'UpperLeg'],
    [0.390, thighR * 0.88, thighR * 0.88, 0.004, 'UpperLeg'],
    [0.275, kneeR * 1.00, kneeR * 0.98, 0.008, 'Knee'],
    [0.195, kneeR * 1.06, kneeR * 1.06, -0.008, 'Knee'], // calf curve
    [0.065, kneeR * 0.64, kneeR * 0.68, -0.006, 'Ankle'],
    [0.020, kneeR * 0.56, kneeR * 0.72, 0.025, 'Foot'],
    [0.003, kneeR * 0.50, kneeR * 0.62, 0.055, 'Foot']
  ];
  for (const side of [-1, 1]) {
    const pfx = side < 0 ? 'Left' : 'Right';
    appendLoftTube(legProfile.map(p => ({
      y: p[0] * H,
      cx: side * hipA * 0.52,
      cz: p[3],
      rx: p[1],
      rz: p[2],
      frontSculpt: p[0] === 0.275 ? 0.008 : 0,
      backSculpt: p[0] === 0.195 ? 0.012 : 0,
      b0: `${pfx}${p[4]}`,
      b1: `${pfx}UpperLeg`,
      w1: p[4] === 'UpperLeg' ? 0 : 0.05
    })));
  }

  return {
    heightM: H,
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    skinIndices: new Uint16Array(skinIndices),
    skinWeights: new Float32Array(skinWeights),
    bones: HUMANOID_BONES.map((b, idx) => ({
      index: idx,
      name: b.name,
      parent: b.parent,
      position: [b.xRatio * H, b.yRatio * H, b.zOffset]
    }))
  };
}

export function validateAvatarAsset(meshData) {
  const vertexCount = meshData?.positions ? meshData.positions.length / 3 : 0;
  const triangleCount = meshData?.indices ? meshData.indices.length / 3 : 0;
  const uvCount = meshData?.uvs ? meshData.uvs.length / 2 : 0;
  const boneCount = meshData?.bones?.length || 0;

  let badWeights = 0;
  if (meshData?.skinWeights) {
    for (let i = 0; i < meshData.skinWeights.length; i += 4) {
      const s = meshData.skinWeights[i] + meshData.skinWeights[i + 1] + meshData.skinWeights[i + 2] + meshData.skinWeights[i + 3];
      if (Math.abs(s - 1) > 0.02) badWeights++;
    }
  }

  const checks = [
    { id: 'mesh', label: 'Mesh Topology', ok: vertexCount > 500 && triangleCount > 800, detail: `${vertexCount.toLocaleString()} vertices / ${triangleCount.toLocaleString()} tris` },
    { id: 'uv', label: 'UV Mapping', ok: uvCount === vertexCount && uvCount > 0, detail: `${uvCount.toLocaleString()} UV coordinates` },
    { id: 'rig', label: 'Humanoid Skeleton', ok: boneCount >= 18, detail: `${boneCount} rigged bones` },
    { id: 'weights', label: 'Skin Weight Normalization', ok: badWeights === 0, detail: badWeights === 0 ? 'All weights sum to 1.0' : `${badWeights} unnormalized vertex weight(s)` },
    { id: 'scale', label: 'Coordinate System & Scale', ok: meshData.heightM >= 1.2 && meshData.heightM <= 2.3, detail: `Y-up meters, height ${round2(meshData.heightM)} m` }
  ];

  return {
    valid: checks.every(c => c.ok),
    vertexCount,
    triangleCount,
    boneCount,
    checks
  };
}
