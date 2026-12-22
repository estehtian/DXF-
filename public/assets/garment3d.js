import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function detectSoftwareGl() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function hexToRgb(hex) {
  const s = String(hex || '#2563eb').replace('#', '').trim();
  const full = s.length === 3 ? s.split('').map(c => c + c).join('') : s.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return { r: 37, g: 99, b: 235 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function shade(hex, delta) {
  const { r, g, b } = hexToRgb(hex);
  const cl = v => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${cl(r + delta)},${cl(g + delta)},${cl(b + delta)})`;
}

function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
  g.addColorStop(0, 'rgba(15,23,42,0.50)');
  g.addColorStop(0.55, 'rgba(15,23,42,0.22)');
  g.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkinTexture(baseHex, maxAniso) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  // Subtle organic satin micro-grain so fiberglass mannequin feels tactile, never flat plastic
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % size;
    const y = (i * 139) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(60,36,24,0.03)';
    ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

function createFabricTextures(fabricType, baseHex, maxAniso) {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const dark = shade(baseHex, -26);
  const light = shade(baseHex, 24);
  const accent = shade(baseHex, 52);
  const deep = shade(baseHex, -48);

  if (fabricType === 'linen') {
    for (let i = 0; i < size; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(0, i, size, 2);
      ctx.fillRect(i, 0, 2, size);
      bctx.fillStyle = i % 8 === 0 ? '#a0a0a0' : '#646464';
      bctx.fillRect(0, i, size, 2);
      bctx.fillRect(i, 0, 1.5, size);
    }
    for (let i = 0; i < 80; i++) {
      const y = (i * 37) % size;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect((i * 53) % size, y, 22 + (i % 18), 1.5);
    }
  } else if (fabricType === 'silk') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, shade(baseHex, 18));
    grad.addColorStop(0.5, baseHex);
    grad.addColorStop(1, shade(baseHex, -16));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 2) {
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(0, i, size, 1);
    }
    bctx.fillStyle = '#848484';
    bctx.fillRect(0, 0, size, size);
  } else if (fabricType === 'denim') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.6;
    bctx.strokeStyle = '#a8a8a8';
    bctx.lineWidth = 1.5;
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(i, 0);
      bctx.lineTo(i + size, size);
      bctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i + 3, 0);
      ctx.lineTo(i + size + 3, size);
      ctx.stroke();
    }
  } else if (fabricType === 'batik') {
    ctx.fillStyle = deep;
    ctx.fillRect(0, 0, size, size);
    const step = 64;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const cx = x + step / 2;
        const cy = y + step / 2;
        ctx.save();
        ctx.translate(cx, cy);
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.ellipse(15, 0, 14, 7.5, 0, 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = baseHex;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(17, 0, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = deep;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#f5d08a';
        ctx.fill();
        ctx.restore();
      }
    }
    for (let y = 0; y < size; y += 32) {
      for (let x = 0; x < size; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245,208,138,0.55)';
        ctx.fill();
      }
    }
    bctx.fillStyle = '#828282';
    bctx.fillRect(0, 0, size, size);
  } else if (fabricType === 'stripe') {
    for (let x = 0; x < size; x += 24) {
      ctx.fillStyle = x % 48 === 0 ? baseHex : accent;
      ctx.fillRect(x, 0, 12, size);
      ctx.fillStyle = shade(baseHex, -18);
      ctx.fillRect(x + 12, 0, 12, size);
    }
    for (let y = 0; y < size; y += 4) {
      bctx.fillStyle = y % 8 === 0 ? '#909090' : '#707070';
      bctx.fillRect(0, y, size, 2);
    }
  } else if (fabricType === 'plaid') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < size; i += 64) {
      ctx.fillRect(i, 0, 20, size);
      ctx.fillRect(0, i, size, 20);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    for (let i = 32; i < size; i += 64) {
      ctx.fillRect(i, 0, 6, size);
      ctx.fillRect(0, i, size, 6);
    }
    ctx.fillStyle = 'rgba(234,179,8,0.35)';
    for (let i = 48; i < size; i += 64) {
      ctx.fillRect(i, 0, 2, size);
      ctx.fillRect(0, i, size, 2);
    }
    for (let i = 0; i < size; i += 4) {
      bctx.fillStyle = i % 8 === 0 ? '#909090' : '#707070';
      bctx.fillRect(0, i, size, 2);
    }
  } else {
    for (let x = 0; x < size; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? light : dark;
      ctx.globalAlpha = 0.16;
      ctx.fillRect(x, 0, 2, size);
      ctx.globalAlpha = 1;
      bctx.fillStyle = x % 8 === 0 ? '#969696' : '#6c6c6c';
      bctx.fillRect(x, 0, 2, size);
    }
    for (let y = 0; y < size; y += 6) {
      bctx.fillStyle = 'rgba(0,0,0,0.12)';
      bctx.fillRect(0, y, size, 1);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(fabricType === 'batik' || fabricType === 'plaid' ? 2.2 : 3.2, fabricType === 'batik' || fabricType === 'plaid' ? 2.2 : 3.2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.copy(map.repeat);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

const FABRIC_PROPS = {
  cotton: { roughness: 0.88, metalness: 0.0, sheen: 0.25, sheenRoughness: 0.85, bumpScale: 0.012 },
  linen: { roughness: 0.94, metalness: 0.0, sheen: 0.12, sheenRoughness: 0.92, bumpScale: 0.022 },
  silk: { roughness: 0.26, metalness: 0.08, sheen: 1.0, sheenRoughness: 0.32, bumpScale: 0.004 },
  denim: { roughness: 0.86, metalness: 0.0, sheen: 0.18, sheenRoughness: 0.82, bumpScale: 0.028 },
  batik: { roughness: 0.78, metalness: 0.02, sheen: 0.35, sheenRoughness: 0.65, bumpScale: 0.01 },
  stripe: { roughness: 0.82, metalness: 0.0, sheen: 0.2, sheenRoughness: 0.78, bumpScale: 0.01 },
  plaid: { roughness: 0.86, metalness: 0.0, sheen: 0.22, sheenRoughness: 0.82, bumpScale: 0.014 }
};

// Realistic anthropometric mannequin specifications (meters, grounded flush at y = 0)
const DUMMY_SPECS = {
  female_adult: {
    kind: 'human',
    skin: '#dfc8b5',
    hair: '#4a382c',
    height: 1.66,
    torsoBaseY: 0.78,
    torsoTopY: 1.41,
    waistY: 1.04,
    hipY: 0.87,
    chestY: 1.24,
    shoulderY: 1.365,
    neckBaseY: 1.41,
    headCenterY: 1.545,
    hipX: 0.088,
    legScale: 1.0,
    torsoSlices: [
      // [t, rx, rzF, rzB, zOff]
      [0.00, 0.082, 0.072, 0.076, -0.006],
      [0.08, 0.148, 0.095, 0.118, -0.012], // lower hip / glutes
      [0.18, 0.168, 0.104, 0.125, -0.010], // full hip
      [0.32, 0.138, 0.090, 0.090, 0.004],
      [0.44, 0.116, 0.079, 0.076, 0.012],  // cinched waist
      [0.56, 0.128, 0.086, 0.080, 0.008],  // ribcage
      [0.72, 0.148, 0.118, 0.092, 0.002],  // bust level
      [0.86, 0.162, 0.098, 0.095, -0.006], // upper chest
      [0.94, 0.180, 0.082, 0.084, -0.010], // clavicle / shoulders
      [1.00, 0.056, 0.054, 0.055, -0.008]  // neck base
    ],
    bust: { v: 0.72, amp: 0.032, spread: 0.068, width: 0.048 },
    glute: { v: 0.16, amp: 0.022, spread: 0.056, width: 0.052 },
    pectoral: null,
    headScale: [0.079, 0.112, 0.092],
    neckR: 0.046,
    neckH: 0.095,
    shoulderX: 0.188,
    shoulderR: 0.049,
    upperArmLen: 0.275,
    upperArmR: [0.044, 0.035],
    forearmLen: 0.255,
    forearmR: [0.034, 0.025],
    armSpreadAngle: 0.14,
    thighR: [0.080, 0.054],
    calfR: [0.052, 0.035],
    kneeY: 0.45,
    ankleY: 0.072,
    footLen: 0.225,
    footW: 0.078,
    fit: {
      bodiceW: 0.41,
      bodiceH: 0.56,
      bodiceCenterY: 1.155,
      bustDepthF: 0.156,
      bustDepthB: 0.132,
      waistPinch: 0.74,
      neckDrop: 0.092,
      collarR: 0.076,
      collarY: 1.402,
      sleeveTopR: 0.072,
      sleeveBotR: 0.057,
      sleeveL: 0.25,
      sleeveLongL: 0.50,
      sleeveX: 0.186,
      sleeveY: 1.358,
      sleeveAngle: 0.19,
      skirtWaistY: 1.045,
      skirtWaistR: 0.142,
      skirtHemR: 0.305,
      skirtH: 0.52,
      dressSkirtH: 0.54,
      camPos: [1.10, 1.36, 2.38],
      camTarget: [0, 0.92, 0]
    }
  },
  male_adult: {
    kind: 'human',
    skin: '#d9c0ac',
    hair: '#3a2d25',
    height: 1.78,
    torsoBaseY: 0.84,
    torsoTopY: 1.53,
    waistY: 1.10,
    hipY: 0.94,
    chestY: 1.35,
    shoulderY: 1.485,
    neckBaseY: 1.53,
    headCenterY: 1.665,
    hipX: 0.088,
    legScale: 1.06,
    torsoSlices: [
      [0.00, 0.090, 0.078, 0.082, -0.004],
      [0.08, 0.150, 0.098, 0.110, -0.008],
      [0.20, 0.162, 0.104, 0.112, -0.006], // hips
      [0.36, 0.150, 0.098, 0.096, 0.002],
      [0.46, 0.144, 0.096, 0.090, 0.006],  // waist
      [0.60, 0.164, 0.108, 0.098, 0.004],  // ribcage
      [0.74, 0.192, 0.122, 0.108, -0.002], // chest
      [0.86, 0.214, 0.112, 0.108, -0.008], // lats / upper chest
      [0.94, 0.222, 0.092, 0.096, -0.010], // broad shoulders
      [1.00, 0.068, 0.064, 0.064, -0.006]  // neck base
    ],
    bust: null,
    glute: { v: 0.16, amp: 0.016, spread: 0.058, width: 0.052 },
    pectoral: { v: 0.74, amp: 0.018, spread: 0.078, width: 0.062 },
    headScale: [0.084, 0.116, 0.098],
    neckR: 0.056,
    neckH: 0.105,
    shoulderX: 0.232,
    shoulderR: 0.056,
    upperArmLen: 0.305,
    upperArmR: [0.052, 0.042],
    forearmLen: 0.28,
    forearmR: [0.041, 0.029],
    armSpreadAngle: 0.15,
    thighR: [0.084, 0.058],
    calfR: [0.056, 0.038],
    kneeY: 0.49,
    ankleY: 0.078,
    footLen: 0.26,
    footW: 0.088,
    fit: {
      bodiceW: 0.48,
      bodiceH: 0.62,
      bodiceCenterY: 1.24,
      bustDepthF: 0.154,
      bustDepthB: 0.136,
      waistPinch: 0.85,
      neckDrop: 0.082,
      collarR: 0.092,
      collarY: 1.522,
      sleeveTopR: 0.084,
      sleeveBotR: 0.064,
      sleeveL: 0.27,
      sleeveLongL: 0.56,
      sleeveX: 0.228,
      sleeveY: 1.472,
      sleeveAngle: 0.20,
      skirtWaistY: 1.11,
      skirtWaistR: 0.168,
      skirtHemR: 0.31,
      skirtH: 0.54,
      dressSkirtH: 0.56,
      camPos: [1.18, 1.44, 2.52],
      camTarget: [0, 0.98, 0]
    }
  },
  girl_child: {
    kind: 'human',
    skin: '#e6d2c1',
    hair: '#4a3529',
    height: 1.22,
    torsoBaseY: 0.55,
    torsoTopY: 1.01,
    waistY: 0.73,
    hipY: 0.62,
    chestY: 0.88,
    shoulderY: 0.978,
    neckBaseY: 1.01,
    headCenterY: 1.118,
    hipX: 0.064,
    legScale: 0.72,
    torsoSlices: [
      [0.00, 0.064, 0.056, 0.058, -0.002],
      [0.10, 0.112, 0.072, 0.082, -0.004],
      [0.24, 0.120, 0.076, 0.082, -0.002], // hips
      [0.42, 0.106, 0.070, 0.068, 0.004],  // waist
      [0.62, 0.114, 0.074, 0.070, 0.004],
      [0.78, 0.124, 0.078, 0.072, 0.000],  // chest
      [0.92, 0.138, 0.068, 0.068, -0.004], // shoulders
      [1.00, 0.046, 0.045, 0.046, -0.004]  // neck base
    ],
    bust: null,
    glute: { v: 0.18, amp: 0.010, spread: 0.042, width: 0.040 },
    pectoral: null,
    headScale: [0.074, 0.098, 0.084],
    neckR: 0.039,
    neckH: 0.072,
    shoulderX: 0.146,
    shoulderR: 0.039,
    upperArmLen: 0.195,
    upperArmR: [0.036, 0.030],
    forearmLen: 0.18,
    forearmR: [0.029, 0.022],
    armSpreadAngle: 0.16,
    thighR: [0.062, 0.044],
    calfR: [0.042, 0.029],
    kneeY: 0.32,
    ankleY: 0.056,
    footLen: 0.175,
    footW: 0.064,
    fit: {
      bodiceW: 0.32,
      bodiceH: 0.40,
      bodiceCenterY: 0.825,
      bustDepthF: 0.106,
      bustDepthB: 0.096,
      waistPinch: 0.89,
      neckDrop: 0.064,
      collarR: 0.062,
      collarY: 1.005,
      sleeveTopR: 0.058,
      sleeveBotR: 0.046,
      sleeveL: 0.18,
      sleeveLongL: 0.36,
      sleeveX: 0.144,
      sleeveY: 0.972,
      sleeveAngle: 0.21,
      skirtWaistY: 0.735,
      skirtWaistR: 0.124,
      skirtHemR: 0.255,
      skirtH: 0.36,
      dressSkirtH: 0.38,
      camPos: [0.92, 1.02, 1.92],
      camTarget: [0, 0.68, 0]
    }
  },
  boy_child: {
    kind: 'human',
    skin: '#e0c6b2',
    hair: '#3b2c23',
    height: 1.26,
    torsoBaseY: 0.57,
    torsoTopY: 1.05,
    waistY: 0.76,
    hipY: 0.64,
    chestY: 0.91,
    shoulderY: 1.015,
    neckBaseY: 1.05,
    headCenterY: 1.158,
    hipX: 0.066,
    legScale: 0.75,
    torsoSlices: [
      [0.00, 0.066, 0.058, 0.060, -0.002],
      [0.10, 0.114, 0.074, 0.080, -0.004],
      [0.24, 0.122, 0.078, 0.080, -0.002],
      [0.44, 0.114, 0.074, 0.071, 0.003],
      [0.64, 0.122, 0.078, 0.074, 0.002],
      [0.80, 0.134, 0.082, 0.076, -0.001],
      [0.93, 0.150, 0.072, 0.072, -0.004],
      [1.00, 0.049, 0.048, 0.048, -0.004]
    ],
    bust: null,
    glute: { v: 0.18, amp: 0.009, spread: 0.043, width: 0.040 },
    pectoral: null,
    headScale: [0.076, 0.100, 0.087],
    neckR: 0.042,
    neckH: 0.075,
    shoulderX: 0.158,
    shoulderR: 0.042,
    upperArmLen: 0.205,
    upperArmR: [0.038, 0.032],
    forearmLen: 0.19,
    forearmR: [0.031, 0.023],
    armSpreadAngle: 0.16,
    thighR: [0.064, 0.045],
    calfR: [0.044, 0.030],
    kneeY: 0.335,
    ankleY: 0.058,
    footLen: 0.185,
    footW: 0.068,
    fit: {
      bodiceW: 0.34,
      bodiceH: 0.42,
      bodiceCenterY: 0.86,
      bustDepthF: 0.110,
      bustDepthB: 0.100,
      waistPinch: 0.92,
      neckDrop: 0.062,
      collarR: 0.066,
      collarY: 1.045,
      sleeveTopR: 0.062,
      sleeveBotR: 0.049,
      sleeveL: 0.19,
      sleeveLongL: 0.38,
      sleeveX: 0.156,
      sleeveY: 1.008,
      sleeveAngle: 0.21,
      skirtWaistY: 0.76,
      skirtWaistR: 0.130,
      skirtHemR: 0.245,
      skirtH: 0.36,
      dressSkirtH: 0.38,
      camPos: [0.94, 1.06, 1.98],
      camTarget: [0, 0.70, 0]
    }
  },
  dress_form: {
    kind: 'dress_form',
    height: 1.76,
    fit: {
      bodiceW: 0.48,
      bodiceH: 0.60,
      bodiceCenterY: 1.28,
      bustDepthF: 0.145,
      bustDepthB: 0.140,
      waistPinch: 0.88,
      neckDrop: 0.095,
      collarR: 0.088,
      collarY: 1.54,
      sleeveTopR: 0.095,
      sleeveBotR: 0.078,
      sleeveL: 0.26,
      sleeveLongL: 0.52,
      sleeveX: 0.216,
      sleeveY: 1.48,
      sleeveAngle: 0.34,
      skirtWaistY: 1.18,
      skirtWaistR: 0.158,
      skirtHemR: 0.34,
      skirtH: 0.62,
      dressSkirtH: 0.56,
      camPos: [1.18, 1.48, 2.32],
      camTarget: [0, 1.12, 0]
    }
  }
};

function lerpSlices(slices, t) {
  if (t <= slices[0][0]) return slices[0];
  for (let i = 0; i < slices.length - 1; i++) {
    const a = slices[i];
    const b = slices[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const f = (t - a[0]) / Math.max(1e-5, b[0] - a[0]);
      // Smooth hermite easing for organic transitions
      const s = f * f * (3 - 2 * f);
      return [
        t,
        THREE.MathUtils.lerp(a[1], b[1], s),
        THREE.MathUtils.lerp(a[2], b[2], s),
        THREE.MathUtils.lerp(a[3], b[3], s),
        THREE.MathUtils.lerp(a[4], b[4], s)
      ];
    }
  }
  return slices[slices.length - 1];
}

function createAnatomicalTorsoGeometry(spec) {
  const segY = 38;
  const segR = 44;
  const h = spec.torsoTopY - spec.torsoBaseY;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = spec.torsoBaseY + v * h;
    const [, rx, rzF, rzB, zOff] = lerpSlices(spec.torsoSlices, v);
    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      let x = ca * rx;
      let z = sa * (sa >= 0 ? rzF : rzB) + zOff;

      // Subtle anatomical contours (bust / pectoral / glutes)
      if (spec.bust && sa > 0.15) {
        const dv = (v - spec.bust.v) / 0.115;
        const lv = Math.exp(-dv * dv);
        const dl = (x + spec.bust.spread) / spec.bust.width;
        const dr = (x - spec.bust.spread) / spec.bust.width;
        z += spec.bust.amp * lv * (Math.exp(-dl * dl) + Math.exp(-dr * dr)) * Math.pow(sa, 0.7);
      }
      if (spec.pectoral && sa > 0.15) {
        const dv = (v - spec.pectoral.v) / 0.11;
        const lv = Math.exp(-dv * dv);
        const dl = (x + spec.pectoral.spread) / spec.pectoral.width;
        const dr = (x - spec.pectoral.spread) / spec.pectoral.width;
        z += spec.pectoral.amp * lv * (Math.exp(-dl * dl) + Math.exp(-dr * dr)) * Math.pow(sa, 0.6);
      }
      if (spec.glute && sa < -0.15) {
        const dv = (v - spec.glute.v) / 0.115;
        const lv = Math.exp(-dv * dv);
        const dl = (x + spec.glute.spread) / spec.glute.width;
        const dr = (x - spec.glute.spread) / spec.glute.width;
        z -= spec.glute.amp * lv * (Math.exp(-dl * dl) + Math.exp(-dr * dr)) * Math.pow(-sa, 0.7);
      }

      // Slight vertical cap rounding at bottom crotch & upper shoulders
      if (iy === 0) { x *= 0.25; z = zOff + (z - zOff) * 0.25; }
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const row = segR + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy * row + ir;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHeadGeometry(scaleX, scaleY, scaleZ) {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Taper jaw smoothly downward and lengthen cranium slightly at back
    if (y < 0) {
      const jawT = Math.min(1, -y);
      const narrow = 1 - 0.34 * Math.pow(jawT, 1.4);
      x *= narrow;
      if (z > 0) z *= 1 - 0.08 * Math.pow(jawT, 1.6);
      else z *= 1 - 0.28 * Math.pow(jawT, 1.2);
    } else if (z < 0) {
      z *= 1.07; // fuller occiput
    }

    // Subtle cheekbone plane
    const cheek = Math.exp(-Math.pow((y + 0.1) / 0.24, 2)) * (z > 0.25 ? 0.06 : 0);
    x *= 1 + cheek;

    // Subtle brow ridge & nose bridge (tasteful minimalist atelier mannequin look)
    if (z > 0.45) {
      const brow = Math.exp(-Math.pow((y - 0.16) / 0.09, 2)) * Math.exp(-Math.pow(x / 0.55, 2)) * 0.055;
      const nose = Math.exp(-Math.pow((y + 0.06) / 0.22, 2)) * Math.exp(-Math.pow(x / 0.13, 2)) * 0.16;
      const eyeRecess = Math.exp(-Math.pow((y - 0.07) / 0.09, 2)) * (
        Math.exp(-Math.pow((x - 0.32) / 0.16, 2)) + Math.exp(-Math.pow((x + 0.32) / 0.16, 2))
      ) * -0.055;
      const chin = Math.exp(-Math.pow((y + 0.78) / 0.18, 2)) * Math.exp(-Math.pow(x / 0.26, 2)) * 0.08;
      z += brow + nose + eyeRecess + chin;
    }

    pos.setXYZ(i, x * scaleX, y * scaleY, z * scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedLegGeometry(topR, kneeR, calfR, ankleR, length) {
  const pts = [
    new THREE.Vector2(ankleR * 0.92, 0.0),
    new THREE.Vector2(ankleR, length * 0.04),
    new THREE.Vector2(ankleR * 1.15, length * 0.12),
    new THREE.Vector2(calfR, length * 0.30),      // calf swell
    new THREE.Vector2(calfR * 0.92, length * 0.42),
    new THREE.Vector2(kneeR, length * 0.52),      // knee
    new THREE.Vector2(kneeR * 1.08, length * 0.62),
    new THREE.Vector2(THREE.MathUtils.lerp(kneeR, topR, 0.58), length * 0.78),
    new THREE.Vector2(topR, length * 0.95),       // upper thigh
    new THREE.Vector2(topR * 0.85, length)
  ];
  return new THREE.LatheGeometry(pts, 28);
}

function createFootGeometry(len, width) {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.38, -len * 0.25);
  shape.quadraticCurveTo(0, -len * 0.30, width * 0.38, -len * 0.25);
  shape.quadraticCurveTo(width * 0.54, len * 0.35, width * 0.42, len * 0.68);
  shape.quadraticCurveTo(0, len * 0.82, -width * 0.42, len * 0.68);
  shape.quadraticCurveTo(-width * 0.54, len * 0.35, -width * 0.38, -len * 0.25);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width * 0.52,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, width * 0.52 + 0.012, 0);
  geo.computeVertexNormals();
  return geo;
}

const AVATAR_STYLES = {
  studio: { skinColor: 0xffffff, useTex: true, rough: 0.56, metal: 0.02, opacity: 1, transparent: false, clearcoat: 0, jointColor: 0xc2aa8c, jointEmissive: 0x000000, jointMetal: 0.65, plateColor: 0xbfc7d4, hairMult: 1, ringColor: 0x38bdf8, ringEmissive: 0x0284c7, ringOpacity: 0.35 },
  porcelain: { skinColor: 0xf4f6f9, useTex: false, rough: 0.18, metal: 0.04, opacity: 1, transparent: false, clearcoat: 0.9, jointColor: 0xd1d5db, jointEmissive: 0x000000, jointMetal: 0.92, plateColor: 0xe2e8f0, hairMult: 0.92, ringColor: 0x0ea5e9, ringEmissive: 0x0284c7, ringOpacity: 0.45 },
  obsidian: { skinColor: 0x1e2430, useTex: false, rough: 0.36, metal: 0.38, opacity: 1, transparent: false, clearcoat: 0.45, jointColor: 0x06b6d4, jointEmissive: 0x0891b2, jointMetal: 0.85, plateColor: 0x111827, hairMult: 0.55, ringColor: 0x06b6d4, ringEmissive: 0x06b6d4, ringOpacity: 0.9 },
  glass: { skinColor: 0xa5f3fc, useTex: false, rough: 0.14, metal: 0.12, opacity: 0.52, transparent: true, clearcoat: 1.0, jointColor: 0x22d3ee, jointEmissive: 0x06b6d4, jointMetal: 0.7, plateColor: 0x334155, hairMult: 0.75, ringColor: 0x22d3ee, ringEmissive: 0x06b6d4, ringOpacity: 0.95 },
  cyber: { skinColor: 0x3b4462, useTex: false, rough: 0.28, metal: 0.62, opacity: 0.94, transparent: true, clearcoat: 0.7, jointColor: 0x8b5cf6, jointEmissive: 0x7c3aed, jointMetal: 0.9, plateColor: 0x1e1b4b, hairMult: 0.65, ringColor: 0xa78bfa, ringEmissive: 0x8b5cf6, ringOpacity: 0.95 }
};

function buildHumanMannequin(spec, maxAniso, avatarStyle = 'studio') {
  const st = AVATAR_STYLES[avatarStyle] || AVATAR_STYLES.studio;
  const group = new THREE.Group();
  const skinTex = st.useTex ? createSkinTexture(spec.skin, maxAniso) : null;
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: st.skinColor,
    map: skinTex,
    roughness: st.rough,
    metalness: st.metal,
    clearcoat: st.clearcoat,
    clearcoatRoughness: 0.16,
    transparent: st.transparent,
    opacity: st.opacity
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: st.jointColor,
    emissive: st.jointEmissive,
    emissiveIntensity: st.jointEmissive ? 0.85 : 0,
    roughness: 0.26,
    metalness: st.jointMetal
  });
  const hairCapColor = new THREE.Color(spec.hair).multiplyScalar(st.hairMult);
  const hairCapMat = new THREE.MeshStandardMaterial({
    color: st.useTex ? spec.hair : (avatarStyle === 'porcelain' ? 0xcbd5e1 : (avatarStyle === 'glass' ? 0x67e8f9 : hairCapColor)),
    roughness: st.clearcoat > 0.5 ? 0.25 : 0.62,
    metalness: avatarStyle === 'cyber' ? 0.5 : 0.08,
    transparent: st.transparent,
    opacity: st.transparent ? Math.min(0.85, st.opacity + 0.16) : 1
  });
  const basePlateMat = new THREE.MeshStandardMaterial({
    color: st.plateColor,
    roughness: 0.22,
    metalness: 0.90
  });
  const accentRingMat = new THREE.MeshBasicMaterial({
    color: st.ringColor,
    transparent: true,
    opacity: st.ringOpacity
  });

  // Grounded sleek steel footplate with subtle glowing collar ring (flush at y = 0)
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.018, 48), basePlateMat);
  plate.position.y = 0.009;
  plate.receiveShadow = true;
  plate.castShadow = true;
  group.add(plate);

  const footGlow = new THREE.Mesh(new THREE.TorusGeometry(0.292, 0.0045, 10, 64), accentRingMat);
  footGlow.rotation.x = Math.PI / 2;
  footGlow.position.y = 0.018;
  group.add(footGlow);

  // Subtle vertical chrome support rod behind calf (realistic display stand feel)
  const standRod = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, spec.torsoBaseY * 0.92, 16), basePlateMat);
  standRod.position.set(0, spec.torsoBaseY * 0.46 + 0.015, -0.145);
  standRod.castShadow = true;
  group.add(standRod);

  const standClamp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.028, 16), basePlateMat);
  standClamp.rotation.x = Math.PI / 2;
  standClamp.position.set(0, spec.torsoBaseY * 0.90, -0.095);
  group.add(standClamp);

  // Sculpted anatomical torso
  const torso = new THREE.Mesh(createAnatomicalTorsoGeometry(spec), skinMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Neck + subtle satin collar seam accent
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(spec.neckR * 0.90, spec.neckR * 1.06, spec.neckH, 28),
    skinMat
  );
  neck.position.set(0, spec.neckBaseY + spec.neckH * 0.44, -0.006);
  neck.castShadow = true;
  neck.receiveShadow = true;
  group.add(neck);

  // Sculpted head
  const [hsx, hsy, hsz] = spec.headScale;
  const headGroup = new THREE.Group();
  headGroup.position.set(0, spec.headCenterY, 0.002);
  const headMesh = new THREE.Mesh(createSculptedHeadGeometry(hsx, hsy, hsz), skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Minimalist sculpted ears
  const earGeo = new THREE.SphereGeometry(hsx * 0.24, 14, 12);
  earGeo.scale(0.45, 1.35, 0.72);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(s * hsx * 0.97, -hsy * 0.04, -hsz * 0.08);
    headGroup.add(ear);
  }

  // Stylized boutique sculpted hair cap (helps distinguish male/female/boy/girl silhouette!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(1, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairCapMat
  );
  hairCap.scale.set(hsx * 1.03, hsy * 1.02, hsz * 1.04);
  hairCap.position.set(0, hsy * 0.08, -hsz * 0.14);
  hairCap.rotation.x = -0.34;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  // Female adult bun accent for unmistakable silhouette clarity from 360°
  if (spec === DUMMY_SPECS.female_adult) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(hsx * 0.44, 20, 16), hairCapMat);
    bun.position.set(0, -hsy * 0.06, -hsz * 1.02);
    bun.scale.set(1.02, 0.92, 0.94);
    bun.castShadow = true;
    headGroup.add(bun);
  }
  if (spec === DUMMY_SPECS.girl_child) {
    for (const s of [-1, 1]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(hsx * 0.34, 16, 14), hairCapMat);
      puff.position.set(s * hsx * 0.85, hsy * 0.25, -hsz * 0.65);
      puff.castShadow = true;
      headGroup.add(puff);
    }
  }
  group.add(headGroup);

  // Articulated arms (left & right) with shoulder deltoid caps, upper arm, forearm, sculpted hand
  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * spec.shoulderX, spec.shoulderY, -0.008);
    armPivot.rotation.z = side * spec.armSpreadAngle;

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(spec.shoulderR, 20, 16), skinMat);
    deltoid.scale.set(0.95, 1.05, 0.96);
    deltoid.castShadow = true;
    armPivot.add(deltoid);

    const armRing = new THREE.Mesh(new THREE.TorusGeometry(spec.shoulderR * 0.86, 0.003, 10, 24), jointMat);
    armRing.rotation.y = Math.PI / 2;
    armRing.position.x = -side * spec.shoulderR * 0.16;
    armPivot.add(armRing);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.upperArmR[0], spec.upperArmR[1], spec.upperArmLen, 20),
      skinMat
    );
    upperArm.position.y = -spec.upperArmLen * 0.5;
    upperArm.castShadow = true;
    upperArm.receiveShadow = true;
    armPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -spec.upperArmLen;
    elbowPivot.rotation.x = -0.14; // natural relaxed forward bend
    elbowPivot.rotation.z = -side * 0.06;

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(spec.upperArmR[1] * 0.98, 16, 12), skinMat);
    elbowPivot.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.forearmR[0], spec.forearmR[1], spec.forearmLen, 20),
      skinMat
    );
    forearm.position.y = -spec.forearmLen * 0.5;
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    elbowPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(spec.forearmR[1] * 1.15, 16, 14), skinMat);
    hand.scale.set(0.65, 2.2, 1.15);
    hand.position.set(0, -spec.forearmLen - spec.forearmR[1] * 1.65, 0.008);
    hand.castShadow = true;
    elbowPivot.add(hand);

    armPivot.add(elbowPivot);
    group.add(armPivot);
  }

  // Sculpted legs & feet standing flush on top of steel base plate (y = 0.018)
  const legLen = spec.torsoBaseY + 0.03 - spec.ankleY;
  const calfR = spec.calfR[0];
  const kneeR = (spec.calfR[0] + spec.thighR[1]) * 0.5;
  for (const side of [-1, 1]) {
    const legGeo = createSculptedLegGeometry(spec.thighR[0], kneeR, calfR * 1.08, spec.calfR[1], legLen);
    const leg = new THREE.Mesh(legGeo, skinMat);
    leg.position.set(side * spec.hipX, spec.ankleY, -0.006);
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);

    const foot = new THREE.Mesh(createFootGeometry(spec.footLen, spec.footW), skinMat);
    foot.position.set(side * (spec.hipX + 0.008), 0.018, 0.006);
    foot.rotation.y = side * 0.08;
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);
  }

  return group;
}

function buildDressForm(avatarStyle = 'studio') {
  const st = AVATAR_STYLES[avatarStyle] || AVATAR_STYLES.studio;
  const group = new THREE.Group();
  const baseMetalMat = new THREE.MeshStandardMaterial({ color: st.plateColor, metalness: 0.92, roughness: 0.22 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: st.jointColor, emissive: st.jointEmissive, emissiveIntensity: st.jointEmissive ? 0.6 : 0, metalness: 0.92, roughness: 0.16 });
  const woodMat = new THREE.MeshStandardMaterial({ color: avatarStyle === 'studio' ? 0x6b472a : st.jointColor, metalness: avatarStyle === 'studio' ? 0.04 : 0.75, roughness: avatarStyle === 'studio' ? 0.42 : 0.24 });
  const linenFormMat = new THREE.MeshPhysicalMaterial({
    color: avatarStyle === 'studio' ? 0xd8cfc2 : st.skinColor,
    metalness: st.metal,
    roughness: avatarStyle === 'studio' ? 0.88 : st.rough,
    clearcoat: st.clearcoat,
    transparent: st.transparent,
    opacity: st.opacity
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.035, 48), baseMetalMat);
  base.position.y = 0.0175;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.005, 10, 64), new THREE.MeshBasicMaterial({ color: st.ringColor, transparent: true, opacity: st.ringOpacity }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.035;
  group.add(ring);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.05, 24), chromeMat);
  collar.position.y = 0.06;
  collar.castShadow = true;
  group.add(collar);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 20), chromeMat);
  pole.position.y = 0.52;
  pole.castShadow = true;
  group.add(pole);

  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.20, 0.10),
    new THREE.Vector2(0.175, 0.24),
    new THREE.Vector2(0.142, 0.36),
    new THREE.Vector2(0.178, 0.51),
    new THREE.Vector2(0.195, 0.62),
    new THREE.Vector2(0.16, 0.68),
    new THREE.Vector2(0.068, 0.72),
    new THREE.Vector2(0.062, 0.80)
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), linenFormMat);
  torso.scale.set(1.06, 1.0, 0.76);
  torso.position.y = 0.86;
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const finial = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.065, 0.0),
    new THREE.Vector2(0.062, 0.022),
    new THREE.Vector2(0.028, 0.04),
    new THREE.Vector2(0.042, 0.072),
    new THREE.Vector2(0.0, 0.105)
  ], 28), woodMat);
  finial.position.y = 1.66;
  finial.castShadow = true;
  group.add(finial);

  return group;
}

function createShellPanelGeometry({ side = 'front', width = 0.48, height = 0.60, bustDepth = 0.145, waistPinch = 0.86, neckDrop = 0.095, segU = 28, segV = 24, isShirt = false }) {
  const dir = side === 'front' ? 1 : -1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = (v - 0.5) * height;
    const waistFactor = Math.exp(-Math.pow((v - 0.38) / 0.26, 2));
    const bustFactor = Math.exp(-Math.pow((v - 0.72) / 0.24, 2));
    const shoulderTaper = v > 0.78 ? 1 - 0.08 * ((v - 0.78) / 0.22) : 1;
    const widthScale = (waistPinch + (1 - waistPinch) * (1 - waistFactor) + 0.06 * bustFactor) * shoulderTaper;
    const halfW = width * 0.5 * widthScale;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const nx = (u - 0.5) * 2;
      let x = nx * halfW;

      let yAdj = y;
      if (v > 0.65) {
        const topBlend = (v - 0.65) / 0.35;
        const neckW = isShirt ? 0.32 : 0.34;
        if (Math.abs(nx) < neckW) {
          const nt = Math.cos((Math.abs(nx) / neckW) * (Math.PI / 2));
          const drop = (side === 'front' ? neckDrop : neckDrop * 0.36) * Math.pow(nt, 1.35) * topBlend;
          yAdj -= drop;
        } else {
          const st = (Math.abs(nx) - neckW) / (1 - neckW);
          yAdj -= st * 0.042 * topBlend;
        }
      }

      const armT = v > 0.56 ? Math.sin(((v - 0.56) / 0.44) * Math.PI) : 0;
      const edgeT = Math.pow(Math.abs(nx), 4);
      x *= 1 - 0.05 * armT * edgeT;

      const arch = Math.sqrt(Math.max(0.0, 1 - nx * nx * 0.92));
      const chestCurve = side === 'front' ? bustFactor * 0.032 * Math.exp(-nx * nx * 1.4) : bustFactor * 0.012;
      const hipCurve = Math.pow(1 - v, 2) * 0.022;
      const drapeFold = Math.sin(nx * Math.PI * 3.0) * 0.004 * (1 - v);
      const z = dir * (bustDepth * (0.76 + 0.24 * arch) * (0.9 + 0.1 * bustFactor) * arch + chestCurve + hipCurve + drapeFold);

      positions.push(x, yAdj, z);
      uvs.push(u, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      if (side === 'front') indices.push(a, b, d, a, d, c);
      else indices.push(a, d, b, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSleeveGeometry(side = 1, length = 0.26, topR = 0.085, botR = 0.068, segR = 24, segL = 14) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let il = 0; il <= segL; il++) {
    const t = il / segL;
    const r = THREE.MathUtils.lerp(topR, botR, t) * (1 + 0.04 * Math.sin(t * Math.PI));
    const centerY = -t * length;
    const centerX = side * t * 0.022;
    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const ang = u * Math.PI * 2;
      const capLift = (1 - t) * 0.022 * Math.sin(ang);
      const x = centerX + Math.cos(ang) * r * 0.96;
      const y = centerY + capLift;
      const z = Math.sin(ang) * r * 1.04;
      positions.push(x, y, z);
      uvs.push(u, 1 - t);
    }
  }

  const row = segR + 1;
  for (let il = 0; il < segL; il++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = il * row + ir;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPleatedSkirtGeometry(waistR = 0.155, hemR = 0.32, height = 0.54, pleats = 14, segR = 64, segH = 18) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ih = 0; ih <= segH; ih++) {
    const v = ih / segH;
    const y = (v - 1) * height;
    const baseR = THREE.MathUtils.lerp(hemR, waistR, Math.pow(v, 0.85));
    const waveAmp = (1 - v) * 0.02;
    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const ang = u * Math.PI * 2;
      const r = baseR + Math.sin(ang * pleats) * waveAmp;
      const ovalZ = 0.86;
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r * ovalZ);
      uvs.push(u * 2, v);
    }
  }

  const row = segR + 1;
  for (let ih = 0; ih < segH; ih++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = ih * row + ir;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSeamLinesFromGeometry(frontGeo, backGeo) {
  const pts = [];
  const grabBorder = (geo, segU, segV) => {
    const pos = geo.attributes.position;
    const row = segU + 1;
    const pushPair = (i1, i2) => {
      pts.push(pos.getX(i1), pos.getY(i1), pos.getZ(i1) * 1.008);
      pts.push(pos.getX(i2), pos.getY(i2), pos.getZ(i2) * 1.008);
    };
    for (let iu = 0; iu < segU; iu++) {
      pushPair(iu, iu + 1);
      pushPair(segV * row + iu, segV * row + iu + 1);
    }
    for (let iv = 0; iv < segV; iv++) {
      pushPair(iv * row, (iv + 1) * row);
      pushPair(iv * row + segU, (iv + 1) * row + segU);
    }
  };
  if (frontGeo) grabBorder(frontGeo, 28, 24);
  if (backGeo) grabBorder(backGeo, 28, 24);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return lineGeo;
}

export function createGarmentViewer(container, initial = {}) {
  const isSoftwareGl = detectSoftwareGl();

  const state = {
    fabric: initial.fabric || 'cotton',
    color: initial.color || '#2563eb',
    silhouette: initial.silhouette || 'auto',
    dummy: DUMMY_SPECS[initial.dummy] ? initial.dummy : 'female_adult',
    avatarStyle: AVATAR_STYLES[initial.avatarStyle] ? initial.avatarStyle : 'studio',
    lighting: initial.lighting || 'studio',
    explode: 0,
    seams: true,
    wireframe: false,
    mannequin: true,
    autoRotate: false,
    studioGrid: initial.studioGrid !== false,
    showSkeleton: false,
    showLandmarks: false,
    measurements: initial.measurements || null,
    patternData: initial.patternData || null
  };

  let curExplode = 0;
  let frameId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let disposed = false;
  let transitioning = false;
  let lastTime = performance.now();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance'
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 320);
  renderer.setSize(width, height);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eef2f7');
  scene.fog = new THREE.Fog('#eef2f7', 5.5, 13);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const initSpec = DUMMY_SPECS[state.dummy];
  const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 30);
  camera.position.set(...initSpec.fit.camPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...initSpec.fit.camTarget);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.75;
  controls.maxDistance = 5.5;
  controls.maxPolarAngle = Math.PI * 0.51;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.8;
  controls.update();

  // Warm / Cool 3-point studio lighting rig
  const hemiLight = new THREE.HemisphereLight(0xdce8f8, 0x8b7e70, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.0);
  keyLight.position.set(2.4, 3.8, 2.8);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -1.6;
  keyLight.shadow.camera.right = 1.6;
  keyLight.shadow.camera.top = 2.4;
  keyLight.shadow.camera.bottom = -0.4;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc8e0ff, 1.15);
  rimLight.position.set(-2.6, 2.2, -2.4);
  scene.add(rimLight);

  let softbox = null;
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    softbox = new THREE.RectAreaLight(0xffffff, 1.8, 2.0, 2.4);
    softbox.position.set(-2.2, 2.0, 2.0);
    softbox.lookAt(0, 1.15, 0);
    scene.add(softbox);
  }

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.9, metalness: 0.0 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(7.5, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  scene.add(floor);

  const contactTex = createContactShadowTexture();
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.52 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.003;
  scene.add(contactShadow);

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.55, metalness: 0.05 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.025, 64), plinthMat);
  plinth.position.y = -0.0125;
  plinth.receiveShadow = true;
  scene.add(plinth);

  const plinthRingMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.55 });
  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(0.635, 0.005, 10, 72), plinthRingMat);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.002;
  scene.add(plinthRing);

  const studioGrid = new THREE.GridHelper(6.4, 24, 0x06b6d4, 0x94a3b8);
  studioGrid.position.y = 0.001;
  studioGrid.material.transparent = true;
  studioGrid.material.opacity = 0.18;
  studioGrid.visible = Boolean(state.studioGrid);
  scene.add(studioGrid);

  const mannequinRoot = new THREE.Group();
  scene.add(mannequinRoot);

  const customAvatarRoot = new THREE.Group();
  customAvatarRoot.visible = false;
  scene.add(customAvatarRoot);

  const landmarksRoot = new THREE.Group();
  landmarksRoot.visible = false;
  scene.add(landmarksRoot);

  const garmentRoot = new THREE.Group();
  scene.add(garmentRoot);

  let skeletonHelper = null;
  let customAvatarMeta = null;
  let customAvatarFit = null;

  let currentTextures = null;
  let garmentMat = null;
  let trimMat = null;
  let seamMat = null;
  let buttonMat = null;
  let partRefs = { front: null, back: null, leftSleeve: null, rightSleeve: null, skirt: null, collar: null, buttons: null };

  function disposeGroup(group) {
    const mats = new Set();
    const texs = new Set();
    group.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          mats.add(m);
          if (m.map) texs.add(m.map);
        }
      }
    });
    for (const t of texs) t.dispose();
    for (const m of mats) m.dispose();
    group.clear();
  }

  function clearSkeletonHelper() {
    if (skeletonHelper) {
      scene.remove(skeletonHelper);
      if (skeletonHelper.geometry) skeletonHelper.geometry.dispose();
      if (skeletonHelper.material) {
        const mats = Array.isArray(skeletonHelper.material) ? skeletonHelper.material : [skeletonHelper.material];
        for (const m of mats) m.dispose();
      }
      skeletonHelper = null;
    }
  }

  function clearCustomAvatarInternal() {
    clearSkeletonHelper();
    disposeGroup(customAvatarRoot);
    customAvatarRoot.visible = false;
    customAvatarMeta = null;
    customAvatarFit = null;
  }

  function rebuildLandmarks() {
    disposeGroup(landmarksRoot);
    if (!state.showLandmarks) {
      landmarksRoot.visible = false;
      return;
    }
    const spec = DUMMY_SPECS[state.dummy] || DUMMY_SPECS.female_adult;
    const totalH = customAvatarFit ? customAvatarFit.height : spec.height;
    const m = state.measurements && typeof state.measurements === 'object' ? state.measurements : {};
    const ratios = [
      { key: 'neck', yFrac: 0.855, fallbackR: 0.068, color: 0x06b6d4 },
      { key: 'chest', yFrac: 0.725, fallbackR: 0.148, color: 0x22d3ee },
      { key: 'bust', yFrac: 0.705, fallbackR: 0.155, color: 0x8b5cf6 },
      { key: 'waist', yFrac: 0.595, fallbackR: 0.128, color: 0x06b6d4 },
      { key: 'hip', yFrac: 0.495, fallbackR: 0.165, color: 0xa78bfa },
      { key: 'knee', yFrac: 0.275, fallbackR: 0.095, color: 0x38bdf8 },
      { key: 'ankle', yFrac: 0.065, fallbackR: 0.065, color: 0x818cf8 }
    ];
    for (const item of ratios) {
      const y = totalH * item.yFrac;
      const circCm = Number(m[item.key]);
      const baseR = Number.isFinite(circCm) && circCm > 0
        ? THREE.MathUtils.clamp((circCm / 100) / (2 * Math.PI), 0.04, 0.45)
        : item.fallbackR * (totalH / 1.66);
      const pts = [];
      const segs = 48;
      const rx = item.key === 'knee' || item.key === 'ankle' ? baseR : baseR * 1.16;
      const rz = item.key === 'knee' || item.key === 'ankle' ? baseR : baseR * 0.86;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: item.key === 'bust' && !(Number(m.bust) > 0) ? 0.35 : 0.85
      });
      const ring = new THREE.LineLoop(geo, mat);
      ring.userData.landmark = item.key;
      landmarksRoot.add(ring);
    }
    landmarksRoot.visible = true;
  }

  function rebuildMannequin() {
    disposeGroup(mannequinRoot);
    const spec = DUMMY_SPECS[state.dummy] || DUMMY_SPECS.female_adult;
    const meshGroup = spec.kind === 'dress_form'
      ? buildDressForm(state.avatarStyle)
      : buildHumanMannequin(spec, maxAniso, state.avatarStyle);
    mannequinRoot.add(meshGroup);
    mannequinRoot.visible = state.mannequin && !customAvatarMeta;
    const st = AVATAR_STYLES[state.avatarStyle] || AVATAR_STYLES.studio;
    plinthRingMat.color.set(st.ringColor);
    plinthRingMat.opacity = st.ringOpacity;
    if (state.showLandmarks) rebuildLandmarks();
  }

  function buildMaterial() {
    if (currentTextures) {
      currentTextures.map.dispose();
      currentTextures.bumpMap.dispose();
    }
    currentTextures = createFabricTextures(state.fabric, state.color, maxAniso);
    const props = FABRIC_PROPS[state.fabric] || FABRIC_PROPS.cotton;

    if (!garmentMat) {
      garmentMat = new THREE.MeshPhysicalMaterial({
        side: THREE.DoubleSide,
        map: currentTextures.map,
        bumpMap: currentTextures.bumpMap,
        bumpScale: props.bumpScale,
        roughness: props.roughness,
        metalness: props.metalness,
        sheen: props.sheen,
        sheenRoughness: props.sheenRoughness,
        sheenColor: new THREE.Color('#ffffff'),
        wireframe: state.wireframe
      });
    } else {
      garmentMat.map = currentTextures.map;
      garmentMat.bumpMap = currentTextures.bumpMap;
      garmentMat.bumpScale = props.bumpScale;
      garmentMat.roughness = props.roughness;
      garmentMat.metalness = props.metalness;
      garmentMat.sheen = props.sheen;
      garmentMat.sheenRoughness = props.sheenRoughness;
      garmentMat.wireframe = state.wireframe;
      garmentMat.needsUpdate = true;
    }

    if (!trimMat) {
      trimMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(shade(state.color, -20)),
        roughness: 0.72,
        metalness: 0.02,
        wireframe: state.wireframe
      });
    } else {
      trimMat.color.set(shade(state.color, -20));
      trimMat.wireframe = state.wireframe;
    }

    if (!seamMat) {
      seamMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72 });
    }
    if (!buttonMat) {
      buttonMat = new THREE.MeshPhysicalMaterial({
        color: 0xe9e2d4,
        roughness: 0.18,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12
      });
    }
  }

  function clearGarmentMeshes() {
    garmentRoot.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
    });
    garmentRoot.clear();
    partRefs = { front: null, back: null, leftSleeve: null, rightSleeve: null, skirt: null, collar: null, buttons: null };
  }

  function resolveSilhouette() {
    if (state.silhouette && state.silhouette !== 'auto') return state.silhouette;
    const pd = state.patternData;
    if (!pd || !pd.pieces || !pd.pieces.length) return 'tee';
    const hasSkirt = pd.pieces.some(p => p.kind === 'skirt' || /rok|skirt/i.test(p.name || ''));
    const hasFront = pd.pieces.some(p => p.kind === 'front' || /depan|front/i.test(p.name || ''));
    const hasButtons = pd.pieces.some(p => (p.buttonCount || 0) > 0);
    if (hasSkirt && hasFront) return 'dress';
    if (hasSkirt) return 'skirt';
    if (hasButtons) return 'shirt';
    return 'tee';
  }

  function getActiveFit() {
    return (DUMMY_SPECS[state.dummy] || DUMMY_SPECS.female_adult).fit;
  }

  function rebuildGarment() {
    buildMaterial();
    clearGarmentMeshes();

    const sil = resolveSilhouette();
    const fit = getActiveFit();
    const pd = state.patternData || {};
    const isChild = state.dummy === 'girl_child' || state.dummy === 'boy_child';
    const frontPiece = pd.pieces?.find(p => p.kind === 'front' || /depan|front/i.test(p.name || ''));

    // Keep garment fit anchored cleanly to the selected body type (subtle ±8% influence from 2D CAD ratios)
    const ratioBoost = frontPiece ? THREE.MathUtils.clamp(((frontPiece.w * 2) / 100) / 0.48, 0.92, 1.08) : 1.0;
    const bodiceW = fit.bodiceW * (isChild ? 1.0 : (0.7 + 0.3 * ratioBoost));
    const bodiceH = fit.bodiceH;
    const sleeveL = sil === 'shirt' ? fit.sleeveLongL : fit.sleeveL;
    const hasBodice = sil !== 'skirt';
    const hasSleeves = sil === 'tee' || sil === 'shirt' || sil === 'dress';
    const hasSkirt = sil === 'skirt' || sil === 'dress';
    const isShirt = sil === 'shirt';

    if (hasBodice) {
      const fGeo = createShellPanelGeometry({
        side: 'front',
        width: bodiceW,
        height: bodiceH,
        bustDepth: fit.bustDepthF,
        waistPinch: sil === 'dress' ? Math.max(0.70, fit.waistPinch - 0.06) : fit.waistPinch,
        neckDrop: isShirt ? fit.neckDrop * 0.9 : fit.neckDrop,
        isShirt
      });
      const bGeo = createShellPanelGeometry({
        side: 'back',
        width: bodiceW,
        height: bodiceH,
        bustDepth: fit.bustDepthB,
        waistPinch: sil === 'dress' ? Math.max(0.70, fit.waistPinch - 0.06) : fit.waistPinch,
        neckDrop: fit.neckDrop * 0.36,
        isShirt
      });
      const frontMesh = new THREE.Mesh(fGeo, garmentMat);
      frontMesh.position.set(0, fit.bodiceCenterY, 0.006);
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;

      const backMesh = new THREE.Mesh(bGeo, garmentMat);
      backMesh.position.set(0, fit.bodiceCenterY, -0.012);
      backMesh.castShadow = true;
      backMesh.receiveShadow = true;

      if (state.seams) {
        frontMesh.add(new THREE.LineSegments(createSeamLinesFromGeometry(fGeo, null), seamMat));
        backMesh.add(new THREE.LineSegments(createSeamLinesFromGeometry(null, bGeo), seamMat));
      }

      garmentRoot.add(frontMesh, backMesh);
      partRefs.front = frontMesh;
      partRefs.back = backMesh;

      const collarGroup = new THREE.Group();
      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(fit.collarR, isShirt ? 0.019 : 0.013, 16, 40),
        trimMat
      );
      collarRing.rotation.x = Math.PI / 2 - 0.16;
      collarRing.scale.set(1.06, 0.9, 1.08);
      collarRing.castShadow = true;
      collarGroup.add(collarRing);
      collarGroup.position.set(0, fit.collarY, -0.002);
      garmentRoot.add(collarGroup);
      partRefs.collar = collarGroup;

      if (isShirt || (pd.pieces?.some(p => (p.buttonCount || 0) > 0))) {
        const btnCount = Math.max(5, Math.min(8, pd.pieces?.reduce((s, p) => s + (p.buttonCount || 0), 0) || 6));
        const btnGroup = new THREE.Group();
        const placket = new THREE.Mesh(new THREE.BoxGeometry(isChild ? 0.024 : 0.030, bodiceH * 0.88, 0.010), trimMat);
        placket.position.set(0, -0.015, fit.bustDepthF + 0.018);
        btnGroup.add(placket);
        for (let i = 0; i < btnCount; i++) {
          const t = i / Math.max(1, btnCount - 1);
          const by = THREE.MathUtils.lerp(bodiceH * 0.34, -bodiceH * 0.36, t);
          const bz = fit.bustDepthF + 0.024 - Math.pow(Math.abs(t - 0.25), 2) * 0.028;
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(isChild ? 0.0065 : 0.008, isChild ? 0.0065 : 0.008, 0.0045, 16), buttonMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(0, by, bz);
          btnGroup.add(btn);
        }
        btnGroup.position.set(0, fit.bodiceCenterY, 0.006);
        garmentRoot.add(btnGroup);
        partRefs.buttons = btnGroup;
      }
    }

    if (hasSleeves) {
      const sTopR = sil === 'shirt' ? fit.sleeveTopR * 0.94 : fit.sleeveTopR;
      const sBotR = sil === 'shirt' ? fit.sleeveBotR * 0.78 : fit.sleeveBotR;
      const lGeo = createSleeveGeometry(-1, sleeveL, sTopR, sBotR);
      const rGeo = createSleeveGeometry(1, sleeveL, sTopR, sBotR);

      const leftSleeve = new THREE.Mesh(lGeo, garmentMat);
      leftSleeve.position.set(-fit.sleeveX, fit.sleeveY, -0.006);
      leftSleeve.rotation.z = -fit.sleeveAngle;
      leftSleeve.castShadow = true;
      leftSleeve.receiveShadow = true;

      const rightSleeve = new THREE.Mesh(rGeo, garmentMat);
      rightSleeve.position.set(fit.sleeveX, fit.sleeveY, -0.006);
      rightSleeve.rotation.z = fit.sleeveAngle;
      rightSleeve.castShadow = true;
      rightSleeve.receiveShadow = true;

      garmentRoot.add(leftSleeve, rightSleeve);
      partRefs.leftSleeve = leftSleeve;
      partRefs.rightSleeve = rightSleeve;
    }

    if (hasSkirt) {
      const skirtH = sil === 'dress' ? fit.dressSkirtH : fit.skirtH;
      const skGeo = createPleatedSkirtGeometry(fit.skirtWaistR, sil === 'dress' ? fit.skirtHemR * 1.05 : fit.skirtHemR, skirtH, sil === 'dress' ? 16 : 12);
      const skirtMesh = new THREE.Mesh(skGeo, garmentMat);
      skirtMesh.position.set(0, fit.skirtWaistY, -0.004);
      skirtMesh.castShadow = true;
      skirtMesh.receiveShadow = true;

      const belt = new THREE.Mesh(new THREE.TorusGeometry(fit.skirtWaistR * 1.01, isChild ? 0.011 : 0.014, 14, 42), trimMat);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1, 0.86, 1);
      belt.position.y = 0.004;
      skirtMesh.add(belt);

      garmentRoot.add(skirtMesh);
      partRefs.skirt = skirtMesh;
    }

    applyExplodePositions(curExplode);
  }

  function applyExplodePositions(t) {
    const k = THREE.MathUtils.clamp(t, 0, 1);
    const fit = getActiveFit();
    const isChild = state.dummy === 'girl_child' || state.dummy === 'boy_child';
    const spread = isChild ? 0.78 : 1.0;

    if (partRefs.front) partRefs.front.position.z = 0.006 + k * 0.42 * spread;
    if (partRefs.back) partRefs.back.position.z = -0.012 - k * 0.42 * spread;
    if (partRefs.buttons) partRefs.buttons.position.z = 0.006 + k * 0.54 * spread;
    if (partRefs.collar) partRefs.collar.position.y = fit.collarY + k * 0.24 * spread;
    if (partRefs.leftSleeve) {
      partRefs.leftSleeve.position.x = -fit.sleeveX - k * 0.44 * spread;
      partRefs.leftSleeve.position.y = fit.sleeveY + k * 0.09 * spread;
    }
    if (partRefs.rightSleeve) {
      partRefs.rightSleeve.position.x = fit.sleeveX + k * 0.44 * spread;
      partRefs.rightSleeve.position.y = fit.sleeveY + k * 0.09 * spread;
    }
    if (partRefs.skirt) {
      partRefs.skirt.position.y = fit.skirtWaistY - k * 0.24 * spread;
    }
  }

  function applyLighting(preset) {
    state.lighting = preset || 'studio';
    if (preset === 'warm') {
      scene.background.set('#f5efe6');
      scene.fog.color.set('#f5efe6');
      floorMat.color.set('#ece3d5');
      plinthMat.color.set('#f9f4ec');
      hemiLight.color.set(0xffe8c8);
      hemiLight.groundColor.set(0x8a6d52);
      hemiLight.intensity = 0.9;
      keyLight.color.set(0xffdfad);
      keyLight.intensity = 2.3;
      rimLight.color.set(0xf5c89b);
      rimLight.intensity = 0.95;
      renderer.toneMappingExposure = 1.1;
      studioGrid.material.opacity = 0.14;
    } else if (preset === 'runway') {
      scene.background.set('#0e1420');
      scene.fog.color.set('#0e1420');
      floorMat.color.set('#141c2c');
      plinthMat.color.set('#1f293d');
      hemiLight.color.set(0x94b8ff);
      hemiLight.groundColor.set(0x1f2532);
      hemiLight.intensity = 0.55;
      keyLight.color.set(0xfff5eb);
      keyLight.intensity = 2.6;
      rimLight.color.set(0x60a5fa);
      rimLight.intensity = 1.85;
      renderer.toneMappingExposure = 1.15;
      studioGrid.material.opacity = 0.24;
    } else if (preset === 'atelier') {
      scene.background.set('#070d18');
      scene.fog.color.set('#070d18');
      floorMat.color.set('#0b1324');
      plinthMat.color.set('#152038');
      hemiLight.color.set(0x67e8f9);
      hemiLight.groundColor.set(0x312e81);
      hemiLight.intensity = 0.72;
      keyLight.color.set(0xf8fafc);
      keyLight.intensity = 2.4;
      rimLight.color.set(0xa78bfa);
      rimLight.intensity = 2.15;
      renderer.toneMappingExposure = 1.18;
      studioGrid.material.opacity = 0.32;
    } else {
      scene.background.set('#eef2f7');
      scene.fog.color.set('#eef2f7');
      floorMat.color.set('#e6ebf2');
      plinthMat.color.set('#f4f7fb');
      hemiLight.color.set(0xdce8f8);
      hemiLight.groundColor.set(0x8b7e70);
      hemiLight.intensity = 0.95;
      keyLight.color.set(0xfff4e4);
      keyLight.intensity = 2.0;
      rimLight.color.set(0xc8e0ff);
      rimLight.intensity = 1.15;
      renderer.toneMappingExposure = 1.08;
      studioGrid.material.opacity = 0.16;
    }
    requestRender();
  }

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || !gl.fenceSync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function requestRender() {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      let keepGoing = false;
      if (Math.abs(curExplode - state.explode) > 0.002) {
        curExplode = isSoftwareGl ? state.explode : THREE.MathUtils.damp(curExplode, state.explode, 8.5, dt);
        applyExplodePositions(curExplode);
        if (Math.abs(curExplode - state.explode) > 0.002) keepGoing = true;
      }
      if (transitioning) {
        if (isSoftwareGl) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetLookAt);
          transitioning = false;
        } else {
          camera.position.lerp(_targetCamPos, 1 - Math.exp(-9 * dt));
          controls.target.lerp(_targetLookAt, 1 - Math.exp(-9 * dt));
          if (camera.position.distanceTo(_targetCamPos) < 0.01 && controls.target.distanceTo(_targetLookAt) < 0.01) {
            transitioning = false;
          } else {
            keepGoing = true;
          }
        }
      }
      if (state.autoRotate && !isSoftwareGl) {
        controls.autoRotate = true;
        keepGoing = true;
      } else {
        controls.autoRotate = false;
      }

      controls.update();
      renderer.render(scene, camera);

      const done = () => {
        renderBusy = false;
        if (!disposed && (renderDirty || keepGoing)) requestRender();
      };
      if (isSoftwareGl) afterDraw(done);
      else done();
    });
  }

  controls.addEventListener('change', requestRender);
  controls.addEventListener('start', () => {
    transitioning = false;
  });

  function onResize() {
    if (disposed) return;
    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    requestRender();
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  if (ro) ro.observe(container);
  window.addEventListener('resize', onResize);

  // Build initial scene
  rebuildMannequin();
  rebuildGarment();
  applyLighting(state.lighting);
  if (!isSoftwareGl && renderer.compile) {
    renderer.compile(scene, camera);
  }
  requestRender();

  function frameCameraForDummy() {
    const fit = customAvatarFit || getActiveFit();
    _targetCamPos.set(...fit.camPos);
    _targetLookAt.set(...fit.camTarget);
    transitioning = true;
  }

  return {
    getSilhouette: resolveSilhouette,
    getDummy: () => state.dummy,
    getAvatarStyle: () => state.avatarStyle,
    getAvatarMeta: () => (customAvatarMeta ? { ...customAvatarMeta } : null),
    setAvatarStyle(style) {
      if (!AVATAR_STYLES[style]) return;
      state.avatarStyle = style;
      rebuildMannequin();
      if (customAvatarMeta) {
        const st = AVATAR_STYLES[style];
        plinthRingMat.color.set(st.ringColor);
        plinthRingMat.opacity = st.ringOpacity;
      }
      requestRender();
    },
    setStudioGrid(visible) {
      state.studioGrid = Boolean(visible);
      studioGrid.visible = state.studioGrid;
      requestRender();
    },
    assembleGarment() {
      // Smoothly combine/merge exploded panels directly onto the avatar with a cyan stitch highlight.
      curExplode = Math.max(curExplode, 0.72);
      state.explode = 0;
      if (seamMat) { seamMat.color.set(0x22d3ee); seamMat.opacity = 0.96; }
      applyExplodePositions(curExplode);
      requestRender();
    },
    separateGarment() {
      state.explode = 0.85;
      if (seamMat) { seamMat.color.set(0xf8fafc); seamMat.opacity = 0.72; }
      requestRender();
    },
    setDummy(dummyType) {
      if (!DUMMY_SPECS[dummyType]) return;
      const hadCustom = Boolean(customAvatarMeta);
      if (!hadCustom && dummyType === state.dummy) return;
      if (hadCustom) clearCustomAvatarInternal();
      state.dummy = dummyType;
      rebuildMannequin();
      rebuildGarment();
      frameCameraForDummy();
      requestRender();
    },
    loadCustomAvatar(object3d, meta = {}) {
      if (!object3d || typeof object3d !== 'object') return false;
      clearCustomAvatarInternal();
      object3d.traverse(obj => {
        if (obj.isMesh) {
          obj.castShadow = !isSoftwareGl;
          obj.receiveShadow = true;
        }
      });
      customAvatarRoot.add(object3d);
      customAvatarRoot.visible = state.mannequin;
      mannequinRoot.visible = false;
      const box = new THREE.Box3().setFromObject(object3d);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const h = Math.max(size.y, 0.35);
      const dist = Math.max(h * 1.65, 1.35);
      customAvatarFit = {
        height: h,
        camPos: [0.55, Math.max(center.y + h * 0.14, 0.7), dist],
        camTarget: [0, Math.max(center.y, h * 0.45), 0]
      };
      customAvatarMeta = { ...meta, heightM: Number(h.toFixed(3)) };
      let hasBones = false;
      object3d.traverse(obj => {
        if (obj.isBone || obj.isSkinnedMesh) hasBones = true;
      });
      if (hasBones) {
        skeletonHelper = new THREE.SkeletonHelper(object3d);
        skeletonHelper.visible = state.showSkeleton;
        scene.add(skeletonHelper);
      }
      if (state.showLandmarks) rebuildLandmarks();
      frameCameraForDummy();
      requestRender();
      return true;
    },
    clearCustomAvatar() {
      if (!customAvatarMeta) return;
      clearCustomAvatarInternal();
      mannequinRoot.visible = state.mannequin;
      if (state.showLandmarks) rebuildLandmarks();
      frameCameraForDummy();
      requestRender();
    },
    setSkeletonVisible(visible) {
      state.showSkeleton = Boolean(visible);
      if (skeletonHelper) skeletonHelper.visible = state.showSkeleton;
      requestRender();
    },
    setLandmarksVisible(visible, measurements) {
      state.showLandmarks = Boolean(visible);
      if (measurements !== undefined) state.measurements = measurements || null;
      rebuildLandmarks();
      requestRender();
    },
    setFabric(fabric) {
      state.fabric = fabric;
      buildMaterial();
      requestRender();
    },
    setColor(hex) {
      state.color = hex;
      buildMaterial();
      requestRender();
    },
    setSilhouette(sil) {
      state.silhouette = sil;
      rebuildGarment();
      requestRender();
    },
    setExplode(v) {
      state.explode = THREE.MathUtils.clamp(Number(v) || 0, 0, 1);
      requestRender();
    },
    setLighting(preset) {
      applyLighting(preset);
    },
    setCameraPreset(view) {
      const fit = getActiveFit();
      const ty = fit.camTarget[1];
      const d = fit.camPos[2];
      const presets = {
        front: { pos: [0, ty + 0.34, d], target: [0, ty, 0] },
        back: { pos: [0, ty + 0.34, -d], target: [0, ty, 0] },
        side: { pos: [d, ty + 0.34, 0], target: [0, ty, 0] },
        threeq: { pos: [...fit.camPos], target: [...fit.camTarget] },
        top: { pos: [0, ty + d * 1.15, 0.72], target: [0, ty, 0] }
      };
      const p = presets[view] || presets.threeq;
      _targetCamPos.set(...p.pos);
      _targetLookAt.set(...p.target);
      transitioning = true;
      requestRender();
    },
    setOptions(opts = {}) {
      if (typeof opts.seams === 'boolean') {
        state.seams = opts.seams;
        rebuildGarment();
      }
      if (typeof opts.wireframe === 'boolean') {
        state.wireframe = opts.wireframe;
        if (garmentMat) garmentMat.wireframe = state.wireframe;
        if (trimMat) trimMat.wireframe = state.wireframe;
      }
      if (typeof opts.mannequin === 'boolean') {
        state.mannequin = opts.mannequin;
        mannequinRoot.visible = state.mannequin && !customAvatarMeta;
        customAvatarRoot.visible = state.mannequin && Boolean(customAvatarMeta);
      }
      if (typeof opts.autoRotate === 'boolean') {
        state.autoRotate = opts.autoRotate;
      }
      requestRender();
    },
    updatePatternData(patternData) {
      state.patternData = patternData;
      rebuildGarment();
      requestRender();
    },
    capturePNG() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    reset() {
      state.explode = 0;
      state.autoRotate = false;
      frameCameraForDummy();
      requestRender();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
      controls.dispose();
      clearGarmentMeshes();
      clearCustomAvatarInternal();
      disposeGroup(landmarksRoot);
      disposeGroup(mannequinRoot);
      if (currentTextures) {
        currentTextures.map.dispose();
        currentTextures.bumpMap.dispose();
      }
      garmentMat?.dispose();
      trimMat?.dispose();
      seamMat?.dispose();
      buttonMat?.dispose();
      floorMat.dispose();
      plinthMat.dispose();
      plinthRingMat.dispose();
      plinthRing.geometry.dispose();
      studioGrid.geometry.dispose();
      studioGrid.material.dispose();
      contactTex.dispose();
      envTex.dispose();
      floor.geometry.dispose();
      plinth.geometry.dispose();
      contactShadow.geometry.dispose();
      contactShadow.material.dispose();
      renderer.dispose();
    }
  };
}
