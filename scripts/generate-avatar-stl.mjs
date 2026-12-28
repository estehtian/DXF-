import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'public', 'assets', 'avatars');
const outPath = path.join(outDir, 'female-mannequin-reference.stl');

// Smooth cubic Catmull-Rom interpolation for organic anatomical curves
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function sampleTable(rows, y) {
  if (y <= rows[0][0]) return rows[0].slice(1);
  const last = rows[rows.length - 1];
  if (y >= last[0]) return last.slice(1);
  let i = 0;
  while (i < rows.length - 2 && y > rows[i + 1][0]) i++;
  const r0 = rows[Math.max(0, i - 1)];
  const r1 = rows[i];
  const r2 = rows[i + 1];
  const r3 = rows[Math.min(rows.length - 1, i + 2)];
  const span = Math.max(1e-6, r2[0] - r1[0]);
  const t = Math.max(0, Math.min(1, (y - r1[0]) / span));
  const out = [];
  for (let c = 1; c < r1.length; c++) {
    out.push(catmullRom(r0[c], r1[c], r2[c], r3[c], t));
  }
  return out;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gauss(x, center, sigma) {
  const d = (x - center) / sigma;
  return Math.exp(-0.5 * d * d);
}

function averageRing(ring) {
  let sx = 0, sy = 0, sz = 0;
  for (const p of ring) {
    sx += p[0]; sy += p[1]; sz += p[2];
  }
  const n = ring.length || 1;
  return [sx / n, sy / n, sz / n];
}

// Triangle mesh builder with guaranteed outward winding check per closed shell
class ShellBuilder {
  constructor(name) {
    this.name = name;
    this.tris = [];
  }

  addTri(a, b, c) {
    this.tris.push([a, b, c]);
  }

  addQuad(a, b, c, d) {
    this.tris.push([a, b, c]);
    this.tris.push([a, c, d]);
  }

  signedVolume() {
    let v = 0;
    for (const [a, b, c] of this.tris) {
      v += (
        a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])
      ) / 6;
    }
    return v;
  }

  ensureOutwardWinding() {
    if (this.signedVolume() < 0) {
      for (const t of this.tris) {
        const tmp = t[1];
        t[1] = t[2];
        t[2] = tmp;
      }
    }
  }

  addClosedLoft(rings, bottomCenter = null, topCenter = null) {
    const n = rings[0].length;
    for (let r = 0; r < rings.length - 1; r++) {
      const r0 = rings[r];
      const r1 = rings[r + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.addQuad(r0[i], r0[j], r1[j], r1[i]);
      }
    }
    const bc = bottomCenter || averageRing(rings[0]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.addTri(bc, rings[0][j], rings[0][i]);
    }
    const topRing = rings[rings.length - 1];
    const tc = topCenter || averageRing(topRing);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.addTri(tc, topRing[i], topRing[j]);
    }
    this.ensureOutwardWinding();
  }
}

// ---------------------------------------------------------------------------
// 1. Torso & Angled Neck (mm, Y-up, +Z front, X-right)
// Smooth, crease-free couture dress form profile matched to 3-view reference
// ---------------------------------------------------------------------------
function buildTorsoShell() {
  const shell = new ShellBuilder('torso');
  // [y, rx, rzFront, rzBack, zCenter, squareness]
  const profile = [
    [400,  34,  48,  52,  -4, 0.04], // pelvis saddle base
    [422, 102,  76,  88,  -7, 0.08], // lower pubis / glute base
    [455, 148,  90, 104,  -8, 0.10], // lower hip
    [495, 162,  95, 108,  -6, 0.11], // full hip / glute level (~94 cm)
    [548, 154,  92,  98,  -1, 0.09], // mid hip
    [605, 134,  86,  84,   6, 0.05], // high hip
    [658, 114,  79,  75,  10, 0.03], // low waist
    [694, 108,  76,  72,  11, 0.02], // natural waist (~63 cm)
    [740, 115,  80,  77,   7, 0.04], // lower ribcage
    [790, 128,  88,  84,   2, 0.06], // underbust
    [835, 138,  95,  90,  -2, 0.06], // lower bust
    [880, 145,  99,  95,  -6, 0.06], // bust apex line
    [930, 146,  94,  96, -10, 0.08], // upper chest / axilla level
    [968, 144,  82,  86, -11, 0.10], // shoulder socket blend
    [998, 126,  72,  74, -10, 0.06], // trapezius slope
    [1028, 76,  58,  59,  -8, 0.02], // neck base flare
    [1050, 54,  53,  53,  -5, 0.00], // neck collar seam
    [1082, 48,  48,  49,   0, 0.00], // mid neck leaning forward
    [1108, 45,  46,  46,   5, 0.00], // under neck cap
    [1114, 44,  45,  45,   6, 0.00]
  ];

  const yMin = 400;
  const yMax = 1114;
  const slices = 88;
  const segs = 80;
  const rings = [];

  for (let s = 0; s <= slices; s++) {
    const t = s / slices;
    const yBase = yMin + t * (yMax - yMin);
    const [rx, rzF, rzB, zC, sq] = sampleTable(profile, yBase);

    // Smooth forward tilt on neck matching reference side profile
    const neckTiltBlend = smoothstep(1042, 1114, yBase);
    const tiltRad = 0.195 * neckTiltBlend; // ~11.2° forward slant

    const bustEnv = smoothstep(785, 845, yBase) * (1 - smoothstep(940, 1005, yBase));
    const clavEnv = smoothstep(925, 975, yBase) * (1 - smoothstep(1025, 1060, yBase));
    const navelEnv = smoothstep(580, 608, yBase) * (1 - smoothstep(622, 650, yBase));
    const gluteEnv = smoothstep(398, 440, yBase) * (1 - smoothstep(545, 620, yBase));
    const lumbarEnv = smoothstep(555, 640, yBase) * (1 - smoothstep(820, 910, yBase));
    const scapEnv = smoothstep(835, 895, yBase) * (1 - smoothstep(975, 1020, yBase));

    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a); // +Z front, -Z back

      const sqMod = 1 + sq * Math.pow(Math.sin(2 * a), 2) * 0.16;
      const rX = rx * sqMod;
      const rZ = (sa >= 0 ? rzF : rzB) * sqMod;

      let x = ca * rX;
      let z = zC + sa * rZ;

      // Sculpted soft female bust (continuous smoothstep envelope -> zero creases)
      if (sa > 0 && bustEnv > 0.001) {
        const fw = Math.pow(sa, 0.85) * bustEnv;
        const leftLobe = gauss(x, -70, 44);
        const rightLobe = gauss(x, 70, 44);
        const vProfile = gauss(yBase, 874, 42);
        const underTear = 1 + 0.18 * gauss(yBase, 855, 22) - 0.12 * gauss(yBase, 822, 16);
        const sternumValley = 1 - 0.22 * gauss(x, 0, 22);
        z += (leftLobe + rightLobe) * vProfile * underTear * sternumValley * 33 * fw;
        x += (rightLobe - leftLobe) * vProfile * 3.5 * fw;
      }

      // Soft clavicle / sternum hollow
      if (sa > 0 && clavEnv > 0.001) {
        z -= gauss(x, 0, 22) * gauss(yBase, 995, 26) * 5.0 * sa * clavEnv;
      }

      // Subtle navel suggestion
      if (sa > 0 && navelEnv > 0.001) {
        z -= gauss(x, 0, 9.5) * gauss(yBase, 616, 10) * 3.2 * sa * navelEnv;
      }

      // Smooth rounded glutes matching back & side reference (no pointy ridge!)
      if (sa < 0 && gluteEnv > 0.001) {
        const bw = Math.pow(-sa, 0.8) * gluteEnv;
        const leftG = gauss(x, -64, 52);
        const rightG = gauss(x, 64, 52);
        const vG = gauss(yBase, 476, 56);
        const gluteCleft = 1 - 0.34 * gauss(x, 0, 20);
        z -= (leftG + rightG) * vG * gluteCleft * 21 * bw;
      }

      // Gentle lumbar spine curve
      if (sa < 0 && lumbarEnv > 0.001) {
        z += gauss(x, 0, 24) * gauss(yBase, 710, 110) * 5.2 * (-sa) * lumbarEnv;
      }

      // Gentle scapula contour
      if (sa < 0 && scapEnv > 0.001) {
        z -= (gauss(x, -70, 46) + gauss(x, 70, 46)) * gauss(yBase, 922, 46) * 7.0 * (-sa) * scapEnv;
      }

      const dzRel = z - zC;
      const y = yBase - dzRel * Math.tan(tiltRad);
      ring.push([x, y, z]);
    }
    rings.push(ring);
  }

  shell.addClosedLoft(rings, [0, 400, -4], null);
  return shell;
}

// ---------------------------------------------------------------------------
// 2. Angled Metallic Neck Cap Collar Ring
// ---------------------------------------------------------------------------
function buildNeckCapShell() {
  const shell = new ShellBuilder('neck_cap');
  const segs = 64;
  const tiltRad = 0.195;
  const zC = 6;
  const ringsSpec = [
    [1105, 44.5, 45.5],
    [1107, 47.0, 48.0],
    [1121, 46.2, 47.2],
    [1124, 43.2, 44.2]
  ];
  const rings = [];
  for (const [yBase, rx, rz] of ringsSpec) {
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const dz = Math.sin(a) * rz;
      const z = zC + dz;
      const y = yBase - dz * Math.tan(tiltRad);
      ring.push([x, y, z]);
    }
    rings.push(ring);
  }
  shell.addClosedLoft(rings, [0, 1105, zC], [0, 1124, zC]);
  return shell;
}

// ---------------------------------------------------------------------------
// 3. Sculpted Thighs & Knees (smooth hip blend, flat base y = 0 mm)
// ---------------------------------------------------------------------------
function buildLegShell(side) {
  const shell = new ShellBuilder(side < 0 ? 'left_leg' : 'right_leg');
  // [y, cx, cz, rx, rzF, rzB]
  const profile = [
    [0,   side * 64, -10, 50, 50, 54], // flat cut below knee
    [55,  side * 66,  -7, 53, 55, 56], // knee cap
    [115, side * 69,  -4, 58, 59, 59], // lower thigh seam
    [195, side * 74,  -2, 66, 65, 68], // mid thigh
    [290, side * 78,  -3, 76, 74, 80], // upper thigh
    [380, side * 80,  -6, 82, 81, 92], // upper groin / hamstring
    [455, side * 79,  -8, 82, 80, 99], // smoothly tucked into hip/glute
    [515, side * 72,  -7, 74, 72, 86]  // anchored deep inside torso hip
  ];
  const yMin = 0;
  const yMax = 515;
  const slices = 50;
  const segs = 40;
  const rings = [];

  for (let s = 0; s <= slices; s++) {
    const y = yMin + (s / slices) * (yMax - yMin);
    const [cx, cz, rx, rzF, rzB] = sampleTable(profile, y);
    const innerEnv = smoothstep(200, 290, y) * (1 - smoothstep(420, 480, y));
    const patEnv = smoothstep(30, 62, y) * (1 - smoothstep(95, 130, y));
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      let x = cx + ca * rx;
      let z = cz + sa * (sa >= 0 ? rzF : rzB);
      // Natural daylight gap between upper thighs
      if (ca * side < 0 && innerEnv > 0.001) {
        x += side * innerEnv * 4.5 * Math.pow(-ca * side, 1.5);
      }
      // Soft patella contour
      if (sa > 0 && patEnv > 0.001) {
        z += patEnv * gauss(x, cx, 26) * 4.0 * sa;
      }
      ring.push([x, y, z]);
    }
    rings.push(ring);
  }

  shell.addClosedLoft(rings, [side * 64, 0, -10], null);
  return shell;
}

// ---------------------------------------------------------------------------
// 4. Sculpted Arms with Rounded Deltoid Shoulder Caps + Palms
// Eliminates shoulder step so torso -> shoulder -> arm reads as one form
// ---------------------------------------------------------------------------
function buildArmShell(side) {
  const shell = new ShellBuilder(side < 0 ? 'left_arm' : 'right_arm');
  // [s, x, y, z, rx, rz]
  const pathPts = [
    [0.00, side * 118, 992, -11, 16, 18], // nested high under trapezius slope
    [0.04, side * 138, 982, -11, 34, 38], // smooth rounded shoulder crown
    [0.09, side * 158, 962, -11, 41, 44], // deltoid crest flush with torso
    [0.17, side * 174, 916, -13, 40, 43], // outer deltoid
    [0.30, side * 184, 818, -17, 36, 39], // mid bicep
    [0.46, side * 191, 706, -22, 32, 34], // elbow (gentle bend back)
    [0.62, side * 199, 608,  -5, 31, 33], // upper forearm swell
    [0.78, side * 209, 505,  14, 22, 27], // lower forearm taper
    [0.86, side * 213, 456,  24, 19, 26], // wrist
    [0.93, side * 215, 412,  31, 14.5, 33], // palm
    [0.985, side * 212, 380, 33, 12, 32], // knuckle line
    [1.00, side * 211, 372,  33,  7, 25]  // rounded knuckle edge
  ];

  const steps = 56;
  const segs = 32;
  const rings = [];

  for (let st = 0; st <= steps; st++) {
    const t = st / steps;
    const [cx, cy, cz, rx, rz] = sampleTable(pathPts, t);
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz]);
    }
    rings.push(ring);
  }

  rings.reverse();
  shell.addClosedLoft(rings);
  return shell;
}

// ---------------------------------------------------------------------------
// 5. Sculpted Thumb & 4 Gently Curled Fingers
// ---------------------------------------------------------------------------
function buildDigitShell(name, pts) {
  const shell = new ShellBuilder(name);
  const steps = 14;
  const segs = 12;
  const rings = [];
  for (let st = 0; st <= steps; st++) {
    const t = st / steps;
    const [cx, cy, cz, r] = sampleTable(pts, t);
    const tip = t > 0.84 ? Math.sqrt(Math.max(0.08, 1 - Math.pow((t - 0.84) / 0.16, 2) * 0.85)) : 1;
    const rad = r * tip;
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * rad * 0.90, cy, cz + Math.sin(a) * rad]);
    }
    rings.push(ring);
  }
  rings.reverse();
  shell.addClosedLoft(rings);
  return shell;
}

function buildHandDigits(side) {
  const shells = [];
  const tag = side < 0 ? 'L' : 'R';
  const fingerSpecs = [
    ['index',  22, 72, 8.4, 18],
    ['middle',  7, 79, 8.7, 21],
    ['ring',   -8, 73, 8.1, 20],
    ['pinky', -22, 56, 7.0, 17]
  ];
  for (const [fn, zOff, len, baseR, curlX] of fingerSpecs) {
    const xBase = side * 211;
    const yBase = 382;
    const zBase = 33 + zOff;
    shells.push(buildDigitShell(`${tag}_${fn}`, [
      [0.00, xBase,                       yBase,              zBase,     baseR],
      [0.42, xBase - side * curlX * 0.28, yBase - len * 0.44, zBase + 3, baseR * 0.88],
      [0.78, xBase - side * curlX * 0.72, yBase - len * 0.78, zBase + 2, baseR * 0.74],
      [1.00, xBase - side * curlX,        yBase - len,        zBase,     baseR * 0.56]
    ]));
  }
  shells.push(buildDigitShell(`${tag}_thumb`, [
    [0.00, side * 212, 424, 56, 11.0],
    [0.45, side * 209, 394, 67,  9.4],
    [0.82, side * 201, 370, 71,  7.8],
    [1.00, side * 194, 355, 70,  6.2]
  ]));
  return shells;
}

function triNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function generate() {
  const shells = [
    buildTorsoShell(),
    buildNeckCapShell(),
    buildLegShell(-1),
    buildLegShell(1),
    buildArmShell(-1),
    buildArmShell(1),
    ...buildHandDigits(-1),
    ...buildHandDigits(1)
  ];

  const allTris = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const sh of shells) {
    for (const tri of sh.tris) {
      allTris.push(tri);
      for (const p of tri) {
        if (p[0] < minX) minX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[2] < minZ) minZ = p[2];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] > maxY) maxY = p[1];
        if (p[2] > maxZ) maxZ = p[2];
      }
    }
  }

  const shiftX = -(minX + maxX) / 2;
  const shiftY = -minY;
  const triCount = allTris.length;
  const buf = Buffer.alloc(84 + triCount * 50);

  const header = 'AGUScad Female Dress Form Mannequin (mm, Y-up, +Z front, watertight shells)';
  buf.write(header.slice(0, 80), 0, 'ascii');
  buf.writeUInt32LE(triCount, 80);

  let off = 84;
  for (const [a0, b0, c0] of allTris) {
    const a = [a0[0] + shiftX, a0[1] + shiftY, a0[2]];
    const b = [b0[0] + shiftX, b0[1] + shiftY, b0[2]];
    const c = [c0[0] + shiftX, c0[1] + shiftY, c0[2]];
    const n = triNormal(a, b, c);
    buf.writeFloatLE(n[0], off); off += 4;
    buf.writeFloatLE(n[1], off); off += 4;
    buf.writeFloatLE(n[2], off); off += 4;
    for (const p of [a, b, c]) {
      buf.writeFloatLE(p[0], off); off += 4;
      buf.writeFloatLE(p[1], off); off += 4;
      buf.writeFloatLE(p[2], off); off += 4;
    }
    buf.writeUInt16LE(0, off); off += 2;
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outPath, buf);

  console.log(JSON.stringify({
    outPath,
    shellCount: shells.length,
    triCount,
    byteSize: buf.length,
    dimsMm: {
      width: Number((maxX - minX).toFixed(1)),
      height: Number((maxY - minY).toFixed(1)),
      depth: Number((maxZ - minZ).toFixed(1))
    }
  }, null, 2));
}

generate();
