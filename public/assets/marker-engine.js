// AGUSCAD — Marker Studio 3000 Computational Engine
// Pure ES module (zero DOM dependencies) for browser and Node test execution.

export const DEFAULT_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const COMPONENT_TYPES = [
  'FRONT',
  'BACK',
  'SLEEVE',
  'COLLAR',
  'CUFF',
  'POCKET',
  'WAISTBAND',
  'FACING',
  'LINING',
  'OTHER'
];

export const FABRIC_TYPES = [
  'Woven Cotton',
  'Twill',
  'Poplin',
  'Denim',
  'Satin',
  'Silk',
  'Linen',
  'Jersey Knit',
  'Interlock',
  'French Terry',
  'Fleece',
  'Chiffon',
  'Gabardine',
  'Canvas',
  'Velvet',
  'Interlining'
];

export const UNIT_FACTORS = {
  mm: 10,
  cm: 1,
  in: 1 / 2.54
};

export const SIZE_COLORS = {
  XXS: '#38bdf8',
  XS: '#22c55e',
  S: '#ef4444',
  M: '#2563eb',
  L: '#eab308',
  XL: '#a855f7',
  XXL: '#f97316'
};

const EXTRA_PALETTE = ['#14b8a6', '#ec4899', '#84cc16', '#06b6d4', '#f43f5e', '#6366f1'];

export function getSizeColor(size, idx = 0) {
  const key = String(size || '').trim().toUpperCase();
  return SIZE_COLORS[key] || EXTRA_PALETTE[Math.abs(idx) % EXTRA_PALETTE.length];
}

// ---------- Unit Conversion ----------

export function toCm(value, unit = 'cm') {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const f = UNIT_FACTORS[unit] || 1;
  return n / f;
}

export function fromCm(valueCm, unit = 'cm') {
  const n = Number(valueCm);
  if (!Number.isFinite(n)) return 0;
  const f = UNIT_FACTORS[unit] || 1;
  return n * f;
}

export function areaFromCm2(areaCm2, unit = 'cm') {
  const n = Number(areaCm2);
  if (!Number.isFinite(n)) return 0;
  const f = UNIT_FACTORS[unit] || 1;
  return n * f * f;
}

export function formatLength(valueCm, unit = 'cm', decimals) {
  const val = fromCm(valueCm, unit);
  const d = Number.isInteger(decimals) ? decimals : (unit === 'mm' ? 1 : 2);
  const suffix = unit === 'in' ? '"' : ` ${unit}`;
  return `${val.toFixed(d)}${suffix}`;
}

export function formatYardsAndInches(valueCm) {
  const totalIn = Math.round(Math.max(0, fromCm(valueCm, 'in')) * 100) / 100;
  const yd = Math.floor(totalIn / 36);
  const remIn = Math.round((totalIn - yd * 36) * 100) / 100;
  return `${yd}yd ${remIn.toFixed(2)}"`;
}

// ---------- Geometry Helpers ----------

export function roundNum(v, decimals = 3) {
  const m = 10 ** decimals;
  return Math.round((Number(v) || 0) * m) / m;
}

export function cleanPolygon(pts, eps = 1e-4) {
  if (!Array.isArray(pts)) return [];
  const out = [];
  for (const raw of pts) {
    const x = Number(raw?.x ?? raw?.[0]);
    const y = Number(raw?.y ?? raw?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(x - prev.x, y - prev.y) > eps) {
      out.push({ x, y });
    }
  }
  while (out.length >= 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= eps) {
      out.pop();
    } else {
      break;
    }
  }
  return out;
}

export function polygonAreaSigned(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(pts) {
  return Math.abs(polygonAreaSigned(pts));
}

export function polygonPerimeter(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return 0;
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    p += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return p;
}

export function ensureCCW(pts) {
  const c = cleanPolygon(pts);
  if (c.length < 3) return c;
  return polygonAreaSigned(c) < 0 ? c.slice().reverse() : c;
}

export function polygonBounds(pts) {
  if (!Array.isArray(pts) || pts.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    w: Math.max(0, maxX - minX),
    h: Math.max(0, maxY - minY)
  };
}

export function polygonCentroid(pts) {
  const c = cleanPolygon(pts);
  if (c.length === 0) return { x: 0, y: 0 };
  const a2 = polygonAreaSigned(c) * 6;
  if (Math.abs(a2) < 1e-6) {
    const b = polygonBounds(c);
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < c.length; i++) {
    const p1 = c[i];
    const p2 = c[(i + 1) % c.length];
    const cross = p1.x * p2.y - p2.x * p1.y;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }
  return { x: cx / a2, y: cy / a2 };
}

export function normalizePolygon(pts) {
  const ccw = ensureCCW(pts);
  if (!ccw.length) return [];
  const b = polygonBounds(ccw);
  return ccw.map(p => ({ x: roundNum(p.x - b.minX, 4), y: roundNum(p.y - b.minY, 4) }));
}

export function transformPoint(pt, opts = {}) {
  let x = Number(pt.x) || 0;
  let y = Number(pt.y) || 0;
  if (opts.mirrorX) x = -x;
  if (opts.mirrorY) y = -y;
  const rad = ((Number(opts.rotDeg) || 0) * Math.PI) / 180;
  if (rad !== 0) {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    x = rx;
    y = ry;
  }
  return {
    x: x + (Number(opts.tx) || 0),
    y: y + (Number(opts.ty) || 0)
  };
}

export function orientPolygon(pts, rotDeg = 0, mirrorX = false, mirrorY = false) {
  const raw = pts.map(p => transformPoint(p, { rotDeg, mirrorX, mirrorY }));
  const b = polygonBounds(raw);
  return raw.map(p => ({ x: p.x - b.minX, y: p.y - b.minY }));
}

export function getOrientedGeometry(piece, placement) {
  const basePts = normalizePolygon(piece.poly || []);
  const rotDeg = Number(placement?.rot) || 0;
  const mirrorX = Boolean(placement?.mirrorX);
  const mirrorY = Boolean(placement?.mirrorY);
  const tx = Number(placement?.x) || 0;
  const ty = Number(placement?.y) || 0;

  const orientedRaw = basePts.map(p => transformPoint(p, { rotDeg, mirrorX, mirrorY }));
  const rawB = polygonBounds(orientedRaw);
  const shiftX = -rawB.minX;
  const shiftY = -rawB.minY;

  const mapPt = p => {
    const t = transformPoint(p, { rotDeg, mirrorX, mirrorY });
    return { x: t.x + shiftX + tx, y: t.y + shiftY + ty };
  };

  const poly = basePts.map(mapPt);
  const bounds = polygonBounds(poly);

  const grain = piece.grainline
    ? { a: mapPt(piece.grainline.a), b: mapPt(piece.grainline.b) }
    : {
        a: mapPt({ x: rawB.w * 0.15, y: rawB.h * 0.5 }),
        b: mapPt({ x: rawB.w * 0.85, y: rawB.h * 0.5 })
      };

  const notches = (piece.notches || []).map(n => ({
    a: mapPt(n.a || n),
    b: n.b ? mapPt(n.b) : mapPt(n.a || n)
  }));

  const internals = (piece.internals || []).map(line =>
    (Array.isArray(line) ? line : []).map(mapPt)
  );

  return { poly, bounds, grain, notches, internals };
}

function orient2d(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a, b, p, eps = 1e-6) {
  return (
    p.x >= Math.min(a.x, b.x) - eps &&
    p.x <= Math.max(a.x, b.x) + eps &&
    p.y >= Math.min(a.y, b.y) - eps &&
    p.y <= Math.max(a.y, b.y) + eps
  );
}

export function segmentsIntersect(a, b, c, d, strict = false) {
  const eps = 1e-7;
  const o1 = orient2d(a, b, c);
  const o2 = orient2d(a, b, d);
  const o3 = orient2d(c, d, a);
  const o4 = orient2d(c, d, b);

  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
      ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }
  if (strict) return false;
  if (Math.abs(o1) <= eps && onSegment(a, b, c)) return true;
  if (Math.abs(o2) <= eps && onSegment(a, b, d)) return true;
  if (Math.abs(o3) <= eps && onSegment(c, d, a)) return true;
  if (Math.abs(o4) <= eps && onSegment(c, d, b)) return true;
  return false;
}

export function pointToSegmentDist(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function pointInPolygon(pt, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const hit = ((yi > pt.y) !== (yj > pt.y)) &&
      (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

export function boundsOverlap(a, b, margin = 0) {
  const eps = 1e-5;
  return !(
    a.maxX + margin <= b.minX + eps ||
    b.maxX + margin <= a.minX + eps ||
    a.maxY + margin <= b.minY + eps ||
    b.maxY + margin <= a.minY + eps
  );
}

export function polygonsMinDistance(polyA, polyB) {
  let minD = Infinity;
  for (let i = 0; i < polyA.length; i++) {
    const p = polyA[i];
    for (let j = 0; j < polyB.length; j++) {
      const d = pointToSegmentDist(p, polyB[j], polyB[(j + 1) % polyB.length]);
      if (d < minD) minD = d;
    }
  }
  for (let i = 0; i < polyB.length; i++) {
    const p = polyB[i];
    for (let j = 0; j < polyA.length; j++) {
      const d = pointToSegmentDist(p, polyA[j], polyA[(j + 1) % polyA.length]);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

export function polygonsOverlap(polyA, polyB, minGapCm = 0, boundsA = null, boundsB = null) {
  if (!polyA?.length || !polyB?.length) return false;
  const bA = boundsA || polygonBounds(polyA);
  const bB = boundsB || polygonBounds(polyB);
  if (!boundsOverlap(bA, bB, minGapCm)) return false;

  // Check strict edge crossing
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % polyA.length];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % polyB.length];
      if (segmentsIntersect(a1, a2, b1, b2, true)) return true;
    }
  }

  // Containment check (vertex or centroid inside the other polygon)
  const cA = polygonCentroid(polyA);
  const cB = polygonCentroid(polyB);
  if (pointInPolygon(cA, polyB) || pointInPolygon(cB, polyA)) return true;
  if (pointInPolygon(polyA[0], polyB) || pointInPolygon(polyB[0], polyA)) return true;

  // Minimum cutting clearance check
  if (minGapCm > 1e-4) {
    const dist = polygonsMinDistance(polyA, polyB);
    if (dist < minGapCm - 1e-3) return true;
  }

  return false;
}

export function validatePolygonGeometry(pts) {
  const cleaned = cleanPolygon(pts);
  const issues = [];
  if (cleaned.length < 3) {
    issues.push({ code: 'DEGENERATE', message: 'Polygon has fewer than 3 unique vertices.' });
    return { valid: false, areaCm2: 0, issues };
  }
  const area = polygonArea(cleaned);
  if (area < 0.25) {
    issues.push({ code: 'TINY_AREA', message: `Area is very small (${area.toFixed(2)} cm²).` });
  }
  const n = cleaned.length;
  for (let i = 0; i < n; i++) {
    const a1 = cleaned[i];
    const a2 = cleaned[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = cleaned[j];
      const b2 = cleaned[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2, true)) {
        issues.push({ code: 'SELF_INTERSECT', message: 'Contour has self-intersecting edges.' });
        return { valid: false, areaCm2: roundNum(area, 2), issues };
      }
    }
  }
  return { valid: issues.length === 0, areaCm2: roundNum(area, 2), issues };
}

// ---------- Component Classification & Parsers ----------

export function classifyComponent(name = '', kind = '') {
  const s = `${name} ${kind}`.toUpperCase();
  if (/LINING|FURING|INNER/.test(s)) return 'LINING';
  if (/FACING|\bFAC\b|LAPEL/.test(s)) return 'FACING';
  if (/WAISTBAND|\bWB\b|BAN PINGGANG/.test(s)) return 'WAISTBAND';
  if (/CUFF|MANSET/.test(s)) return 'CUFF';
  if (/COLLAR|\bCLR\b|KERAH|NECKBAND/.test(s)) return 'COLLAR';
  if (/POCKET|\bPKT\b|SAKU/.test(s)) return 'POCKET';
  if (/SLEEVE|\bSLV\b|LENGAN|TANGAN/.test(s)) return 'SLEEVE';
  if (/BACK|\bBK\b|BELAKANG/.test(s)) return 'BACK';
  if (/FRONT|\bFRT\b|DEPAN|BODICE/.test(s)) return 'FRONT';
  return 'OTHER';
}

function sampleCubicBezier(p0, p1, p2, p3, steps = 8) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt ** 3 * p0.x + 3 * mt ** 2 * t * p1.x + 3 * mt * t ** 2 * p2.x + t ** 3 * p3.x,
      y: mt ** 3 * p0.y + 3 * mt ** 2 * t * p1.y + 3 * mt * t ** 2 * p2.y + t ** 3 * p3.y
    });
  }
  return pts;
}

function sampleQuadBezier(p0, p1, p2, steps = 6) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt ** 2 * p0.x + 2 * mt * t * p1.x + t ** 2 * p2.x,
      y: mt ** 2 * p0.y + 2 * mt * t * p1.y + t ** 2 * p2.y
    });
  }
  return pts;
}

function parseSvgPathData(d) {
  const tokens = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];
  const subpaths = [];
  let cur = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;
  const nextNum = () => Number(tokens[i++]);
  const isCmd = t => /^[a-zA-Z]$/.test(t);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const u = cmd.toUpperCase();
    if (u === 'M') {
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      if (cur.length >= 3) subpaths.push(cur);
      cur = [{ x, y }];
      cx = sx = x;
      cy = sy = y;
      cmd = rel ? 'l' : 'L';
    } else if (u === 'L') {
      cx = nextNum() + (rel ? cx : 0);
      cy = nextNum() + (rel ? cy : 0);
      cur.push({ x: cx, y: cy });
    } else if (u === 'H') {
      cx = nextNum() + (rel ? cx : 0);
      cur.push({ x: cx, y: cy });
    } else if (u === 'V') {
      cy = nextNum() + (rel ? cy : 0);
      cur.push({ x: cx, y: cy });
    } else if (u === 'C') {
      const x1 = nextNum() + (rel ? cx : 0);
      const y1 = nextNum() + (rel ? cy : 0);
      const x2 = nextNum() + (rel ? cx : 0);
      const y2 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.push(...sampleCubicBezier({ x: cx, y: cy }, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }, 8));
      cx = x;
      cy = y;
    } else if (u === 'Q') {
      const x1 = nextNum() + (rel ? cx : 0);
      const y1 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cur.push(...sampleQuadBezier({ x: cx, y: cy }, { x: x1, y: y1 }, { x, y }, 6));
      cx = x;
      cy = y;
    } else if (u === 'Z') {
      if (cur.length >= 3) subpaths.push(cur);
      cur = [];
      cx = sx;
      cy = sy;
      cmd = '';
    } else {
      i++;
    }
  }
  if (cur.length >= 3) subpaths.push(cur);
  return subpaths;
}

function getSvgAttr(tag, attr) {
  const re = new RegExp(`\\b${attr}\\s*=\\s*["']([^"']*)["']`, 'i');
  const m = tag.match(re);
  return m ? m[1] : null;
}

export function parseSVGPatterns(svgText, opts = {}) {
  const scale = Number(opts.scale) || 1;
  const source = String(svgText || '');
  const pieces = [];
  let idx = 0;

  const addPoly = (rawPts, rawName, layer = '') => {
    const scaled = cleanPolygon(rawPts.map(p => ({ x: p.x * scale, y: p.y * scale })));
    if (scaled.length < 3) return;
    const norm = normalizePolygon(scaled);
    const val = validatePolygonGeometry(norm);
    if (val.areaCm2 < 0.25) return;
    idx++;
    const name = (rawName || `SVG Piece ${idx}`).trim();
    const b = polygonBounds(norm);
    pieces.push({
      id: `svg_${Date.now().toString(36)}_${idx}`,
      name,
      category: classifyComponent(name, layer),
      source: 'svg',
      poly: norm,
      w: roundNum(b.w, 2),
      h: roundNum(b.h, 2),
      areaCm2: val.areaCm2,
      grainline: { a: { x: b.w * 0.15, y: b.h * 0.5 }, b: { x: b.w * 0.85, y: b.h * 0.5 } },
      notches: [],
      internals: [],
      qtyPerGarment: 1,
      pair: /sleeve|cuff|pocket|facing/i.test(name),
      allowMirror: true,
      grainLocked: true,
      validation: val
    });
  };

  // <polygon> and <polyline>
  const polyTags = source.match(/<(polygon|polyline)\b[^>]*>/gi) || [];
  for (const tag of polyTags) {
    const ptsAttr = getSvgAttr(tag, 'points');
    if (!ptsAttr) continue;
    const nums = ptsAttr.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push({ x: Number(nums[i]), y: Number(nums[i + 1]) });
    }
    const label = getSvgAttr(tag, 'data-name') || getSvgAttr(tag, 'id') || '';
    addPoly(pts, label, 'polygon');
  }

  // <rect>
  const rectTags = source.match(/<rect\b[^>]*>/gi) || [];
  for (const tag of rectTags) {
    const w = Number(getSvgAttr(tag, 'width'));
    const h = Number(getSvgAttr(tag, 'height'));
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
    const x = Number(getSvgAttr(tag, 'x')) || 0;
    const y = Number(getSvgAttr(tag, 'y')) || 0;
    const label = getSvgAttr(tag, 'data-name') || getSvgAttr(tag, 'id') || '';
    // Skip obvious full-canvas background rect
    if (/^(bg|background|marker-bg|canvas-bg)$/i.test(label)) continue;
    addPoly(
      [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
      label,
      'rect'
    );
  }

  // <path>
  const pathTags = source.match(/<path\b[^>]*>/gi) || [];
  for (const tag of pathTags) {
    const d = getSvgAttr(tag, 'd');
    if (!d) continue;
    const label = getSvgAttr(tag, 'data-name') || getSvgAttr(tag, 'id') || '';
    const subpaths = parseSvgPathData(d);
    subpaths.forEach((sp, sIdx) => {
      addPoly(sp, label ? (subpaths.length > 1 ? `${label}_${sIdx + 1}` : label) : '', 'path');
    });
  }

  return pieces;
}

export function parseDXFPatterns(dxfText, opts = {}) {
  const unit = String(opts.unit || 'mm').toLowerCase();
  const scale = Number.isFinite(Number(opts.scale))
    ? Number(opts.scale)
    : (unit === 'mm' ? 0.1 : unit === 'in' ? 2.54 : 1);
  const flipY = opts.flipY !== false;

  const lines = String(dxfText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    pairs.push([lines[i].trim(), lines[i + 1].trim()]);
  }

  let inEntities = false;
  let cur = null;
  let polyOwner = null;
  const entities = [];

  for (let i = 0; i < pairs.length; i++) {
    const [code, val] = pairs[i];
    if (code === '0' && val === 'SECTION') {
      const next = pairs[i + 1];
      if (next && next[0] === '2' && next[1].toUpperCase() === 'ENTITIES') {
        inEntities = true;
      }
      continue;
    }
    if (code === '0' && val === 'ENDSEC') {
      if (cur) { entities.push(cur); cur = null; }
      inEntities = false;
      continue;
    }
    if (!inEntities) continue;

    if (code === '0') {
      if (cur) entities.push(cur);
      if (val === 'VERTEX' && polyOwner) {
        cur = { type: 'VERTEX', x: 0, y: 0, owner: polyOwner };
      } else if (val === 'SEQEND') {
        polyOwner = null;
        cur = null;
      } else {
        cur = { type: val.toUpperCase(), layer: '0', pts: [], text: '', closed: false };
        if (cur.type === 'POLYLINE') polyOwner = cur;
      }
      continue;
    }
    if (!cur) continue;

    if (code === '8') cur.layer = val;
    else if (code === '1') cur.text = val;
    else if (code === '70') cur.closed = (parseInt(val, 10) & 1) === 1;
    else if (code === '10') {
      const x = Number(val) * scale;
      if (cur.type === 'LWPOLYLINE') cur.pts.push({ x, y: 0 });
      else cur.x = x;
    } else if (code === '20') {
      const y = Number(val) * scale * (flipY ? -1 : 1);
      if (cur.type === 'LWPOLYLINE' && cur.pts.length) cur.pts[cur.pts.length - 1].y = y;
      else cur.y = y;
    } else if (code === '11') {
      cur.x2 = Number(val) * scale;
    } else if (code === '21') {
      cur.y2 = Number(val) * scale * (flipY ? -1 : 1);
    }

    if (cur.type === 'VERTEX' && code === '20' && cur.owner) {
      cur.owner.pts.push({ x: cur.x, y: cur.y });
    }
  }
  if (cur) entities.push(cur);

  const cutPolys = [];
  const grainLines = [];
  const notchLines = [];
  const texts = [];

  for (const e of entities) {
    const layerU = String(e.layer || '').toUpperCase();
    if (e.type === 'TEXT' || e.type === 'MTEXT') {
      if (e.text) texts.push({ x: e.x || 0, y: e.y || 0, text: e.text, layer: layerU });
    } else if (e.type === 'LINE') {
      if (/GRAIN/.test(layerU)) {
        grainLines.push({ a: { x: e.x || 0, y: e.y || 0 }, b: { x: e.x2 || 0, y: e.y2 || 0 } });
      } else if (/NOTCH/.test(layerU)) {
        notchLines.push({ a: { x: e.x || 0, y: e.y || 0 }, b: { x: e.x2 || 0, y: e.y2 || 0 } });
      }
    } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.pts.length >= 3) {
      if (/BORDER|MARKER_BORDER|FRAME/.test(layerU)) continue;
      if (/INTERNAL|SEW|GRADE_/.test(layerU) && !/CUT|BOUNDARY|0|1/.test(layerU)) continue;
      cutPolys.push(e);
    }
  }

  return cutPolys.map((e, idx) => {
    const bRaw = polygonBounds(e.pts);
    const norm = e.pts.map(p => ({ x: roundNum(p.x - bRaw.minX, 4), y: roundNum(p.y - bRaw.minY, 4) }));
    const ccw = normalizePolygon(norm);
    const b = polygonBounds(ccw);
    const val = validatePolygonGeometry(ccw);

    const hitInside = pt =>
      pt.x >= bRaw.minX - 1 && pt.x <= bRaw.maxX + 1 &&
      pt.y >= bRaw.minY - 1 && pt.y <= bRaw.maxY + 1;

    const lbl = texts.find(t => hitInside(t));
    const grainRaw = grainLines.find(g => hitInside(g.a) && hitInside(g.b));
    const notchesRaw = notchLines.filter(n => hitInside(n.a));

    const name = (lbl?.text || `DXF Piece ${idx + 1}`).trim();
    return {
      id: `dxf_${Date.now().toString(36)}_${idx + 1}`,
      name,
      category: classifyComponent(name, e.layer),
      source: 'dxf',
      poly: ccw,
      w: roundNum(b.w, 2),
      h: roundNum(b.h, 2),
      areaCm2: val.areaCm2,
      grainline: grainRaw
        ? {
            a: { x: grainRaw.a.x - bRaw.minX, y: grainRaw.a.y - bRaw.minY },
            b: { x: grainRaw.b.x - bRaw.minX, y: grainRaw.b.y - bRaw.minY }
          }
        : { a: { x: b.w * 0.15, y: b.h * 0.5 }, b: { x: b.w * 0.85, y: b.h * 0.5 } },
      notches: notchesRaw.map(n => ({
        a: { x: n.a.x - bRaw.minX, y: n.a.y - bRaw.minY },
        b: { x: n.b.x - bRaw.minX, y: n.b.y - bRaw.minY }
      })),
      internals: [],
      qtyPerGarment: 1,
      pair: /sleeve|cuff|pocket|facing|leg/i.test(name),
      allowMirror: true,
      grainLocked: true,
      validation: val
    };
  });
}

export function buildMarkerPieceFromCadStat(stat, idx = 0) {
  let pts = Array.isArray(stat?.poly) && stat.poly.length >= 3
    ? stat.poly.map(p => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }))
    : [
        { x: 0, y: 0 },
        { x: Math.max(1, Number(stat?.w) || 10), y: 0 },
        { x: Math.max(1, Number(stat?.w) || 10), y: Math.max(1, Number(stat?.h) || 10) },
        { x: 0, y: Math.max(1, Number(stat?.h) || 10) }
      ];
  const norm = normalizePolygon(pts);
  const b = polygonBounds(norm);
  const val = validatePolygonGeometry(norm);
  const name = String(stat?.name || `Piece ${idx + 1}`).trim();
  const category = classifyComponent(name, stat?.kind || '');
  const pair = Boolean(stat?.pair) || ['SLEEVE', 'CUFF', 'POCKET'].includes(category);
  const notchCount = Math.max(0, Number(stat?.notches) || 0);
  const notches = [];
  if (notchCount > 0 && norm.length >= 3) {
    for (let i = 0; i < Math.min(notchCount, 4); i++) {
      const v = norm[Math.floor((i * norm.length) / Math.min(notchCount, 4))];
      notches.push({ a: { x: v.x, y: v.y }, b: { x: v.x, y: v.y + 0.5 } });
    }
  }
  return {
    id: `cad_${idx}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`,
    name,
    category,
    source: 'cad',
    poly: norm,
    w: roundNum(b.w, 2),
    h: roundNum(b.h, 2),
    areaCm2: val.areaCm2,
    grainline: { a: { x: b.w * 0.15, y: b.h * 0.5 }, b: { x: b.w * 0.85, y: b.h * 0.5 } },
    notches,
    internals: [],
    qtyPerGarment: Math.max(1, Number(stat?.qty) || 1),
    pair,
    allowMirror: true,
    grainLocked: true,
    validation: val
  };
}

// ---------- Data Model & Default Project ----------

export function createDefaultFabric(overrides = {}) {
  const widthCm = Number(overrides.widthCm) || 152.4; // 60 inches
  const selvedgeLossCm = Number(overrides.selvedgeLossCm) ?? 2.4;
  return {
    id: overrides.id || 'fab_default',
    name: overrides.name || 'REG SOLID COTTON 60"',
    code: overrides.code || 'FAB-1024-60',
    type: overrides.type || 'Woven Cotton',
    widthCm,
    effectiveWidthCm: Number(overrides.effectiveWidthCm) || Math.max(10, widthCm - selvedgeLossCm),
    selvedgeLossCm,
    thicknessMm: Number(overrides.thicknessMm) || 0.35,
    grainDirection: overrides.grainDirection || 'lengthwise', // lengthwise | crosswise | bias
    napDirection: overrides.napDirection || 'none', // none | one-way | two-way
    fabricMode: overrides.fabricMode || 'two-way', // one-way | two-way | stripe | plaid
    stripeRepeatCm: Number(overrides.stripeRepeatCm) || 0,
    plaidRepeatCm: Number(overrides.plaidRepeatCm) || 0,
    inventoryMeters: Number(overrides.inventoryMeters) || 500,
    pricePerMeter: Number(overrides.pricePerMeter) || 0
  };
}

export function createDefaultMarkerProject(overrides = {}) {
  const now = new Date().toISOString();
  const sizes = overrides.sizes || DEFAULT_SIZES.slice();
  const defaultRatios = overrides.sizeRatios || {
    XXS: 1,
    XS: 1,
    S: 1,
    M: 1,
    L: 1,
    XL: 1,
    XXL: 1
  };
  return {
    schemaVersion: 'marker-studio-3000-v1',
    id: overrides.id || `mk_${Date.now().toString(36)}`,
    name: overrides.name || 'AGUSCAD Marker Project',
    orderCode: overrides.orderCode || 'PO-2026-001',
    unit: overrides.unit || 'in', // mm | cm | in
    gapCm: Number(overrides.gapCm ?? 0.3),
    markerLengthCm: Number(overrides.markerLengthCm ?? 0), // 0 = auto
    autoLength: overrides.autoLength !== false,
    allowCrossGrain: Boolean(overrides.allowCrossGrain),
    snapCm: Number(overrides.snapCm ?? 0.5),
    sizes,
    sizeRatios: defaultRatios,
    fabric: createDefaultFabric(overrides.fabric || {}),
    patterns: Array.isArray(overrides.patterns) ? overrides.patterns : [],
    placements: Array.isArray(overrides.placements) ? overrides.placements : [],
    bundles: Array.isArray(overrides.bundles) ? overrides.bundles : [],
    nestingHistory: Array.isArray(overrides.nestingHistory) ? overrides.nestingHistory : [],
    reports: Array.isArray(overrides.reports) ? overrides.reports : [],
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now
  };
}

export function getAllowedAnglesForPiece(piece, fabric, allowCrossGrain = false) {
  const mode = fabric?.fabricMode || 'two-way';
  const nap = fabric?.napDirection || 'none';
  if (nap === 'one-way' || mode === 'one-way') {
    return [0];
  }
  if (piece?.grainLocked !== false && !allowCrossGrain) {
    return [0, 180];
  }
  if (mode === 'stripe' || mode === 'plaid') {
    return [0, 180];
  }
  return [0, 90, 180, 270];
}

export function calculatePieceRequirements(project) {
  const sizes = project?.sizes || DEFAULT_SIZES;
  const ratios = project?.sizeRatios || {};
  const patterns = project?.patterns || [];
  const rows = [];
  const byPattern = {};
  const bySize = {};
  let totalRequired = 0;

  for (const sz of sizes) {
    const qty = Math.max(0, Math.round(Number(ratios[sz]) || 0));
    bySize[sz] = 0;
    for (const pat of patterns) {
      const mult = Math.max(1, Math.round(Number(pat.qtyPerGarment) || 1));
      const pairMult = pat.pair ? 2 : 1;
      const count = qty * mult * pairMult;
      if (!byPattern[pat.id]) byPattern[pat.id] = { patternId: pat.id, name: pat.name, total: 0, bySize: {} };
      byPattern[pat.id].bySize[sz] = count;
      byPattern[pat.id].total += count;
      bySize[sz] += count;
      totalRequired += count;
      if (count > 0) {
        rows.push({ patternId: pat.id, name: pat.name, category: pat.category, size: sz, count, pair: Boolean(pat.pair) });
      }
    }
  }

  const totalGarments = sizes.reduce((sum, sz) => sum + Math.max(0, Math.round(Number(ratios[sz]) || 0)), 0);
  return { rows, byPattern, bySize, totalRequired, totalGarments };
}

export function expandPlacementsFromRequirements(project, existing = []) {
  const req = calculatePieceRequirements(project);
  const byKey = new Map();
  for (const pl of existing || []) {
    const key = `${pl.patternId}::${pl.size}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(pl);
  }
  const sizes = project.sizes || DEFAULT_SIZES;
  const out = [];
  let seq = 1;
  for (const r of req.rows) {
    const key = `${r.patternId}::${r.size}`;
    const pool = byKey.get(key) || [];
    const sIdx = sizes.indexOf(r.size);
    for (let i = 0; i < r.count; i++) {
      const reused = pool[i];
      if (reused) {
        out.push({
          ...reused,
          bundleNo: reused.bundleNo || Math.max(1, sIdx + 1)
        });
      } else {
        const isPairSecond = r.pair && (i % 2 === 1);
        out.push({
          id: `pl_${r.patternId}_${r.size}_${i + 1}`,
          patternId: r.patternId,
          size: r.size,
          copyIndex: i + 1,
          bundleNo: Math.max(1, sIdx + 1),
          side: r.pair ? (isPairSecond ? 'R' : 'L') : '',
          x: 0,
          y: 0,
          rot: 0,
          mirrorX: isPairSecond,
          mirrorY: false,
          locked: false,
          hidden: false,
          placed: false,
          seq: seq++
        });
      }
    }
  }
  return out;
}

// ---------- Undo/Redo History ----------

export function createHistoryStack(maxSize = 40) {
  return { undo: [], redo: [], maxSize };
}

export function pushHistory(stack, snapshot) {
  const cloned = JSON.parse(JSON.stringify(snapshot));
  stack.undo.push(cloned);
  if (stack.undo.length > (stack.maxSize || 40)) stack.undo.shift();
  stack.redo = [];
  return stack;
}

export function undoHistory(stack, current) {
  if (!stack.undo.length) return null;
  stack.redo.push(JSON.parse(JSON.stringify(current)));
  return stack.undo.pop();
}

export function redoHistory(stack, current) {
  if (!stack.redo.length) return null;
  stack.undo.push(JSON.parse(JSON.stringify(current)));
  return stack.redo.pop();
}

// ---------- Snapping & Violation Detection ----------

export function snapValue(val, step) {
  const s = Number(step) || 0;
  if (s <= 0) return roundNum(val, 2);
  return roundNum(Math.round(val / s) * s, 2);
}

export function snapPlacement(target, allGeoms, fabric, opts = {}) {
  const step = Number(opts.snapCm) || 0;
  const threshold = Number(opts.thresholdCm ?? 1.2);
  let x = Math.max(0, target.x);
  let y = Math.max(0, target.y);

  if (step > 0) {
    x = snapValue(x, step);
    y = snapValue(y, step);
  }

  const effW = Number(fabric?.effectiveWidthCm || fabric?.widthCm || 150);
  if (Math.abs(y) <= threshold) y = 0;
  if (Math.abs(x) <= threshold) x = 0;
  if (target.h && Math.abs(y + target.h - effW) <= threshold) y = Math.max(0, effW - target.h);

  for (const g of allGeoms || []) {
    if (g.id === target.id) continue;
    if (Math.abs(x - g.bounds.maxX) <= threshold) x = g.bounds.maxX + (opts.gapCm || 0);
    if (Math.abs(y - g.bounds.maxY) <= threshold) y = g.bounds.maxY + (opts.gapCm || 0);
    if (Math.abs(y - g.bounds.minY) <= threshold) y = g.bounds.minY;
    if (Math.abs(x - g.bounds.minX) <= threshold) x = g.bounds.minX;
  }
  return { x: roundNum(x, 2), y: roundNum(y, 2) };
}

export function detectPlacementViolations(project, placements, markerLengthCm = 0) {
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const effW = Number(project.fabric?.effectiveWidthCm || project.fabric?.widthCm || 150);
  const gapCm = Math.max(0, Number(project.gapCm) || 0);
  const allowCrossGrain = Boolean(project.allowCrossGrain);

  const visiblePlaced = [];
  const boundaryIssues = [];
  const grainIssues = [];
  const overlapPairs = [];

  for (const pl of placements || []) {
    if (!pl.placed || pl.hidden) continue;
    const pat = patternMap.get(pl.patternId);
    if (!pat) continue;
    const geom = getOrientedGeometry(pat, pl);
    visiblePlaced.push({ pl, pat, geom });

    const b = geom.bounds;
    const outTop = b.minY < -0.05;
    const outBottom = b.maxY > effW + 0.05;
    const outLeft = b.minX < -0.05;
    const outRight = markerLengthCm > 0 && b.maxX > markerLengthCm + 0.05;
    if (outTop || outBottom || outLeft || outRight) {
      boundaryIssues.push({
        placementId: pl.id,
        name: pat.name,
        size: pl.size,
        reason: outBottom
          ? 'Exceeds effective fabric width'
          : outRight
            ? 'Exceeds manual marker length'
            : 'Negative marker coordinate'
      });
    }

    const allowed = getAllowedAnglesForPiece(pat, project.fabric, allowCrossGrain);
    const normRot = ((Math.round(Number(pl.rot) || 0) % 360) + 360) % 360;
    if (!allowed.includes(normRot)) {
      grainIssues.push({
        placementId: pl.id,
        name: pat.name,
        size: pl.size,
        rot: normRot,
        allowed
      });
    }
  }

  for (let i = 0; i < visiblePlaced.length; i++) {
    const a = visiblePlaced[i];
    for (let j = i + 1; j < visiblePlaced.length; j++) {
      const b = visiblePlaced[j];
      if (polygonsOverlap(a.geom.poly, b.geom.poly, gapCm, a.geom.bounds, b.geom.bounds)) {
        overlapPairs.push({
          aId: a.pl.id,
          bId: b.pl.id,
          aName: a.pat.name,
          bName: b.pat.name
        });
      }
    }
  }

  const violatedIds = new Set();
  for (const x of boundaryIssues) violatedIds.add(x.placementId);
  for (const x of grainIssues) violatedIds.add(x.placementId);
  for (const p of overlapPairs) {
    violatedIds.add(p.aId);
    violatedIds.add(p.bId);
  }

  return {
    valid: overlapPairs.length === 0 && boundaryIssues.length === 0 && grainIssues.length === 0,
    overlapPairs,
    boundaryIssues,
    grainIssues,
    violatedIds: Array.from(violatedIds),
    geometries: visiblePlaced
  };
}

// ---------- Genuine Automatic Nesting Engine ----------

function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function tryPlaceSingle(piece, placement, placedGeoms, effW, maxLen, gapCm, angles, stepCm) {
  const bestCache = new Map();
  let best = null;

  for (const rot of angles) {
    const cacheKey = `${rot}_${placement.mirrorX ? 1 : 0}_${placement.mirrorY ? 1 : 0}`;
    let oriented = bestCache.get(cacheKey);
    if (!oriented) {
      oriented = orientPolygon(piece.poly, rot, placement.mirrorX, placement.mirrorY);
      bestCache.set(cacheKey, oriented);
    }
    const ob = polygonBounds(oriented);
    if (ob.h > effW + 1e-4) continue;

    // Candidate X and Y anchors derived from origin + existing placed piece edges
    const xs = new Set([0]);
    const ys = new Set([0]);
    for (const g of placedGeoms) {
      xs.add(roundNum(g.bounds.maxX + gapCm, 2));
      xs.add(roundNum(g.bounds.minX, 2));
      ys.add(roundNum(g.bounds.maxY + gapCm, 2));
      ys.add(roundNum(g.bounds.minY, 2));
    }
    // Add compact horizontal sweep steps for tight gaps
    const maxPlacedX = placedGeoms.reduce((m, g) => Math.max(m, g.bounds.maxX), 0);
    const fineStep = Math.max(2, stepCm);
    for (let x = 0; x <= Math.min(maxPlacedX + fineStep, maxLen); x += fineStep) {
      xs.add(roundNum(x, 2));
    }
    const sortedX = Array.from(xs).filter(x => x >= 0 && x + ob.w <= maxLen + 1e-4).sort((a, b) => a - b);
    const sortedY = Array.from(ys).filter(y => y >= 0 && y + ob.h <= effW + 1e-4).sort((a, b) => a - b);

    // Search bottom-left with minimal right edge extension
    for (const cx of sortedX) {
      if (best && cx + ob.w > best.rightEdge + 0.05) break;
      for (const cy of sortedY) {
        const candPoly = oriented.map(p => ({ x: p.x + cx, y: p.y + cy }));
        const candBounds = { minX: cx, minY: cy, maxX: cx + ob.w, maxY: cy + ob.h, w: ob.w, h: ob.h };
        let collides = false;
        for (let k = 0; k < placedGeoms.length; k++) {
          const other = placedGeoms[k];
          if (polygonsOverlap(candPoly, other.poly, gapCm, candBounds, other.bounds)) {
            collides = true;
            break;
          }
        }
        if (!collides) {
          const rightEdge = cx + ob.w;
          const score = rightEdge * 10000 + cx * 25 + cy * 1.0;
          if (!best || score < best.score) {
            best = { x: cx, y: cy, rot, rightEdge, score, poly: candPoly, bounds: candBounds };
          }
          break; // First collision-free Y for this X is lowest Y
        }
      }
    }
  }

  return best;
}

export function compactPlacements(project, placements, opts = {}) {
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const effW = Number(project.fabric?.effectiveWidthCm || project.fabric?.widthCm || 150);
  const gapCm = Math.max(0, Number(project.gapCm) || 0);
  const next = placements.map(p => ({ ...p }));
  const geoms = new Map();

  for (const pl of next) {
    if (!pl.placed || pl.hidden) continue;
    const pat = patternMap.get(pl.patternId);
    if (!pat) continue;
    geoms.set(pl.id, getOrientedGeometry(pat, pl));
  }

  const order = next
    .filter(p => p.placed && !p.hidden && !p.locked && geoms.has(p.id))
    .sort((a, b) => geoms.get(a.id).bounds.minX - geoms.get(b.id).bounds.minX);

  const steps = opts.steps || [2.0, 0.5, 0.2];
  for (const pl of order) {
    const pat = patternMap.get(pl.patternId);
    const others = [];
    for (const [id, g] of geoms.entries()) {
      if (id !== pl.id) others.push(g);
    }
    const testPos = (tx, ty) => {
      if (tx < 0 || ty < 0) return false;
      const g = getOrientedGeometry(pat, { ...pl, x: tx, y: ty });
      if (g.bounds.maxY > effW + 1e-4) return false;
      for (const o of others) {
        if (polygonsOverlap(g.poly, o.poly, gapCm, g.bounds, o.bounds)) return false;
      }
      return g;
    };

    for (const st of steps) {
      // Slide left
      while (pl.x - st >= -1e-4) {
        const nx = Math.max(0, roundNum(pl.x - st, 2));
        const ok = testPos(nx, pl.y);
        if (ok) { pl.x = nx; geoms.set(pl.id, ok); } else break;
      }
      // Slide up/top edge (y -> 0)
      while (pl.y - st >= -1e-4) {
        const ny = Math.max(0, roundNum(pl.y - st, 2));
        const ok = testPos(pl.x, ny);
        if (ok) { pl.y = ny; geoms.set(pl.id, ok); } else break;
      }
    }
  }
  return next;
}

export function runAutoNesting(project, opts = {}) {
  const started = Date.now();
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const effW = Math.max(5, Number(project.fabric?.effectiveWidthCm || project.fabric?.widthCm || 150));
  const gapCm = Math.max(0, Number(project.gapCm) || 0);
  const allowCrossGrain = Boolean(opts.allowCrossGrain ?? project.allowCrossGrain);
  const manualMaxLen = !project.autoLength && Number(project.markerLengthCm) > 0
    ? Number(project.markerLengthCm)
    : Math.max(4000, effW * 30);
  const runs = Math.max(1, Math.min(8, Math.round(Number(opts.runs) || 4)));
  const stepCm = Math.max(2, Number(opts.stepCm) || (effW > 120 ? 5 : 3));

  const basePlacements = (opts.placements || project.placements || []).map(p => ({ ...p }));
  const lockedItems = basePlacements.filter(p => p.locked && p.placed && !p.hidden);
  const freeItems = basePlacements.filter(p => !p.locked && !p.hidden && patternMap.has(p.patternId));

  const strategies = ['area-desc', 'height-desc', 'perimeter-desc', 'width-desc'];
  let bestResult = null;
  const runsSummary = [];

  for (let r = 0; r < runs; r++) {
    const strat = r < strategies.length ? strategies[r] : `shuffle-${r}`;
    const rand = seededRandom(101 + r * 7919);

    const ordered = freeItems.slice().sort((a, b) => {
      const pa = patternMap.get(a.patternId);
      const pb = patternMap.get(b.patternId);
      if (strat === 'area-desc') return (pb.areaCm2 || 0) - (pa.areaCm2 || 0);
      if (strat === 'height-desc') return (pb.h || 0) - (pa.h || 0);
      if (strat === 'width-desc') return (pb.w || 0) - (pa.w || 0);
      if (strat === 'perimeter-desc') return polygonPerimeter(pb.poly) - polygonPerimeter(pa.poly);
      return ((pb.areaCm2 || 0) * (0.7 + rand() * 0.6)) - ((pa.areaCm2 || 0) * (0.7 + rand() * 0.6));
    });

    const placedList = lockedItems.map(p => ({ ...p }));
    const placedGeoms = lockedItems
      .map(p => {
        const pat = patternMap.get(p.patternId);
        return pat ? { id: p.id, ...getOrientedGeometry(pat, p) } : null;
      })
      .filter(Boolean);
    const unplaced = [];

    for (const item of ordered) {
      const pat = patternMap.get(item.patternId);
      const angles = getAllowedAnglesForPiece(pat, project.fabric, allowCrossGrain);
      const hit = tryPlaceSingle(pat, item, placedGeoms, effW, manualMaxLen, gapCm, angles, stepCm);
      if (hit) {
        const nextItem = {
          ...item,
          x: roundNum(hit.x, 2),
          y: roundNum(hit.y, 2),
          rot: hit.rot,
          placed: true
        };
        placedList.push(nextItem);
        placedGeoms.push({ id: item.id, poly: hit.poly, bounds: hit.bounds });
      } else {
        unplaced.push({
          ...item,
          placed: false,
          reason: Math.min(pat.w, pat.h) > effW
            ? 'Piece exceeds effective fabric width'
            : 'No collision-free position found within marker length'
        });
      }
    }

    const combined = [...placedList, ...unplaced.map(({ reason: _r, ...p }) => p)];
    const compacted = opts.compact === false ? combined : compactPlacements(project, combined, { steps: [2, 0.5] });

    const maxLen = compacted.reduce((m, pl) => {
      if (!pl.placed || pl.hidden) return m;
      const pat = patternMap.get(pl.patternId);
      if (!pat) return m;
      return Math.max(m, getOrientedGeometry(pat, pl).bounds.maxX);
    }, 0);

    const effectiveLength = !project.autoLength && Number(project.markerLengthCm) > 0
      ? Number(project.markerLengthCm)
      : Math.max(0, maxLen);

    const analytics = analyzeMarkerEfficiency(project, compacted, effectiveLength);
    const summary = {
      run: r + 1,
      strategy: strat,
      placedCount: analytics.placedPieces,
      unplacedCount: unplaced.length,
      markerLengthCm: roundNum(effectiveLength, 2),
      efficiencyPct: analytics.efficiencyPct
    };
    runsSummary.push(summary);

    const rankBetter = !bestResult ||
      placedList.length > bestResult.placedCount ||
      (placedList.length === bestResult.placedCount && effectiveLength < bestResult.markerLengthCm - 0.05) ||
      (placedList.length === bestResult.placedCount && Math.abs(effectiveLength - bestResult.markerLengthCm) <= 0.05 && analytics.efficiencyPct > bestResult.efficiencyPct);

    if (rankBetter) {
      bestResult = {
        strategy: strat,
        placements: compacted,
        placedCount: placedList.length,
        unplaced: unplaced.map(u => ({ id: u.id, patternId: u.patternId, size: u.size, name: patternMap.get(u.patternId)?.name || '', reason: u.reason })),
        markerLengthCm: roundNum(effectiveLength, 2),
        efficiencyPct: analytics.efficiencyPct,
        usedAreaCm2: analytics.usedAreaCm2,
        unusedAreaCm2: analytics.unusedAreaCm2
      };
    }

    if (typeof opts.onProgress === 'function') {
      opts.onProgress({ run: r + 1, totalRuns: runs, strategy: strat, bestEfficiency: bestResult.efficiencyPct, bestLengthCm: bestResult.markerLengthCm });
    }
  }

  const violations = detectPlacementViolations(project, bestResult.placements, project.autoLength ? 0 : project.markerLengthCm);

  return {
    ...bestResult,
    collisions: violations.overlapPairs,
    violations,
    runsSummary,
    elapsedMs: Date.now() - started
  };
}

// ---------- Efficiency Analyzer ----------

export function analyzeMarkerEfficiency(project, placements, explicitLengthCm = 0) {
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const effW = Math.max(1, Number(project.fabric?.effectiveWidthCm || project.fabric?.widthCm || 150));
  const fullW = Math.max(effW, Number(project.fabric?.widthCm || effW));
  const list = placements || project.placements || [];

  let totalPieces = 0;
  let placedPieces = 0;
  let totalPatternAreaCm2 = 0;
  let usedAreaCm2 = 0;
  let maxRightCm = 0;
  const bySize = {};

  for (const pl of list) {
    if (pl.hidden) continue;
    const pat = patternMap.get(pl.patternId);
    if (!pat) continue;
    const area = Number(pat.areaCm2) || polygonArea(pat.poly || []);
    totalPieces++;
    totalPatternAreaCm2 += area;

    if (!bySize[pl.size]) bySize[pl.size] = { size: pl.size, total: 0, placed: 0, areaCm2: 0 };
    bySize[pl.size].total++;

    if (pl.placed) {
      placedPieces++;
      usedAreaCm2 += area;
      bySize[pl.size].placed++;
      bySize[pl.size].areaCm2 += area;
      const g = getOrientedGeometry(pat, pl);
      if (g.bounds.maxX > maxRightCm) maxRightCm = g.bounds.maxX;
    }
  }

  const markerLengthCm = explicitLengthCm > 0 ? explicitLengthCm : maxRightCm;
  const markerAreaCm2 = effW * markerLengthCm;
  const efficiencyPct = markerAreaCm2 > 0 ? roundNum(Math.min(100, (usedAreaCm2 / markerAreaCm2) * 100), 2) : 0;
  const wastePct = markerAreaCm2 > 0 ? roundNum(Math.max(0, 100 - efficiencyPct), 2) : 0;
  const unusedAreaCm2 = Math.max(0, markerAreaCm2 - usedAreaCm2);

  const totalGarments = (project.sizes || DEFAULT_SIZES).reduce(
    (s, sz) => s + Math.max(0, Math.round(Number(project.sizeRatios?.[sz]) || 0)),
    0
  );
  const avgConsumptionPerGarmentCm = totalGarments > 0 ? roundNum(markerLengthCm / totalGarments, 2) : 0;
  const fabricPricePerM = Number(project.fabric?.pricePerMeter) || 0;
  const estimatedCost = fabricPricePerM > 0 ? roundNum((markerLengthCm / 100) * fabricPricePerM, 2) : 0;

  const consumptionBySize = Object.values(bySize).map(row => ({
    ...row,
    areaCm2: roundNum(row.areaCm2, 1),
    sharePct: usedAreaCm2 > 0 ? roundNum((row.areaCm2 / usedAreaCm2) * 100, 1) : 0,
    estLengthCm: usedAreaCm2 > 0 ? roundNum((row.areaCm2 / usedAreaCm2) * markerLengthCm, 2) : 0
  }));

  return {
    totalPieces,
    placedPieces,
    unplacedPieces: Math.max(0, totalPieces - placedPieces),
    totalGarments,
    fabricWidthCm: roundNum(fullW, 2),
    effectiveWidthCm: roundNum(effW, 2),
    markerLengthCm: roundNum(markerLengthCm, 2),
    markerLengthM: roundNum(markerLengthCm / 100, 3),
    markerAreaCm2: roundNum(markerAreaCm2, 1),
    totalPatternAreaCm2: roundNum(totalPatternAreaCm2, 1),
    usedAreaCm2: roundNum(usedAreaCm2, 1),
    unusedAreaCm2: roundNum(unusedAreaCm2, 1),
    efficiencyPct,
    wastePct,
    avgConsumptionPerGarmentCm,
    avgConsumptionYieldText: formatYardsAndInches(avgConsumptionPerGarmentCm),
    markerLengthYieldText: formatYardsAndInches(markerLengthCm),
    estimatedCost,
    consumptionBySize
  };
}

// ---------- Bundle Management ----------

export function generateBundles(project, placements) {
  const req = calculatePieceRequirements(project);
  const sizes = project.sizes || DEFAULT_SIZES;
  const list = placements || project.placements || [];
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));

  const bundles = [];
  let seq = 1;
  const seenKeys = new Map();
  const duplicates = [];

  for (const pl of list) {
    const key = `${pl.patternId}::${pl.size}::${pl.copyIndex || 1}::${pl.side || ''}`;
    if (seenKeys.has(key)) {
      duplicates.push({ id: pl.id, patternId: pl.patternId, size: pl.size, name: patternMap.get(pl.patternId)?.name || '' });
    } else {
      seenKeys.set(key, pl.id);
    }
  }

  for (const sz of sizes) {
    const ratioQty = Math.max(0, Math.round(Number(project.sizeRatios?.[sz]) || 0));
    const sizePlacements = list.filter(p => p.size === sz && !p.hidden);
    if (ratioQty === 0 && sizePlacements.length === 0) continue;

    const expectedCount = req.bySize[sz] || 0;
    const placedCount = sizePlacements.filter(p => p.placed).length;
    const missingPieces = [];
    for (const pat of project.patterns || []) {
      const exp = req.byPattern[pat.id]?.bySize?.[sz] || 0;
      const got = sizePlacements.filter(p => p.patternId === pat.id && p.placed).length;
      if (got < exp) {
        missingPieces.push({ patternId: pat.id, name: pat.name, expected: exp, placed: got, missing: exp - got });
      }
    }

    bundles.push({
      bundleNo: seq,
      code: `${project.orderCode || 'PO'}-B${String(seq).padStart(2, '0')}-${sz}`,
      size: sz,
      orderQty: ratioQty,
      expectedPieces: expectedCount,
      actualPieces: sizePlacements.length,
      placedPieces: placedCount,
      status: expectedCount === 0
        ? 'empty'
        : placedCount === expectedCount
          ? 'complete'
          : placedCount > 0
            ? 'partial'
            : 'pending',
      missingPieces,
      sequence: seq
    });
    seq++;
  }

  const placedBundles = bundles.filter(b => b.status === 'complete').length;
  return {
    totalBundles: bundles.length,
    placedBundles,
    bundles,
    duplicates,
    hasMissing: bundles.some(b => b.missingPieces.length > 0),
    hasDuplicates: duplicates.length > 0
  };
}

// ---------- Cutting Preparation Validation ----------

export function validateCuttingPrep(project, placements, markerLengthCm = 0) {
  const viol = detectPlacementViolations(project, placements, project.autoLength ? 0 : markerLengthCm);
  const bundles = generateBundles(project, placements);
  const analytics = analyzeMarkerEfficiency(project, placements, markerLengthCm);

  const checks = [
    {
      id: 'boundary',
      label: 'Marker Boundary Check',
      ok: viol.boundaryIssues.length === 0,
      count: viol.boundaryIssues.length,
      detail: viol.boundaryIssues.length
        ? `${viol.boundaryIssues.length} piece(s) outside effective fabric width or length.`
        : 'All placed pieces fit inside effective marker boundaries.'
    },
    {
      id: 'overlap',
      label: 'Polygon Overlap & Clearance',
      ok: viol.overlapPairs.length === 0,
      count: viol.overlapPairs.length,
      detail: viol.overlapPairs.length
        ? `${viol.overlapPairs.length} colliding or under-spaced pair(s) (min gap ${project.gapCm} cm).`
        : `Zero overlaps; minimum ${project.gapCm} cm cutting clearance maintained.`
    },
    {
      id: 'grainline',
      label: 'Grainline & Nap Alignment',
      ok: viol.grainIssues.length === 0,
      count: viol.grainIssues.length,
      detail: viol.grainIssues.length
        ? `${viol.grainIssues.length} piece(s) violate fabric direction/grainline rules.`
        : `All pieces comply with ${project.fabric?.fabricMode || 'two-way'} grainline rules.`
    },
    {
      id: 'notch',
      label: 'Notch Verification',
      ok: (project.patterns || []).every(p => Array.isArray(p.notches)),
      count: (project.patterns || []).reduce((s, p) => s + (p.notches?.length || 0), 0),
      detail: `${(project.patterns || []).reduce((s, p) => s + (p.notches?.length || 0), 0)} notch marker(s) preserved on pattern contours.`
    },
    {
      id: 'completeness',
      label: 'Piece & Bundle Completeness',
      ok: analytics.unplacedPieces === 0 && !bundles.hasDuplicates,
      count: analytics.unplacedPieces + bundles.duplicates.length,
      detail: analytics.unplacedPieces > 0
        ? `${analytics.unplacedPieces} piece(s) remain unplaced.`
        : bundles.hasDuplicates
          ? `${bundles.duplicates.length} duplicate bundle entry(s) detected.`
          : `All ${analytics.totalPieces} required piece(s) across ${bundles.totalBundles} bundle(s) accounted for.`
    },
    {
      id: 'export_ready',
      label: 'Export Integrity',
      ok: (project.patterns || []).length > 0 && analytics.placedPieces > 0,
      count: analytics.placedPieces,
      detail: analytics.placedPieces > 0
        ? 'Geometry ready for DXF, SVG, PDF, CSV, and XLSX export adapters.'
        : 'Add and place at least one pattern piece before exporting.'
    }
  ];

  return {
    ready: checks.every(c => c.ok),
    checks,
    violations: viol,
    bundles,
    analytics
  };
}

// ---------- Export Adapters ----------

function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function csvSafeCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportMarkerDXF(project, placements, markerLengthCm = 0) {
  const analytics = analyzeMarkerEfficiency(project, placements, markerLengthCm);
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const effW = analytics.effectiveWidthCm;
  const len = Math.max(10, analytics.markerLengthCm);
  const scale = project.unit === 'mm' ? 10 : project.unit === 'in' ? 1 / 2.54 : 1;
  const fx = v => (v * scale).toFixed(4);

  const out = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1015',
    '9', '$INSUNITS', '70', project.unit === 'mm' ? '4' : project.unit === 'in' ? '1' : '5',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES'
  ];

  const pushPoly = (pts, layer, closed = true) => {
    out.push('0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', closed ? '1' : '0');
    for (const p of pts) out.push('10', fx(p.x), '20', fx(p.y));
  };
  const pushLine = (a, b, layer) => {
    out.push('0', 'LINE', '8', layer, '10', fx(a.x), '20', fx(a.y), '30', '0', '11', fx(b.x), '21', fx(b.y), '31', '0');
  };
  const pushText = (pt, text, layer, h = 2.0) => {
    out.push('0', 'TEXT', '8', layer, '10', fx(pt.x), '20', fx(pt.y), '30', '0', '40', fx(h), '1', String(text).replace(/[\r\n]+/g, ' '));
  };

  pushPoly([{ x: 0, y: 0 }, { x: len, y: 0 }, { x: len, y: effW }, { x: 0, y: effW }], 'MARKER_BORDER', true);

  for (const pl of placements || []) {
    if (!pl.placed || pl.hidden) continue;
    const pat = patternMap.get(pl.patternId);
    if (!pat) continue;
    const g = getOrientedGeometry(pat, pl);
    pushPoly(g.poly, 'CUT', true);
    if (g.grain) pushLine(g.grain.a, g.grain.b, 'GRAIN');
    for (const n of g.notches) pushLine(n.a, n.b, 'NOTCH');
    const c = polygonCentroid(g.poly);
    pushText(c, `${pat.name} [${pl.size}]${pl.side ? ' ' + pl.side : ''}`, 'TEXT', 1.6);
  }

  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

export function exportMarkerSVG(project, placements, markerLengthCm = 0, opts = {}) {
  const analytics = analyzeMarkerEfficiency(project, placements, markerLengthCm);
  const viol = detectPlacementViolations(project, placements, project.autoLength ? 0 : markerLengthCm);
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const violatedSet = new Set(viol.violatedIds);

  const effW = analytics.effectiveWidthCm;
  const drawLen = Math.max(effW * 1.4, analytics.markerLengthCm + 25);
  const showRulers = opts.showRulers !== false;
  const showGrid = opts.showGrid !== false;
  const unit = project.unit || 'in';
  const rulerPad = showRulers ? 10 : 3;
  const viewW = drawLen + rulerPad * 2;
  const viewH = effW + rulerPad * 2;
  const sizes = project.sizes || DEFAULT_SIZES;

  const hatchDefs = sizes.map((sz, idx) => {
    const col = getSizeColor(sz, idx);
    const id = `hatch_${sz.replace(/[^a-zA-Z0-9]/g, '_')}`;
    return `<pattern id="${id}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(${idx % 2 === 0 ? 45 : -45})">` +
      `<line x1="0" y1="0" x2="0" y2="3.2" stroke="${col}" stroke-width="0.65" stroke-opacity="0.72"/></pattern>`;
  }).join('');

  let gridSvg = '';
  if (showGrid) {
    const stepCm = unit === 'in' ? 12.7 : 10;
    const lines = [];
    for (let x = 0; x <= drawLen; x += stepCm) {
      lines.push(`<line x1="${x.toFixed(2)}" y1="0" x2="${x.toFixed(2)}" y2="${effW.toFixed(2)}" stroke="#e2e8f0" stroke-width="0.25"/>`);
    }
    for (let y = 0; y <= effW; y += stepCm) {
      lines.push(`<line x1="0" y1="${y.toFixed(2)}" x2="${drawLen.toFixed(2)}" y2="${y.toFixed(2)}" stroke="#e2e8f0" stroke-width="0.25"/>`);
    }
    gridSvg = `<g pointer-events="none">${lines.join('')}</g>`;
  }

  let rulerSvg = '';
  if (showRulers) {
    const majorCm = unit === 'in' ? 25.4 : 20;
    const ticks = [];
    for (let x = 0; x <= drawLen; x += majorCm) {
      const lbl = unit === 'in' ? `${Math.round(fromCm(x, 'in'))}"` : unit === 'mm' ? `${Math.round(fromCm(x, 'mm'))}` : `${Math.round(x)}`;
      ticks.push(`<line x1="${x.toFixed(1)}" y1="-2.2" x2="${x.toFixed(1)}" y2="0" stroke="#475569" stroke-width="0.35"/>`);
      ticks.push(`<text x="${x.toFixed(1)}" y="-3.1" font-size="2.8" fill="#cbd5e1" text-anchor="middle" font-family="monospace">${escapeXml(lbl)}</text>`);
    }
    for (let y = 0; y <= effW; y += majorCm) {
      const lbl = unit === 'in' ? `${Math.round(fromCm(y, 'in'))}"` : unit === 'mm' ? `${Math.round(fromCm(y, 'mm'))}` : `${Math.round(y)}`;
      ticks.push(`<line x1="-2.2" y1="${y.toFixed(1)}" x2="0" y2="${y.toFixed(1)}" stroke="#475569" stroke-width="0.35"/>`);
      ticks.push(`<text x="-2.9" y="${(y + 0.9).toFixed(1)}" font-size="2.8" fill="#cbd5e1" text-anchor="end" font-family="monospace">${escapeXml(lbl)}</text>`);
    }
    rulerSvg = `<g pointer-events="none">${ticks.join('')}</g>`;
  }

  const pieceSvgs = [];
  for (const pl of placements || []) {
    if (!pl.placed || pl.hidden) continue;
    const pat = patternMap.get(pl.patternId);
    if (!pat) continue;
    const g = getOrientedGeometry(pat, pl);
    const ptsAttr = g.poly.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
    const sIdx = sizes.indexOf(pl.size);
    const strokeCol = violatedSet.has(pl.id) ? '#dc2626' : (opts.selectedIds?.includes(pl.id) ? '#0ea5e9' : getSizeColor(pl.size, sIdx));
    const hatchId = `hatch_${String(pl.size).replace(/[^a-zA-Z0-9]/g, '_')}`;
    const c = polygonCentroid(g.poly);
    const strokeW = opts.selectedIds?.includes(pl.id) ? 0.9 : (violatedSet.has(pl.id) ? 0.8 : 0.45);
    const notchesSvg = g.notches
      .map(n => `<line x1="${n.a.x.toFixed(2)}" y1="${n.a.y.toFixed(2)}" x2="${n.b.x.toFixed(2)}" y2="${n.b.y.toFixed(2)}" stroke="#0f172a" stroke-width="0.5"/>`)
      .join('');
    const grainSvg = `<line x1="${g.grain.a.x.toFixed(2)}" y1="${g.grain.a.y.toFixed(2)}" x2="${g.grain.b.x.toFixed(2)}" y2="${g.grain.b.y.toFixed(2)}" stroke="#0f172a" stroke-width="0.32" stroke-dasharray="1.5,1"/>`;
    const lockBadge = pl.locked
      ? `<circle cx="${(c.x).toFixed(2)}" cy="${(c.y - 3.2).toFixed(2)}" r="1.2" fill="#f59e0b"/>`
      : '';

    pieceSvgs.push(
      `<g data-ms-id="${escapeXml(pl.id)}" style="cursor:${pl.locked ? 'not-allowed' : 'grab'}">` +
      `<polygon points="${ptsAttr}" fill="#ffffff" fill-opacity="0.88" stroke="${strokeCol}" stroke-width="${strokeW}"/>` +
      `<polygon points="${ptsAttr}" fill="url(#${hatchId})" stroke="none" pointer-events="none"/>` +
      grainSvg + notchesSvg + lockBadge +
      `<text x="${c.x.toFixed(2)}" y="${(c.y + 0.8).toFixed(2)}" font-size="${Math.max(2.1, Math.min(3.8, Math.min(g.bounds.w, g.bounds.h) * 0.16)).toFixed(2)}" fill="#0f172a" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" pointer-events="none">${escapeXml(pat.name.slice(0, 14))} ${escapeXml(pl.size)}</text>` +
      `</g>`
    );
  }

  const endLineX = analytics.markerLengthCm;
  const endMarker = endLineX > 0
    ? `<g pointer-events="none"><line x1="${endLineX.toFixed(2)}" y1="0" x2="${endLineX.toFixed(2)}" y2="${effW.toFixed(2)}" stroke="#0f172a" stroke-width="0.6" stroke-dasharray="2.5,1.2"/>` +
      `<text x="${(endLineX + 1.5).toFixed(2)}" y="4.5" font-size="3.6" font-weight="700" fill="#0f172a" font-family="monospace">${escapeXml(formatLength(endLineX, unit))}</text></g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-rulerPad} ${-rulerPad} ${viewW.toFixed(2)} ${viewH.toFixed(2)}" width="100%" height="100%" preserveAspectRatio="xMinYMid meet">` +
    `<defs>${hatchDefs}</defs>` +
    `<rect x="${-rulerPad}" y="${-rulerPad}" width="${viewW.toFixed(2)}" height="${viewH.toFixed(2)}" fill="#4b5563"/>` +
    `<rect x="0" y="0" width="${drawLen.toFixed(2)}" height="${effW.toFixed(2)}" fill="#ffffff" stroke="#1e293b" stroke-width="0.6"/>` +
    gridSvg + rulerSvg + pieceSvgs.join('') + endMarker +
    `</svg>`;
}

function pdfEsc(s) {
  return String(s ?? '').replace(/[^\x20-\x7E]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function exportMarkerPDF(project, placements, analytics, bundles, validation) {
  const pageW = 842; // A4 landscape pt
  const pageH = 595;
  const margin = 36;
  const drawW = pageW - margin * 2;
  const drawH = 340;
  const effW = Math.max(1, analytics.effectiveWidthCm);
  const len = Math.max(effW * 1.1, analytics.markerLengthCm);
  const scale = Math.min(drawW / len, drawH / effW);
  const ox = margin;
  const oy = pageH - 125 - effW * scale;

  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  const cmds = [];
  // Title
  cmds.push('BT /F1 15 Tf 36 555 Td (' + pdfEsc('AGUSCAD MARKER STUDIO 3000 - LAYOUT REPORT') + ') Tj ET');
  cmds.push('BT /F1 9 Tf 36 540 Td (' + pdfEsc(`Project: ${project.name} | Order: ${project.orderCode} | Fabric: ${project.fabric?.name || ''} (${project.fabric?.code || ''})`) + ') Tj ET');
  cmds.push('BT /F1 9 Tf 36 526 Td (' + pdfEsc(`Width: ${formatLength(analytics.fabricWidthCm, project.unit)} | Effective: ${formatLength(analytics.effectiveWidthCm, project.unit)} | Length: ${formatLength(analytics.markerLengthCm, project.unit)} (${analytics.markerLengthYieldText}) | Efficiency: ${analytics.efficiencyPct}%`) + ') Tj ET');

  // Marker border
  cmds.push('0.15 0.2 0.25 RG 1.2 w');
  cmds.push(`${ox.toFixed(2)} ${oy.toFixed(2)} ${(len * scale).toFixed(2)} ${(effW * scale).toFixed(2)} re S`);

  // Polygons
  for (const pl of placements || []) {
    if (!pl.placed || pl.hidden) continue;
    const pat = patternMap.get(pl.patternId);
    if (!pat) continue;
    const g = getOrientedGeometry(pat, pl);
    if (!g.poly.length) continue;
    cmds.push('0.08 0.35 0.65 RG 0.92 0.96 1 rg 0.6 w');
    g.poly.forEach((pt, idx) => {
      const px = ox + pt.x * scale;
      const py = oy + (effW - pt.y) * scale;
      cmds.push(`${px.toFixed(2)} ${py.toFixed(2)} ${idx === 0 ? 'm' : 'l'}`);
    });
    cmds.push('h B');
  }

  // Summary block below layout
  let ty = Math.max(120, oy - 24);
  cmds.push('0 0 0 rg');
  const lines = [
    `Pieces: ${analytics.placedPieces}/${analytics.totalPieces} placed (${analytics.unplacedPieces} unplaced) | Bundles: ${bundles.placedBundles}/${bundles.totalBundles} complete | Garments: ${analytics.totalGarments}`,
    `Used Area: ${analytics.usedAreaCm2} cm2 | Unused Area: ${analytics.unusedAreaCm2} cm2 | Avg Consumption/Garment: ${analytics.avgConsumptionPerGarmentCm} cm (${analytics.avgConsumptionYieldText})`,
    `Cutting Readiness: ${validation.ready ? 'READY' : 'ACTION REQUIRED'}`
  ];
  for (const c of validation.checks) {
    lines.push(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.label}: ${c.detail}`);
  }
  for (const l of lines) {
    if (ty < 30) break;
    cmds.push(`BT /F1 8.5 Tf 36 ${ty.toFixed(1)} Td (${pdfEsc(l)}) Tj ET`);
    ty -= 13;
  }

  const stream = cmds.join('\n');
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n`,
    `4 0 obj << /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return pdf;
}

export function exportProductionCSV(project, placements, analytics, bundles) {
  const rows = [
    ['Section', 'Field', 'Value', 'Unit / Notes'],
    ['Project', 'Name', project.name, ''],
    ['Project', 'Order Code', project.orderCode, ''],
    ['Fabric', 'Name', project.fabric?.name, project.fabric?.code],
    ['Fabric', 'Width', analytics.fabricWidthCm, 'cm'],
    ['Fabric', 'Effective Width', analytics.effectiveWidthCm, 'cm'],
    ['Marker', 'Length', analytics.markerLengthCm, 'cm'],
    ['Marker', 'Efficiency', analytics.efficiencyPct, '%'],
    ['Marker', 'Waste', analytics.wastePct, '%'],
    ['Marker', 'Placed Pieces', analytics.placedPieces, `of ${analytics.totalPieces}`],
    ['Marker', 'Total Area', analytics.totalPatternAreaCm2, 'cm2'],
    ['Marker', 'Used Area', analytics.usedAreaCm2, 'cm2'],
    ['Marker', 'Unused Area', analytics.unusedAreaCm2, 'cm2'],
    ['Marker', 'Avg Consumption per Garment', analytics.avgConsumptionPerGarmentCm, 'cm'],
    [],
    ['Bundle No', 'Bundle Code', 'Size', 'Order Qty', 'Expected Pcs', 'Placed Pcs', 'Status']
  ];
  for (const b of bundles.bundles || []) {
    rows.push([b.bundleNo, b.code, b.size, b.orderQty, b.expectedPieces, b.placedPieces, b.status]);
  }
  rows.push([]);
  rows.push(['Piece', 'Size', 'Side', 'Bundle', 'X (cm)', 'Y (cm)', 'Rotation (deg)', 'Locked', 'Placed']);
  const patternMap = new Map((project.patterns || []).map(p => [p.id, p]));
  for (const pl of placements || []) {
    rows.push([
      patternMap.get(pl.patternId)?.name || pl.patternId,
      pl.size,
      pl.side || '',
      pl.bundleNo || '',
      pl.x,
      pl.y,
      pl.rot || 0,
      pl.locked ? 'YES' : 'NO',
      pl.placed ? 'YES' : 'NO'
    ]);
  }
  return rows.map(r => r.map(csvSafeCell).join(',')).join('\r\n');
}

// Pure-JS STORE ZIP builder for valid zero-dependency .xlsx workbooks
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function strBytes(s) {
  return new TextEncoder().encode(String(s));
}

function buildStoreZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;

  const u16 = v => [v & 0xff, (v >>> 8) & 0xff];
  const u32 = v => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

  for (const e of entries) {
    const nameB = strBytes(e.name);
    const dataB = e.bytes instanceof Uint8Array ? e.bytes : strBytes(e.data);
    const crc = crc32(dataB);

    const lfh = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      ...u16(20), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0),
      ...u32(crc), ...u32(dataB.length), ...u32(dataB.length),
      ...u16(nameB.length), ...u16(0)
    ]);
    chunks.push(lfh, nameB, dataB);

    const cdh = new Uint8Array([
      0x50, 0x4b, 0x01, 0x02,
      ...u16(20), ...u16(20), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0),
      ...u32(crc), ...u32(dataB.length), ...u32(dataB.length),
      ...u16(nameB.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0), ...u32(0),
      ...u32(offset)
    ]);
    central.push(cdh, nameB);
    offset += lfh.length + nameB.length + dataB.length;
  }

  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = new Uint8Array([
    0x50, 0x4b, 0x05, 0x06,
    ...u16(0), ...u16(0),
    ...u16(entries.length), ...u16(entries.length),
    ...u32(cdSize), ...u32(offset),
    ...u16(0)
  ]);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  for (const c of central) { out.set(c, pos); pos += c.length; }
  out.set(eocd, pos);
  return out;
}

function colRef(c) {
  let s = '';
  let n = c + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function sheetXml(rows) {
  const body = rows.map((row, rIdx) => {
    const cells = row.map((val, cIdx) => {
      const ref = `${colRef(cIdx)}${rIdx + 1}`;
      if (typeof val === 'number' && Number.isFinite(val)) {
        return `<c r="${ref}"><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(val ?? ''))}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

export function exportMaterialXLSX(project, placements, analytics, bundles) {
  const sheet1Rows = [
    ['AGUSCAD Marker Studio 3000 - Material Report'],
    ['Project', project.name],
    ['Order Code', project.orderCode],
    ['Fabric', project.fabric?.name || '', project.fabric?.code || ''],
    ['Fabric Type', project.fabric?.type || ''],
    ['Width (cm)', analytics.fabricWidthCm],
    ['Effective Width (cm)', analytics.effectiveWidthCm],
    ['Marker Length (cm)', analytics.markerLengthCm],
    ['Marker Length (m)', analytics.markerLengthM],
    ['Efficiency (%)', analytics.efficiencyPct],
    ['Waste (%)', analytics.wastePct],
    ['Used Area (cm2)', analytics.usedAreaCm2],
    ['Unused Area (cm2)', analytics.unusedAreaCm2],
    ['Total Pieces', analytics.totalPieces],
    ['Placed Pieces', analytics.placedPieces],
    ['Unplaced Pieces', analytics.unplacedPieces],
    ['Total Garments', analytics.totalGarments],
    ['Avg Consumption / Garment (cm)', analytics.avgConsumptionPerGarmentCm],
    ['Estimated Cost', analytics.estimatedCost]
  ];

  const sheet2Rows = [
    ['Bundle No', 'Bundle Code', 'Size', 'Order Qty', 'Expected Pieces', 'Placed Pieces', 'Status'],
    ...(bundles.bundles || []).map(b => [b.bundleNo, b.code, b.size, b.orderQty, b.expectedPieces, b.placedPieces, b.status])
  ];

  return buildStoreZip([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>'
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    },
    {
      name: 'xl/workbook.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' +
        '<sheet name="Material Summary" sheetId="1" r:id="rId1"/>' +
        '<sheet name="Bundles" sheetId="2" r:id="rId2"/>' +
        '</sheets></workbook>'
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
        '</Relationships>'
    },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml(sheet1Rows) },
    { name: 'xl/worksheets/sheet2.xml', data: sheetXml(sheet2Rows) }
  ]);
}

// ---------- Deterministic Marker Analyzer ----------

export function analyzeMarkerDeterministic(project, placements, analytics, bundles, validation) {
  const findings = [];
  const actions = [];

  findings.push(
    `Marker efficiency is ${analytics.efficiencyPct}% (${analytics.usedAreaCm2} cm² used / ${roundNum(analytics.markerAreaCm2, 1)} cm² marker area), waste ${analytics.wastePct}%.`
  );

  if (validation.violations.overlapPairs.length > 0) {
    findings.push(`Critical: ${validation.violations.overlapPairs.length} overlapping or under-spaced pair(s) detected.`);
    actions.push({ id: 'run_nest', label: 'Run Auto-Nest to resolve overlaps' });
  }
  if (validation.violations.boundaryIssues.length > 0) {
    findings.push(`Warning: ${validation.violations.boundaryIssues.length} piece(s) extend outside effective fabric width (${formatLength(analytics.effectiveWidthCm, project.unit)}) or length.`);
    actions.push({ id: 'run_nest', label: 'Re-nest inside effective fabric bounds' });
  }
  if (analytics.unplacedPieces > 0) {
    findings.push(`${analytics.unplacedPieces} piece(s) are unplaced and excluded from current efficiency.`);
    actions.push({ id: 'run_nest', label: 'Place remaining pieces via Auto-Nest' });
  }
  if (analytics.efficiencyPct > 0 && analytics.efficiencyPct < 75 && analytics.placedPieces > 1) {
    findings.push('Efficiency is below 75%. Compaction, extra nesting runs, or adjusting size ratios can reduce waste.');
    actions.push({ id: 'compact', label: 'Compact current marker layout' });
  }
  if (bundles.hasMissing) {
    findings.push('One or more size bundles are incomplete.');
  }
  if (project.fabric?.fabricMode === 'one-way' || project.fabric?.napDirection === 'one-way') {
    findings.push('One-way fabric lock is active: rotations are restricted to 0°.');
  }
  if (!findings.some(f => /Critical|Warning|unplaced|below 75/.test(f)) && analytics.placedPieces > 0) {
    findings.push('Layout passed all geometric, grainline, and clearance checks.');
  }

  return {
    summary: findings.join(' '),
    findings,
    actions,
    score: validation.ready ? Math.min(100, Math.round(analytics.efficiencyPct)) : Math.max(10, Math.round(analytics.efficiencyPct * 0.65))
  };
}
