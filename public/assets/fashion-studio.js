/* Fashion Studio Module — real client-side garment concept, sketch-to-line extraction,
 * selective colorway & fabric swap, seamless textile motif generator, virtual try-on
 * layer composer, and local collection gallery. Zero mocked AI outputs. */

const COLLECTION_KEY = 'estehtian:studio-collection:1';
const MAX_COLLECTION_ITEMS = 24;

export const STUDIO_CATEGORIES = [
  { id: 'dress', sil3d: 'dress', fab: 'linen', neck: 'v', sleeve: 'short', hem: 'midi', buttons: 5, darts: true },
  { id: 'shirt', sil3d: 'shirt', fab: 'cotton', neck: 'collar', sleeve: 'long', hem: 'hip', buttons: 7, darts: true },
  { id: 'blazer', sil3d: 'shirt', fab: 'denim', neck: 'lapel', sleeve: 'long', hem: 'hip', buttons: 2, darts: true },
  { id: 'tee', sil3d: 'tee', fab: 'cotton', neck: 'crew', sleeve: 'short', hem: 'hip', buttons: 0, darts: false },
  { id: 'jacket', sil3d: 'shirt', fab: 'denim', neck: 'stand', sleeve: 'long', hem: 'waist', buttons: 6, darts: false },
  { id: 'skirt', sil3d: 'skirt', fab: 'silk', neck: 'none', sleeve: 'none', hem: 'midi', buttons: 0, darts: true },
  { id: 'trousers', sil3d: 'skirt', fab: 'linen', neck: 'none', sleeve: 'none', hem: 'full', buttons: 1, darts: true },
  { id: 'activewear', sil3d: 'tee', fab: 'cotton', neck: 'crew', sleeve: 'sleeveless', hem: 'waist', buttons: 0, darts: false }
];

export const STUDIO_PALETTES = [
  { id: 'atelier', name: 'Atelier Slate', colors: ['#1e293b', '#475569', '#94a3b8', '#e2e8f0', '#0284c7'] },
  { id: 'resort', name: 'Coastal Linen', colors: ['#0f4c5c', '#e3d5ca', '#d5bdaf', '#3d5a80', '#f5ebe0'] },
  { id: 'botanic', name: 'Botanical Sage', colors: ['#2d4a3e', '#588157', '#a3b18a', '#dad7cd', '#a44a3f'] },
  { id: 'evening', name: 'Midnight Silk', colors: ['#111827', '#4c1d95', '#9d174d', '#d4af37', '#f8fafc'] },
  { id: 'archival', name: 'Terracotta Craft', colors: ['#6b2d2c', '#c85a32', '#e9b872', '#264653', '#f4f1de'] }
];

export function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function hexToRgb(hex) {
  const s = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return [30, 64, 175];
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

export function rgbToHex(r, g, b) {
  const h = x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
  ];
}

function hueDist(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Pure Sobel edge detector returning a new RGBA Uint8ClampedArray for technical flat extraction. */
export function extractEdgesFromImageData(srcData, width, height, opts = {}) {
  const threshold = clamp(opts.threshold ?? 48, 8, 220);
  const contrast = clamp(opts.contrast ?? 1.2, 0.4, 3.0);
  const invert = Boolean(opts.invert);
  const [ir, ig, ib] = hexToRgb(opts.inkColor || '#0f172a');
  const [br, bg, bb] = hexToRgb(opts.bgColor || '#ffffff');
  const n = width * height;
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    gray[i] = 0.299 * srcData[o] + 0.587 * srcData[o + 1] + 0.114 * srcData[o + 2];
  }
  const out = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        const bgUse = invert ? [ir, ig, ib] : [br, bg, bb];
        out[o] = bgUse[0]; out[o + 1] = bgUse[1]; out[o + 2] = bgUse[2]; out[o + 3] = 255;
        continue;
      }
      const tl = gray[idx - width - 1], tc = gray[idx - width], tr = gray[idx - width + 1];
      const ml = gray[idx - 1], mr = gray[idx + 1];
      const bl = gray[idx + width - 1], bc = gray[idx + width], brp = gray[idx + width + 1];
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + brp;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + brp;
      const mag = Math.hypot(gx, gy) * contrast;
      let t = mag <= threshold * 0.65 ? 0 : mag >= threshold * 1.45 ? 1 : (mag - threshold * 0.65) / (threshold * 0.8);
      t = clamp(t, 0, 1);
      if (invert) t = 1 - t;
      out[o] = Math.round(br * (1 - t) + ir * t);
      out[o + 1] = Math.round(bg * (1 - t) + ig * t);
      out[o + 2] = Math.round(bb * (1 - t) + ib * t);
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Pure selective HSL color swap preserving luminance texture & shadows. */
export function recolorImageData(srcData, targetHex, newHex, opts = {}) {
  const [tr, tg, tb] = hexToRgb(targetHex);
  const [nr, ng, nb] = hexToRgb(newHex);
  const [th, ts, tl] = rgbToHsl(tr, tg, tb);
  const [nh, ns, nl] = rgbToHsl(nr, ng, nb);
  const tolerance = clamp(opts.tolerance ?? 42, 4, 180);
  const softness = clamp(opts.softness ?? 28, 2, 120);
  const strength = clamp(opts.strength ?? 0.92, 0, 1);
  const satBoost = clamp(opts.satDelta ?? 0, -0.6, 0.6);
  const lightDelta = clamp(opts.lightDelta ?? 0, -0.45, 0.45);
  const neutralMode = ts < 0.14;
  const out = new Uint8ClampedArray(srcData.length);

  for (let i = 0; i < srcData.length; i += 4) {
    const r = srcData[i], g = srcData[i + 1], b = srcData[i + 2], a = srcData[i + 3];
    if (a < 8) {
      out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = a;
      continue;
    }
    const [h, s, l] = rgbToHsl(r, g, b);
    let dist;
    if (neutralMode) {
      dist = Math.abs(l - tl) * 200 + s * 140;
    } else {
      dist = hueDist(h, th) + Math.max(0, 0.18 - s) * 160 + Math.abs(l - tl) * 35;
    }
    let w = 0;
    if (dist <= tolerance) w = 1;
    else if (dist < tolerance + softness) w = 1 - (dist - tolerance) / softness;
    w *= strength;
    if (w <= 0.001) {
      out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = a;
      continue;
    }
    const targetSat = clamp((neutralMode ? ns : (ns * 0.72 + s * 0.28)) + satBoost, 0, 1);
    const lShift = (nl - tl) * 0.42 + lightDelta;
    const targetL = clamp(l + lShift, 0.03, 0.97);
    const [rr, gg, bb] = hslToRgb(nh, targetSat, targetL);
    out[i] = Math.round(r * (1 - w) + rr * w);
    out[i + 1] = Math.round(g * (1 - w) + gg * w);
    out[i + 2] = Math.round(b * (1 - w) + bb * w);
    out[i + 3] = a;
  }
  return out;
}

/** Generate clean parametric SVG technical flat for front & back views. */
export function renderFlatSvg(cfg = {}) {
  const cat = cfg.category || 'dress';
  const fill = /^#[0-9a-fA-F]{6}$/.test(String(cfg.color || '')) ? cfg.color : '#2563eb';
  const trim = /^#[0-9a-fA-F]{6}$/.test(String(cfg.trimColor || '')) ? cfg.trimColor : '#0f172a';
  const stroke = cfg.strokeColor || '#0f172a';
  const stitch = cfg.stitchColor || '#94a3b8';
  const neck = cfg.neck || 'crew';
  const sleeve = cfg.sleeve || 'short';
  const hem = cfg.hem || 'midi';
  const buttons = clamp(cfg.buttons ?? 0, 0, 9) | 0;
  const darts = Boolean(cfg.darts);
  const fabric = cfg.fabric || 'cotton';
  const patId = 'fs_tex_' + Math.random().toString(36).slice(2, 7);

  let texDef = '';
  let texOverlay = '';
  if (fabric === 'stripe') {
    texDef = `<pattern id="${patId}" width="10" height="10" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="10" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2.6"/></pattern>`;
    texOverlay = `url(#${patId})`;
  } else if (fabric === 'plaid') {
    texDef = `<pattern id="${patId}" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="none"/><line x1="0" y1="6" x2="18" y2="6" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/><line x1="6" y1="0" x2="6" y2="18" stroke="#000000" stroke-opacity="0.16" stroke-width="2"/><line x1="0" y1="14" x2="18" y2="14" stroke="${trim}" stroke-opacity="0.22" stroke-width="1"/></pattern>`;
    texOverlay = `url(#${patId})`;
  } else if (fabric === 'denim') {
    texDef = `<pattern id="${patId}" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0M-1 1L1 -1M5 7L7 5" stroke="#ffffff" stroke-opacity="0.14" stroke-width="0.9"/></pattern>`;
    texOverlay = `url(#${patId})`;
  } else if (fabric === 'linen') {
    texDef = `<pattern id="${patId}" width="8" height="8" patternUnits="userSpaceOnUse"><line x1="0" y1="2" x2="8" y2="2" stroke="#000000" stroke-opacity="0.06" stroke-width="1"/><line x1="4" y1="0" x2="4" y2="8" stroke="#ffffff" stroke-opacity="0.09" stroke-width="1"/></pattern>`;
    texOverlay = `url(#${patId})`;
  } else if (fabric === 'batik') {
    texDef = `<pattern id="${patId}" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="5.5" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2"/><circle cx="9" cy="9" r="1.4" fill="${trim}" fill-opacity="0.38"/><circle cx="0" cy="0" r="2.5" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1"/></pattern>`;
    texOverlay = `url(#${patId})`;
  } else if (fabric === 'silk') {
    texDef = `<linearGradient id="${patId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.26"/><stop offset="48%" stop-color="#000000" stop-opacity="0.04"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0.18"/></linearGradient>`;
    texOverlay = `url(#${patId})`;
  }

  const drawPanel = (ox, isBack) => {
    if (cat === 'skirt') {
      const lenY = hem === 'mini' ? 215 : hem === 'full' ? 295 : 262;
      const spread = hem === 'mini' ? 58 : hem === 'full' ? 88 : 76;
      const body = `M${ox - 46} 102 L${ox + 46} 102 L${ox + spread} ${lenY} Q${ox} ${lenY + 12} ${ox - spread} ${lenY} Z`;
      const waist = `M${ox - 46} 88 L${ox + 46} 88 L${ox + 46} 102 L${ox - 46} 102 Z`;
      const dartMarkup = darts
        ? `<path d="M${ox - 24} 102 L${ox - 21} 142 L${ox - 18} 102 M${ox + 18} 102 L${ox + 21} 142 L${ox + 24} 102" fill="none" stroke="${stroke}" stroke-width="1.2"/>`
        : '';
      const zip = isBack ? `<line x1="${ox}" y1="88" x2="${ox}" y2="146" stroke="${stroke}" stroke-width="1.3" stroke-dasharray="3 2"/>` : '';
      return `
        <path d="${body}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
        ${texOverlay ? `<path d="${body}" fill="${texOverlay}"/>` : ''}
        <path d="${waist}" fill="${trim}" fill-opacity="0.18" stroke="${stroke}" stroke-width="1.8"/>
        ${dartMarkup}${zip}
        <path d="M${ox - spread + 4} ${lenY - 10} Q${ox} ${lenY + 2} ${ox + spread - 4} ${lenY - 10}" fill="none" stroke="${stitch}" stroke-width="1.2" stroke-dasharray="4 3"/>
        <text x="${ox}" y="${lenY + 28}" text-anchor="middle" font-size="11" font-family="system-ui,sans-serif" fill="#64748b">${isBack ? 'BACK' : 'FRONT'}</text>`;
    }

    if (cat === 'trousers') {
      const lenY = hem === 'mini' ? 215 : hem === 'midi' ? 270 : 302;
      const body = `M${ox - 44} 96 L${ox + 44} 96 L${ox + 60} 152 L${ox + 54} ${lenY} L${ox + 12} ${lenY} L${ox} 166 L${ox - 12} ${lenY} L${ox - 54} ${lenY} L${ox - 60} 152 Z`;
      const waist = `M${ox - 44} 84 L${ox + 44} 84 L${ox + 44} 96 L${ox - 44} 96 Z`;
      const fly = !isBack ? `<path d="M${ox} 96 L${ox} 148 Q${ox + 12} 148 ${ox + 12} 134" fill="none" stroke="${stroke}" stroke-width="1.4"/>` : `<line x1="${ox}" y1="96" x2="${ox}" y2="166" stroke="${stroke}" stroke-width="1.3"/>`;
      const pockets = !isBack
        ? `<path d="M${ox - 44} 102 Q${ox - 30} 122 ${ox - 24} 96 M${ox + 44} 102 Q${ox + 30} 122 ${ox + 24} 96" fill="none" stroke="${stroke}" stroke-width="1.2"/>`
        : `<path d="M${ox - 32} 118 L${ox - 12} 118 M${ox + 12} 118 L${ox + 32} 118" stroke="${stroke}" stroke-width="1.6"/>`;
      const btn = !isBack && buttons > 0 ? `<circle cx="${ox}" cy="90" r="2.6" fill="${trim}"/>` : '';
      return `
        <path d="${body}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
        ${texOverlay ? `<path d="${body}" fill="${texOverlay}"/>` : ''}
        <path d="${waist}" fill="${trim}" fill-opacity="0.16" stroke="${stroke}" stroke-width="1.8"/>
        ${fly}${pockets}${btn}
        <text x="${ox}" y="${lenY + 24}" text-anchor="middle" font-size="11" font-family="system-ui,sans-serif" fill="#64748b">${isBack ? 'BACK' : 'FRONT'}</text>`;
    }

    const bodyBottom = cat === 'dress'
      ? (hem === 'mini' ? 255 : hem === 'full' ? 304 : 284)
      : (hem === 'waist' ? 182 : hem === 'midi' ? 236 : 216);
    const hemHalf = cat === 'dress' ? (hem === 'mini' ? 68 : 82) : (cat === 'blazer' ? 54 : 50);
    const shoulderX = 52, armTop = 66, armBot = 128;

    let leftSleeve = '', rightSleeve = '';
    if (sleeve === 'short') {
      leftSleeve = `<path d="M${ox - shoulderX} ${armTop} L${ox - 88} 104 L${ox - 72} 130 L${ox - 46} ${armBot} Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
      rightSleeve = `<path d="M${ox + shoulderX} ${armTop} L${ox + 88} 104 L${ox + 72} 130 L${ox + 46} ${armBot} Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
    } else if (sleeve === 'long') {
      leftSleeve = `<path d="M${ox - shoulderX} ${armTop} L${ox - 92} 198 L${ox - 68} 204 L${ox - 46} ${armBot} Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
      rightSleeve = `<path d="M${ox + shoulderX} ${armTop} L${ox + 92} 198 L${ox + 68} 204 L${ox + 46} ${armBot} Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
    }
    const sleeveTex = texOverlay && (sleeve === 'short' || sleeve === 'long')
      ? (sleeve === 'short'
        ? `<path d="M${ox - shoulderX} ${armTop} L${ox - 88} 104 L${ox - 72} 130 L${ox - 46} ${armBot} Z M${ox + shoulderX} ${armTop} L${ox + 88} 104 L${ox + 72} 130 L${ox + 46} ${armBot} Z" fill="${texOverlay}"/>`
        : `<path d="M${ox - shoulderX} ${armTop} L${ox - 92} 198 L${ox - 68} 204 L${ox - 46} ${armBot} Z M${ox + shoulderX} ${armTop} L${ox + 92} 198 L${ox + 68} 204 L${ox + 46} ${armBot} Z" fill="${texOverlay}"/>`)
      : '';

    const waistIn = cat === 'dress' || cat === 'blazer' || darts ? 40 : 48;
    const torso = cat === 'dress'
      ? `M${ox - 24} 58 L${ox - shoulderX} ${armTop} L${ox - 46} ${armBot} L${ox - waistIn} 166 L${ox - hemHalf} ${bodyBottom} Q${ox} ${bodyBottom + 10} ${ox + hemHalf} ${bodyBottom} L${ox + waistIn} 166 L${ox + 46} ${armBot} L${ox + shoulderX} ${armTop} L${ox + 24} 58 Z`
      : `M${ox - 24} 58 L${ox - shoulderX} ${armTop} L${ox - 46} ${armBot} L${ox - waistIn} 160 L${ox - hemHalf} ${bodyBottom} L${ox + hemHalf} ${bodyBottom} L${ox + waistIn} 160 L${ox + 46} ${armBot} L${ox + shoulderX} ${armTop} L${ox + 24} 58 Z`;

    let neckline = `<path d="M${ox - 24} 58 Q${ox} ${isBack ? 67 : 80} ${ox + 24} 58" fill="none" stroke="${stroke}" stroke-width="2"/>`;
    if (!isBack && neck === 'v') {
      neckline = `<path d="M${ox - 24} 58 L${ox} 102 L${ox + 24} 58" fill="#ffffff" fill-opacity="0.16" stroke="${stroke}" stroke-width="2"/>`;
    } else if (!isBack && (neck === 'collar' || neck === 'stand')) {
      neckline = neck === 'collar'
        ? `<path d="M${ox - 24} 58 L${ox - 16} 46 L${ox + 16} 46 L${ox + 24} 58 L${ox} 76 Z" fill="${trim}" fill-opacity="0.14" stroke="${stroke}" stroke-width="1.8"/><path d="M${ox - 24} 58 L${ox - 10} 82 L${ox} 76 L${ox + 10} 82 L${ox + 24} 58" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`
        : `<path d="M${ox - 22} 58 L${ox - 18} 45 L${ox + 18} 45 L${ox + 22} 58 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`;
    } else if (!isBack && neck === 'lapel') {
      neckline = `<path d="M${ox - 24} 58 L${ox} 126 L${ox + 24} 58" fill="#ffffff" fill-opacity="0.15" stroke="${stroke}" stroke-width="1.8"/><path d="M${ox - 24} 58 L${ox - 34} 84 L${ox - 12} 96 L${ox} 126 M${ox + 24} 58 L${ox + 34} 84 L${ox + 12} 96 L${ox} 126" fill="none" stroke="${stroke}" stroke-width="1.8"/>`;
    }

    const placketTop = neck === 'v' ? 102 : neck === 'lapel' ? 126 : 74;
    const placket = !isBack && buttons > 0
      ? `<line x1="${ox}" y1="${placketTop}" x2="${ox}" y2="${bodyBottom}" stroke="${stroke}" stroke-width="1.3"/>`
        + Array.from({ length: buttons }, (_, idx) => {
          const y = placketTop + 14 + idx * ((bodyBottom - placketTop - 24) / Math.max(1, buttons - 1 || 1));
          return `<circle cx="${ox}" cy="${y.toFixed(1)}" r="2.7" fill="${trim}" stroke="#ffffff" stroke-width="0.6"/>`;
        }).join('')
      : (isBack ? `<line x1="${ox}" y1="68" x2="${ox}" y2="162" stroke="${stitch}" stroke-width="1" stroke-dasharray="3 3"/>` : '');

    const waistLine = cat === 'dress' ? `<line x1="${ox - waistIn}" y1="166" x2="${ox + waistIn}" y2="166" stroke="${stroke}" stroke-width="1.3" stroke-dasharray="4 3"/>` : '';
    const dartMarkup = darts && cat !== 'tee'
      ? `<path d="M${ox - 26} 118 L${ox - 20} 152 M${ox + 26} 118 L${ox + 20} 152" fill="none" stroke="${stroke}" stroke-width="1.2"/>`
      : '';
    const pocketMarkup = !isBack && (cat === 'blazer' || cat === 'jacket')
      ? `<path d="M${ox - 34} 174 L${ox - 16} 174 M${ox + 16} 174 L${ox + 34} 174" stroke="${stroke}" stroke-width="2"/>`
      : '';

    return `
      ${leftSleeve}${rightSleeve}${sleeveTex}
      <path d="${torso}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
      ${texOverlay ? `<path d="${torso}" fill="${texOverlay}"/>` : ''}
      ${neckline}${waistLine}${placket}${dartMarkup}${pocketMarkup}
      <line x1="${ox - hemHalf + 4}" y1="${bodyBottom - 9}" x2="${ox + hemHalf - 4}" y2="${bodyBottom - 9}" stroke="${stitch}" stroke-width="1.1" stroke-dasharray="4 3"/>
      <text x="${ox}" y="${bodyBottom + 26}" text-anchor="middle" font-size="11" font-family="system-ui,sans-serif" fill="#64748b">${isBack ? 'BACK' : 'FRONT'}</text>`;
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 360" width="560" height="360">
    <defs>${texDef}</defs>
    <rect width="560" height="360" fill="${cfg.bgColor || 'transparent'}"/>
    ${drawPanel(150, false)}
    ${drawPanel(410, true)}
  </svg>`;
}

/** Draw a seamless tileable textile motif onto a Canvas 2D context. */
export function drawSeamlessMotif(ctx, size, opts = {}) {
  const style = opts.style || 'kawung';
  const base = opts.base || '#f8fafc';
  const c1 = opts.c1 || '#1e3a5f';
  const c2 = opts.c2 || '#b45309';
  const c3 = opts.c3 || '#64748b';
  const density = clamp(opts.density ?? 4, 2, 10) | 0;
  const rotDeg = clamp(opts.rotation ?? 0, -180, 180);
  const strokeW = clamp(opts.lineWidth ?? 1.8, 0.5, 6);
  const repeat = opts.repeat || 'straight';

  ctx.save();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const cell = size / density;
  const drawUnit = (cx, cy, r) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.lineWidth = strokeW;
    if (style === 'kawung') {
      ctx.fillStyle = c1;
      for (let a = 0; a < 4; a++) {
        ctx.save();
        ctx.rotate((a * Math.PI) / 2 + Math.PI / 4);
        ctx.beginPath();
        ctx.ellipse(r * 0.42, 0, r * 0.42, r * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = c2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'floral') {
      for (let a = 0; a < 6; a++) {
        ctx.save();
        ctx.rotate((a * Math.PI) / 3);
        ctx.fillStyle = a % 2 === 0 ? c1 : c3;
        ctx.beginPath();
        ctx.ellipse(r * 0.36, 0, r * 0.32, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'geometric') {
      ctx.strokeStyle = c1;
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r * 0.72); ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      ctx.fillStyle = c3;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.rect(-r * 0.24, -r * 0.24, r * 0.48, r * 0.48);
      ctx.fill();
      ctx.strokeStyle = c1;
      ctx.stroke();
    } else if (style === 'stripe') {
      ctx.fillStyle = c1;
      ctx.fillRect(-cell * 0.22, -cell, cell * 0.44, cell * 2);
      ctx.fillStyle = c2;
      ctx.fillRect(cell * 0.26, -cell, cell * 0.08, cell * 2);
      ctx.fillStyle = c3;
      ctx.fillRect(-cell * 0.36, -cell, cell * 0.06, cell * 2);
    } else if (style === 'plaid') {
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = c1;
      ctx.fillRect(-cell * 0.22, -cell, cell * 0.44, cell * 2);
      ctx.fillRect(-cell, -cell * 0.22, cell * 2, cell * 0.44);
      ctx.fillStyle = c2;
      ctx.fillRect(-cell * 0.05, -cell, cell * 0.1, cell * 2);
      ctx.fillRect(-cell, -cell * 0.05, cell * 2, cell * 0.1);
      ctx.globalAlpha = 1;
    } else if (style === 'polka') {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(r * 0.46, r * 0.46, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'houndstooth') {
      const s = r * 0.48;
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-s, -s); ctx.lineTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(s, s); ctx.lineTo(0, 0); ctx.lineTo(-s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s, -s); ctx.lineTo(s, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // abstract brush strokes
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(2, strokeW * 2.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 0.25);
      ctx.quadraticCurveTo(0, -r * 0.6, r * 0.55, -r * 0.15);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.5, strokeW * 1.3);
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.35);
      ctx.quadraticCurveTo(r * 0.1, r * 0.55, r * 0.5, r * 0.2);
      ctx.stroke();
    }
    ctx.restore();
  };

  for (let row = -1; row <= density + 1; row++) {
    for (let col = -1; col <= density + 1; col++) {
      const dy = repeat === 'halfdrop' && Math.abs(col) % 2 === 1 ? cell / 2 : 0;
      const cx = (col + 0.5) * cell;
      const cy = (row + 0.5) * cell + dy;
      if (repeat === 'mirror' && (Math.abs(row + col) % 2 === 1)) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(-1, 1);
        drawUnit(0, 0, cell * 0.46);
        ctx.restore();
      } else {
        drawUnit(cx, cy, cell * 0.46);
      }
    }
  }

  if (opts.weaveGrain) {
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#000000';
    for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1);
    for (let x = 0; x < size; x += 6) ctx.fillRect(x, 0, 1, size);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function loadCollection() {
  try {
    const raw = JSON.parse(localStorage.getItem(COLLECTION_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, MAX_COLLECTION_ITEMS) : [];
  } catch {
    return [];
  }
}

function saveCollection(items) {
  try {
    localStorage.setItem(COLLECTION_KEY, JSON.stringify(items.slice(0, MAX_COLLECTION_ITEMS)));
  } catch {
    // ignore quota errors gracefully
  }
}

function downloadDataUrl(name, dataUrl) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  a.click();
}

function downloadText(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 200);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function copyFor(lang) {
  if (lang === 'en') {
    return {
      title: 'Fashion Studio',
      tabs: {
        concept: 'Concept & Flat',
        sketch: 'Sketch to Line',
        colorway: 'Colorway & Fabric',
        motif: 'Print Motif',
        tryon: 'Virtual Try-On',
        gallery: 'Collection'
      },
      catNames: { dress: 'Dress', shirt: 'Shirt', blazer: 'Blazer', tee: 'T-Shirt', jacket: 'Jacket', skirt: 'Skirt', trousers: 'Trousers', activewear: 'Activewear' },
      briefLbl: 'Design Brief',
      briefPh: 'Example: Tailored linen midi dress with V-neck, side darts, and pearl buttons for resort wear.',
      genBtn: 'Generate Spec Sheet',
      genBusy: 'Creating sheet…',
      seasonLbl: 'Season',
      catLbl: 'Category',
      fabricLbl: 'Fabric',
      neckLbl: 'Neckline',
      sleeveLbl: 'Sleeve',
      hemLbl: 'Length',
      btnLbl: 'Buttons',
      dartsLbl: 'Darts',
      mainColor: 'Base Color',
      trimColor: 'Trim / Button',
      paletteLbl: 'Palette',
      send3d: 'Send to 3D',
      dlSvg: 'Download SVG',
      dlPng: 'Download PNG',
      saveCol: 'Save to Collection',
      savedMsg: 'Saved to Collection.',
      specTitle: 'Design Specification',
      construction: 'Construction Details',
      trims: 'Trims & Components',
      care: 'Care & Seam',
      noSpec: 'Enter a brief and click Generate Spec Sheet to build a structured technical specification.',
      uploadPhoto: 'Upload Image',
      useFlat: 'Use Current Flat',
      brushLbl: 'Brush',
      eraseLbl: 'Eraser',
      mirrorLbl: 'Mirror',
      sizeLbl: 'Size',
      undo: 'Undo',
      clear: 'Clear',
      edgeLbl: 'Line Extraction',
      threshLbl: 'Threshold',
      contrastLbl: 'Contrast',
      invertLbl: 'Invert',
      inkLbl: 'Line Ink',
      applyEdge: 'Extract Line Art',
      showOrig: 'Original Sketch',
      sampleBtn: 'Pick Color on Image',
      targetLbl: 'Target Color',
      newColLbl: 'New Color',
      tolLbl: 'Tolerance',
      softLbl: 'Softness',
      strLbl: 'Strength',
      satLbl: 'Saturation',
      lightLbl: 'Brightness',
      overlayLbl: 'Fabric Texture Overlay',
      scaleLbl: 'Scale',
      opacityLbl: 'Opacity',
      sheet4Btn: 'Generate 4-Up Sheet',
      resetBtn: 'Reset',
      motifStyle: 'Motif Style',
      repeatLbl: 'Repeat',
      densityLbl: 'Density',
      rotLbl: 'Rotation',
      lineLbl: 'Stroke',
      weaveLbl: 'Weave Grain',
      dlTile: 'Download Tile PNG',
      modelLbl: 'Studio Model',
      uploadModel: 'Upload Model Photo',
      uploadGarment: 'Upload Garment Image',
      garmentLayer: 'Garment Fit Transform',
      posX: 'Horizontal',
      posY: 'Vertical',
      flipBtn: 'Flip',
      blendLbl: 'Blend Mode',
      beforeAfter: 'Before / After Split',
      all: 'All',
      emptyGallery: 'No saved designs yet. Save any flat, line-art, colorway, motif, or try-on to build your collection.',
      delete: 'Delete',
      download: 'Download',
      models: { female: 'Woman', male: 'Man', child: 'Child' },
      styles: { kawung: 'Kawung', floral: 'Floral', geometric: 'Geometric', stripe: 'Stripe', plaid: 'Plaid', polka: 'Polka', houndstooth: 'Houndstooth', brush: 'Brush' }
    };
  }
  if (lang === 'he') {
    return {
      title: 'סטודיו אופנה',
      tabs: {
        concept: 'קונספט ושרטוט',
        sketch: 'סקיצה לקו נקי',
        colorway: 'צבעים ובדים',
        motif: 'הדפס רציף',
        tryon: 'מדידה וירטואלית',
        gallery: 'אוסף'
      },
      catNames: { dress: 'שמלה', shirt: 'חולצה', blazer: 'בלייזר', tee: 'טישרט', jacket: 'ז׳קט', skirt: 'חצאית', trousers: 'מכנסיים', activewear: 'ספורט' },
      briefLbl: 'תיאור עיצוב',
      briefPh: 'לדוגמה: שמלת פשתן מידי עם צווארון V, מתפרים צדדיים וכפתורי פנינה.',
      genBtn: 'צור מפרט עיצוב',
      genBusy: 'יוצר מפרט…',
      seasonLbl: 'עונה',
      catLbl: 'קטגוריה',
      fabricLbl: 'בד',
      neckLbl: 'צווארון',
      sleeveLbl: 'שרוול',
      hemLbl: 'אורך',
      btnLbl: 'כפתורים',
      dartsLbl: 'מתפרים',
      mainColor: 'צבע בסיס',
      trimColor: 'צבע עיטור',
      paletteLbl: 'פלטה',
      send3d: 'שלח ל-3D',
      dlSvg: 'הורד SVG',
      dlPng: 'הורד PNG',
      saveCol: 'שמור לאוסף',
      savedMsg: 'נשמר באוסף.',
      specTitle: 'מפרט עיצוב',
      construction: 'פרטי תפירה',
      trims: 'אביזרים וחומרים',
      care: 'תחזוקה ותפר',
      noSpec: 'הזן תיאור ולחץ צור מפרט עיצוב לקבלת מפרט טכני מלא.',
      uploadPhoto: 'העלה תמונה',
      useFlat: 'השתמש בשרטוט',
      brushLbl: 'מברשת',
      eraseLbl: 'מחק',
      mirrorLbl: 'סימטריה',
      sizeLbl: 'גודל',
      undo: 'בטל',
      clear: 'נקה',
      edgeLbl: 'חילוץ קווי מתאר',
      threshLbl: 'סף',
      contrastLbl: 'ניגודיות',
      invertLbl: 'הפוך',
      inkLbl: 'צבע קו',
      applyEdge: 'חלץ שרטוט קווי',
      showOrig: 'הצג מקור',
      sampleBtn: 'דגום צבע מהתמונה',
      targetLbl: 'צבע מקור',
      newColLbl: 'צבע חדש',
      tolLbl: 'סבילות',
      softLbl: 'ריכוך',
      strLbl: 'עוצמה',
      satLbl: 'רוויה',
      lightLbl: 'בהירות',
      overlayLbl: 'שכבת טקסטורת בד',
      scaleLbl: 'קנה מידה',
      opacityLbl: 'שקיפות',
      sheet4Btn: 'צור גיליון 4 צבעים',
      resetBtn: 'אפס',
      motifStyle: 'סגנון הדפס',
      repeatLbl: 'חזרה',
      densityLbl: 'צפיפות',
      rotLbl: 'סיבוב',
      lineLbl: 'עובי קו',
      weaveLbl: 'טקסטורת אריג',
      dlTile: 'הורד אריח PNG',
      modelLbl: 'דגם תצוגה',
      uploadModel: 'העלה תמונת דוגמן',
      uploadGarment: 'העלה תמונת בגד',
      garmentLayer: 'התאמת שכבת בגד',
      posX: 'אופקי',
      posY: 'אנכי',
      flipBtn: 'הפך',
      blendLbl: 'מצב מיזוג',
      beforeAfter: 'לפני / אחרי',
      all: 'הכול',
      emptyGallery: 'עדיין אין עיצובים שמורים. שמור שרטוטים, צבעים, הדפסים או מדידות לאוסף.',
      delete: 'מחק',
      download: 'הורד',
      models: { female: 'אישה', male: 'גבר', child: 'ילד' },
      styles: { kawung: 'קאוונג', floral: 'פרחוני', geometric: 'גאומטרי', stripe: 'פסים', plaid: 'משבצות', polka: 'נקודות', houndstooth: 'פייזלי', brush: 'משיכות' }
    };
  }
  return {
    title: 'Fashion Studio',
    tabs: {
      concept: 'Konsep & Flat',
      sketch: 'Sketsa ke Garis',
      colorway: 'Colorway & Kain',
      motif: 'Motif Kain',
      tryon: 'Virtual Try-On',
      gallery: 'Koleksi'
    },
    catNames: { dress: 'Dress', shirt: 'Kemeja', blazer: 'Blazer', tee: 'Kaos', jacket: 'Jaket', skirt: 'Rok', trousers: 'Celana', activewear: 'Activewear' },
    briefLbl: 'Brief Desain',
    briefPh: 'Contoh: Dress linen midi berkerah V dengan kupnat samping dan kancing mutiara.',
    genBtn: 'Buat Lembar Spesifikasi',
    genBusy: 'Menyusun spesifikasi…',
    seasonLbl: 'Musim',
    catLbl: 'Kategori',
    fabricLbl: 'Kain',
    neckLbl: 'Kerah / Leher',
    sleeveLbl: 'Lengan',
    hemLbl: 'Panjang',
    btnLbl: 'Kancing',
    dartsLbl: 'Kupnat',
    mainColor: 'Warna Utama',
    trimColor: 'Warna Aksen',
    paletteLbl: 'Palet Warna',
    send3d: 'Kirim ke 3D',
    dlSvg: 'Unduh SVG',
    dlPng: 'Unduh PNG',
    saveCol: 'Simpan ke Koleksi',
    savedMsg: 'Tersimpan di Koleksi.',
    specTitle: 'Spesifikasi Desain',
    construction: 'Detail Konstruksi',
    trims: 'Trim & Komponen',
    care: 'Perawatan & Kampuh',
    noSpec: 'Masukkan brief desain lalu klik Buat Lembar Spesifikasi untuk menyusun data teknis.',
    uploadPhoto: 'Unggah Gambar',
    useFlat: 'Pakai Flat Aktif',
    brushLbl: 'Kuas',
    eraseLbl: 'Penghapus',
    mirrorLbl: 'Simetri',
    sizeLbl: 'Ukuran',
    undo: 'Urungkan',
    clear: 'Bersihkan',
    edgeLbl: 'Ekstraksi Garis Teknis',
    threshLbl: 'Ambang',
    contrastLbl: 'Kontras',
    invertLbl: 'Balik Warna',
    inkLbl: 'Tinta Garis',
    applyEdge: 'Ekstrak Garis',
    showOrig: 'Lihat Asli',
    sampleBtn: 'Pilih Warna di Gambar',
    targetLbl: 'Warna Target',
    newColLbl: 'Warna Baru',
    tolLbl: 'Toleransi',
    softLbl: 'Kehalusan',
    strLbl: 'Kekuatan',
    satLbl: 'Saturasi',
    lightLbl: 'Kecerahan',
    overlayLbl: 'Overlay Tekstur Kain',
    scaleLbl: 'Skala',
    opacityLbl: 'Opasitas',
    sheet4Btn: 'Buat Sheet 4 Warna',
    resetBtn: 'Reset',
    motifStyle: 'Gaya Motif',
    repeatLbl: 'Pola Ulang',
    densityLbl: 'Kepadatan',
    rotLbl: 'Rotasi',
    lineLbl: 'Tebal Garis',
    weaveLbl: 'Serat Kain',
    dlTile: 'Unduh Tile PNG',
    modelLbl: 'Model Studio',
    uploadModel: 'Unggah Foto Model',
    uploadGarment: 'Unggah Gambar Baju',
    garmentLayer: 'Penyesuaian Baju',
    posX: 'Geser X',
    posY: 'Geser Y',
    flipBtn: 'Balik',
    blendLbl: 'Mode Campur',
    beforeAfter: 'Bandingkan Sebelum / Sesudah',
    all: 'Semua',
    emptyGallery: 'Belum ada desain tersimpan. Simpan flat teknis, garis sketsa, colorway, motif, atau try-on.',
    delete: 'Hapus',
    download: 'Unduh',
    models: { female: 'Wanita', male: 'Pria', child: 'Anak' },
    styles: { kawung: 'Kawung', floral: 'Floral', geometric: 'Geometris', stripe: 'Garis', plaid: 'Kotak', polka: 'Polka', houndstooth: 'Houndstooth', brush: 'Sapuan' }
  };
}

function drawMannequinBackdrop(ctx, w, h, kind) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#eef2f6');
  grad.addColorStop(1, '#dde4ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle floor horizon
  ctx.fillStyle = '#cfd8e3';
  ctx.fillRect(0, h - 56, w, 56);
  ctx.fillStyle = 'rgba(15,23,42,0.12)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h - 42, 76, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  const cx = w / 2;
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.6;
  const s = kind === 'child' ? 0.78 : kind === 'male' ? 1.04 : 0.98;
  const shW = kind === 'male' ? 68 : kind === 'child' ? 46 : 56;
  const hipW = kind === 'female' ? 60 : kind === 'male' ? 52 : 42;
  const waW = kind === 'female' ? 40 : kind === 'male' ? 48 : 38;
  const baseY = h - 42;
  const headY = baseY - 350 * s;

  // Head & neck
  ctx.beginPath();
  ctx.ellipse(cx, headY, 24 * s, 30 * s, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillRect(cx - 10 * s, headY + 28 * s, 20 * s, 22 * s);

  // Torso & legs
  const shY = headY + 56 * s;
  const waY = shY + 115 * s;
  const hipY = waY + 46 * s;
  ctx.beginPath();
  ctx.moveTo(cx - 12 * s, shY - 8 * s);
  ctx.lineTo(cx - shW, shY + 12 * s);
  ctx.lineTo(cx - waW, waY);
  ctx.lineTo(cx - hipW, hipY);
  ctx.lineTo(cx - hipW + 10, baseY);
  ctx.lineTo(cx - 14, baseY);
  ctx.lineTo(cx - 6, hipY + 18);
  ctx.lineTo(cx + 6, hipY + 18);
  ctx.lineTo(cx + 14, baseY);
  ctx.lineTo(cx + hipW - 10, baseY);
  ctx.lineTo(cx + hipW, hipY);
  ctx.lineTo(cx + waW, waY);
  ctx.lineTo(cx + shW, shY + 12 * s);
  ctx.lineTo(cx + 12 * s, shY - 8 * s);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Arms
  ctx.beginPath();
  ctx.moveTo(cx - shW, shY + 12 * s);
  ctx.lineTo(cx - shW - 22 * s, hipY + 20 * s);
  ctx.lineTo(cx - shW - 6 * s, hipY + 24 * s);
  ctx.lineTo(cx - shW + 12 * s, shY + 50 * s);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + shW, shY + 12 * s);
  ctx.lineTo(cx + shW + 22 * s, hipY + 20 * s);
  ctx.lineTo(cx + shW + 6 * s, hipY + 24 * s);
  ctx.lineTo(cx + shW - 12 * s, shY + 50 * s);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
}

function drawFabricTexture(ctx, w, h, kind, scale, color) {
  const tile = document.createElement('canvas');
  const s = Math.max(24, Math.round(scale));
  tile.width = s;
  tile.height = s;
  const g = tile.getContext('2d');
  if (kind === 'none') return;
  if (kind === 'stripe') {
    g.fillStyle = color;
    g.fillRect(0, 0, s * 0.42, s);
  } else if (kind === 'plaid') {
    g.fillStyle = color;
    g.globalAlpha = 0.55;
    g.fillRect(0, 0, s * 0.35, s);
    g.fillRect(0, 0, s, s * 0.35);
    g.fillStyle = '#ffffff';
    g.fillRect(s * 0.65, 0, s * 0.08, s);
    g.fillRect(0, s * 0.65, s, s * 0.08);
  } else if (kind === 'denim') {
    g.strokeStyle = color;
    g.lineWidth = Math.max(1, s * 0.12);
    g.beginPath();
    g.moveTo(0, s); g.lineTo(s, 0);
    g.moveTo(-s * 0.5, s * 0.5); g.lineTo(s * 0.5, -s * 0.5);
    g.moveTo(s * 0.5, s * 1.5); g.lineTo(s * 1.5, s * 0.5);
    g.stroke();
  } else if (kind === 'linen') {
    g.strokeStyle = color;
    g.globalAlpha = 0.4;
    for (let i = 0; i < s; i += 6) {
      g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
    }
  } else if (kind === 'knit') {
    g.strokeStyle = color;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, s * 0.2); g.lineTo(s * 0.5, s * 0.8); g.lineTo(s, s * 0.2);
    g.stroke();
  } else if (kind === 'batik') {
    drawSeamlessMotif(g, s, { style: 'kawung', base: 'rgba(0,0,0,0)', c1: color, c2: '#ffffff', c3: color, density: 2, lineWidth: 1 });
  } else if (kind === 'silk') {
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, 'rgba(255,255,255,0.4)');
    gr.addColorStop(0.5, color);
    gr.addColorStop(1, 'rgba(0,0,0,0.2)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  } else {
    drawSeamlessMotif(g, s, { style: 'polka', base: 'rgba(0,0,0,0)', c1: color, c2: '#ffffff', c3: color, density: 2 });
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }
}

export function createFashionStudio(root, ctx) {
  const state = {
    tab: 'concept',
    brief: '',
    season: 'SS27',
    category: 'dress',
    fabric: 'linen',
    neck: 'v',
    sleeve: 'short',
    hem: 'midi',
    buttons: 5,
    darts: true,
    color: '#0f4c5c',
    trimColor: '#e3d5ca',
    paletteId: 'resort',
    spec: null,
    specBusy: false,
    specError: '',
    msg: '',
    // Sketch studio
    brushTool: 'pen',
    brushSize: 4,
    brushColor: '#0f172a',
    mirror: true,
    showOrigSketch: false,
    edgeThresh: 52,
    edgeContrast: 1.25,
    edgeInvert: false,
    edgeInk: '#0f172a',
    sketchUndo: [],
    sketchDataUrl: null,
    // Colorway & fabric swap
    cwSourceUrl: null,
    cwPicking: false,
    cwTarget: '#0f4c5c',
    cwNew: '#6b2d2c',
    cwTol: 48,
    cwSoft: 30,
    cwStrength: 0.92,
    cwSat: 0,
    cwLight: 0,
    cwOverlay: 'none',
    cwOverlayScale: 48,
    cwOverlayOpacity: 0.35,
    cwOverlayColor: '#1e293b',
    cwSheetUrl: null,
    // Print motif
    motifStyle: 'kawung',
    motifRepeat: 'straight',
    motifDensity: 4,
    motifRot: 0,
    motifLine: 1.8,
    motifWeave: true,
    motifBase: '#f4f1de',
    motifC1: '#264653',
    motifC2: '#c85a32',
    motifC3: '#e9b872',
    // Virtual try-on
    tryonModel: 'female',
    tryonModelUrl: null,
    tryonGarmentUrl: null,
    tryonX: 0,
    tryonY: -40,
    tryonScale: 0.92,
    tryonRot: 0,
    tryonOpacity: 0.96,
    tryonFlip: false,
    tryonBlend: 'source-over',
    tryonSplit: 100,
    // Gallery
    galleryFilter: 'all',
    gallery: loadCollection()
  };

  let cwImg = null;
  let tryonModelImg = null;
  let tryonGarmentImg = null;
  let sketchBackup = null;
  let sketchExtracted = false;

  const getLang = () => ctx.getLang ? ctx.getLang() : 'id';
  const t = () => copyFor(getLang());

  function pushCollection(kind, title, dataUrl) {
    if (!dataUrl) return;
    state.gallery.unshift({
      id: 'col_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      kind,
      title: String(title || kind).slice(0, 48),
      at: new Date().toLocaleDateString(getLang() === 'he' ? 'he-IL' : getLang() === 'en' ? 'en-US' : 'id-ID'),
      dataUrl
    });
    state.gallery = state.gallery.slice(0, MAX_COLLECTION_ITEMS);
    saveCollection(state.gallery);
    state.msg = t().savedMsg;
    render();
  }

  function svgToDataUrl(svgStr, width = 1120, height = 720, bg = '#ffffff') {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = width;
        cv.height = height;
        const g = cv.getContext('2d');
        if (bg) { g.fillStyle = bg; g.fillRect(0, 0, width, height); }
        g.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/png'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG render failed')); };
      img.src = url;
    });
  }

  function currentFlatSvg(bgColor = 'transparent') {
    return renderFlatSvg({
      category: state.category,
      color: state.color,
      trimColor: state.trimColor,
      neck: state.neck,
      sleeve: state.sleeve,
      hem: state.hem,
      buttons: state.buttons,
      darts: state.darts,
      fabric: state.fabric,
      bgColor
    });
  }

  function renderConcept(l) {
    const pal = STUDIO_PALETTES.find(p => p.id === state.paletteId) || STUDIO_PALETTES[0];
    const spec = state.spec;
    const specHtml = spec
      ? `<div class="fs-spec-box">
          <h3>${escapeHtml(spec.title || '')}</h3>
          <p class="fs-muted">${escapeHtml(spec.summary || '')}</p>
          <div class="fs-spec-meta">
            <span><b>GSM:</b> ${escapeHtml(spec.fabricSpec?.weightGsm || '—')}</span>
            <span><b>Weave:</b> ${escapeHtml(spec.fabricSpec?.weave || '—')}</span>
            <span><b>Drape:</b> ${escapeHtml(spec.fabricSpec?.drape || '—')}</span>
            <span><b>Seam:</b> ${escapeHtml(spec.seamAllowanceCm ?? '—')} cm</span>
          </div>
          ${Array.isArray(spec.colorway) && spec.colorway.length ? `<div class="fs-swatches">${spec.colorway.map(c => `<button type="button" class="fs-swatch-card" data-fs-col="${escapeHtml(c.hex)}"><span style="background:${escapeHtml(c.hex)}"></span><small>${escapeHtml(c.name)}</small></button>`).join('')}</div>` : ''}
          <h4>${escapeHtml(l.construction)}</h4>
          <ul class="fs-list">${(spec.constructionDetails || []).map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
          <h4>${escapeHtml(l.trims)}</h4>
          <div class="fs-table-wrap"><table class="fs-table"><tbody>${(spec.trims || []).map(tr => `<tr><td>${escapeHtml(tr.item)}</td><td>${escapeHtml(tr.qty)}</td><td>${escapeHtml(tr.placement)}</td></tr>`).join('')}</tbody></table></div>
          <h4>${escapeHtml(l.care)}</h4>
          <p class="fs-muted">${escapeHtml(spec.suggestedCare || '')}</p>
        </div>`
      : `<div class="fs-empty">${escapeHtml(l.noSpec)}</div>`;

    return `<div class="fs-grid">
      <div class="fs-card">
        <label class="fs-lbl" for="fsBrief">${escapeHtml(l.briefLbl)}</label>
        <textarea id="fsBrief" class="fs-textarea" maxlength="800" placeholder="${escapeHtml(l.briefPh)}">${escapeHtml(state.brief)}</textarea>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.catLbl)}</label>
            <select id="fsCat">${STUDIO_CATEGORIES.map(c => `<option value="${c.id}" ${state.category === c.id ? 'selected' : ''}>${escapeHtml(l.catNames[c.id])}</option>`).join('')}</select>
          </div>
          <div class="fs-field"><label>${escapeHtml(l.seasonLbl)}</label>
            <input id="fsSeason" type="text" maxlength="20" value="${escapeHtml(state.season)}">
          </div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.fabricLbl)}</label>
            <select id="fsFab">${['cotton', 'linen', 'silk', 'denim', 'batik', 'stripe', 'plaid'].map(f => `<option value="${f}" ${state.fabric === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
          </div>
          <div class="fs-field"><label>${escapeHtml(l.neckLbl)}</label>
            <select id="fsNeck">${['crew', 'v', 'collar', 'stand', 'lapel', 'none'].map(n => `<option value="${n}" ${state.neck === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.sleeveLbl)}</label>
            <select id="fsSleeve">${['short', 'long', 'sleeveless', 'none'].map(s => `<option value="${s}" ${state.sleeve === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
          </div>
          <div class="fs-field"><label>${escapeHtml(l.hemLbl)}</label>
            <select id="fsHem">${['waist', 'hip', 'mini', 'midi', 'full'].map(h => `<option value="${h}" ${state.hem === h ? 'selected' : ''}>${h}</option>`).join('')}</select>
          </div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.btnLbl)}</label>
            <input id="fsBtns" type="number" min="0" max="9" value="${state.buttons}">
          </div>
          <div class="fs-field fs-check-wrap"><label><input id="fsDarts" type="checkbox" ${state.darts ? 'checked' : ''}> ${escapeHtml(l.dartsLbl)}</label></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.mainColor)}</label><input id="fsColor" type="color" value="${escapeHtml(state.color)}"></div>
          <div class="fs-field"><label>${escapeHtml(l.trimColor)}</label><input id="fsTrim" type="color" value="${escapeHtml(state.trimColor)}"></div>
        </div>
        <div class="fs-lbl">${escapeHtml(l.paletteLbl)}</div>
        <div class="fs-pal-list">${STUDIO_PALETTES.map(p => `<button type="button" class="fs-pal ${state.paletteId === p.id ? 'on' : ''}" data-fs-pal="${p.id}"><span>${escapeHtml(p.name)}</span><div>${p.colors.map(c => `<i style="background:${c}"></i>`).join('')}</div></button>`).join('')}</div>
        <div class="fs-swatches compact">${pal.colors.map(c => `<button type="button" class="fs-dot-btn ${state.color.toLowerCase() === c.toLowerCase() ? 'on' : ''}" data-fs-col="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="fs-actions">
          <button type="button" class="primary" data-fs-act="genSpec" ${state.specBusy ? 'disabled' : ''}>${escapeHtml(state.specBusy ? l.genBusy : l.genBtn)}</button>
        </div>
        ${state.specError ? `<div class="fs-note warn">${escapeHtml(state.specError)}</div>` : ''}
      </div>
      <div class="fs-card fs-stage">
        <div class="fs-stage-head">
          <strong>${escapeHtml(l.catNames[state.category] || state.category)} · ${escapeHtml(state.season)}</strong>
          <div class="fs-actions">
            <button type="button" class="soft" data-fs-act="send3d">${escapeHtml(l.send3d)}</button>
            <button type="button" class="soft" data-fs-act="dlFlatSvg">${escapeHtml(l.dlSvg)}</button>
            <button type="button" class="soft" data-fs-act="dlFlatPng">${escapeHtml(l.dlPng)}</button>
            <button type="button" class="primary" data-fs-act="saveFlat">${escapeHtml(l.saveCol)}</button>
          </div>
        </div>
        <div class="fs-flat-frame">${currentFlatSvg('#f8fafc')}</div>
        <div class="fs-spec-section">
          <h3>${escapeHtml(l.specTitle)}</h3>
          ${specHtml}
        </div>
      </div>
    </div>`;
  }

  function renderSketch(l) {
    return `<div class="fs-grid">
      <div class="fs-card">
        <div class="fs-actions">
          <button type="button" class="primary" data-fs-act="uploadSketch">${escapeHtml(l.uploadPhoto)}</button>
          <button type="button" class="soft" data-fs-act="loadFlatSketch">${escapeHtml(l.useFlat)}</button>
        </div>
        <div class="fs-lbl">${escapeHtml(l.brushLbl)}</div>
        <div class="fs-seg">
          <button type="button" class="${state.brushTool === 'pen' ? 'on' : ''}" data-fs-brush="pen">${escapeHtml(l.brushLbl)}</button>
          <button type="button" class="${state.brushTool === 'eraser' ? 'on' : ''}" data-fs-brush="eraser">${escapeHtml(l.eraseLbl)}</button>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.sizeLbl)}: ${state.brushSize}px</label><input id="fsBrushSize" type="range" min="1" max="26" value="${state.brushSize}"></div>
          <div class="fs-field"><label>${escapeHtml(l.inkLbl)}</label><input id="fsBrushCol" type="color" value="${escapeHtml(state.brushColor)}"></div>
        </div>
        <label class="fs-check"><input id="fsMirror" type="checkbox" ${state.mirror ? 'checked' : ''}> ${escapeHtml(l.mirrorLbl)}</label>
        <div class="fs-actions">
          <button type="button" class="soft" data-fs-act="sketchUndo">${escapeHtml(l.undo)}</button>
          <button type="button" class="soft" data-fs-act="sketchClear">${escapeHtml(l.clear)}</button>
        </div>
        <hr class="fs-hr">
        <div class="fs-lbl">${escapeHtml(l.edgeLbl)}</div>
        <div class="fs-field"><label>${escapeHtml(l.threshLbl)}: ${state.edgeThresh}</label><input id="fsEdgeThresh" type="range" min="12" max="180" value="${state.edgeThresh}"></div>
        <div class="fs-field"><label>${escapeHtml(l.contrastLbl)}: ${state.edgeContrast.toFixed(2)}</label><input id="fsEdgeContrast" type="range" min="0.5" max="2.6" step="0.05" value="${state.edgeContrast}"></div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.inkLbl)}</label><input id="fsEdgeInk" type="color" value="${escapeHtml(state.edgeInk)}"></div>
          <div class="fs-field fs-check-wrap"><label><input id="fsEdgeInvert" type="checkbox" ${state.edgeInvert ? 'checked' : ''}> ${escapeHtml(l.invertLbl)}</label></div>
        </div>
        <div class="fs-actions">
          <button type="button" class="primary" data-fs-act="extractLines">${escapeHtml(l.applyEdge)}</button>
          <button type="button" class="soft" data-fs-act="restoreSketch">${escapeHtml(l.showOrig)}</button>
        </div>
      </div>
      <div class="fs-card fs-stage">
        <div class="fs-stage-head">
          <strong>${escapeHtml(l.tabs.sketch)}</strong>
          <div class="fs-actions">
            <button type="button" class="soft" data-fs-act="sendSketchCw">→ ${escapeHtml(l.tabs.colorway)}</button>
            <button type="button" class="soft" data-fs-act="dlSketchPng">${escapeHtml(l.dlPng)}</button>
            <button type="button" class="primary" data-fs-act="saveSketch">${escapeHtml(l.saveCol)}</button>
          </div>
        </div>
        <div class="fs-canvas-wrap"><canvas id="fsSketchCanvas" width="760" height="540"></canvas></div>
      </div>
    </div>`;
  }

  function renderColorway(l) {
    return `<div class="fs-grid">
      <div class="fs-card">
        <div class="fs-actions">
          <button type="button" class="primary" data-fs-act="uploadCw">${escapeHtml(l.uploadPhoto)}</button>
          <button type="button" class="soft" data-fs-act="loadFlatCw">${escapeHtml(l.useFlat)}</button>
        </div>
        <div class="fs-actions">
          <button type="button" class="soft ${state.cwPicking ? 'on' : ''}" data-fs-act="cwPick">${escapeHtml(l.sampleBtn)}</button>
          <button type="button" class="soft" data-fs-act="cwReset">${escapeHtml(l.resetBtn)}</button>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.targetLbl)}</label><input id="fsCwTarget" type="color" value="${escapeHtml(state.cwTarget)}"></div>
          <div class="fs-field"><label>${escapeHtml(l.newColLbl)}</label><input id="fsCwNew" type="color" value="${escapeHtml(state.cwNew)}"></div>
        </div>
        <div class="fs-field"><label>${escapeHtml(l.tolLbl)}: ${state.cwTol}</label><input id="fsCwTol" type="range" min="6" max="150" value="${state.cwTol}"></div>
        <div class="fs-field"><label>${escapeHtml(l.softLbl)}: ${state.cwSoft}</label><input id="fsCwSoft" type="range" min="2" max="90" value="${state.cwSoft}"></div>
        <div class="fs-field"><label>${escapeHtml(l.strLbl)}: ${Math.round(state.cwStrength * 100)}%</label><input id="fsCwStr" type="range" min="0" max="1" step="0.02" value="${state.cwStrength}"></div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.satLbl)}: ${Math.round(state.cwSat * 100)}%</label><input id="fsCwSat" type="range" min="-0.5" max="0.5" step="0.02" value="${state.cwSat}"></div>
          <div class="fs-field"><label>${escapeHtml(l.lightLbl)}: ${Math.round(state.cwLight * 100)}%</label><input id="fsCwLight" type="range" min="-0.35" max="0.35" step="0.02" value="${state.cwLight}"></div>
        </div>
        <hr class="fs-hr">
        <div class="fs-lbl">${escapeHtml(l.overlayLbl)}</div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.fabricLbl)}</label>
            <select id="fsCwOv">${['none', 'linen', 'denim', 'stripe', 'plaid', 'batik', 'knit', 'silk', 'polka'].map(k => `<option value="${k}" ${state.cwOverlay === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
          </div>
          <div class="fs-field"><label>${escapeHtml(l.mainColor)}</label><input id="fsCwOvCol" type="color" value="${escapeHtml(state.cwOverlayColor)}"></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.scaleLbl)}: ${state.cwOverlayScale}px</label><input id="fsCwOvScale" type="range" min="20" max="120" value="${state.cwOverlayScale}"></div>
          <div class="fs-field"><label>${escapeHtml(l.opacityLbl)}: ${Math.round(state.cwOverlayOpacity * 100)}%</label><input id="fsCwOvOp" type="range" min="0.05" max="0.85" step="0.05" value="${state.cwOverlayOpacity}"></div>
        </div>
        <div class="fs-actions">
          <button type="button" class="primary" data-fs-act="cwSheet4">${escapeHtml(l.sheet4Btn)}</button>
        </div>
      </div>
      <div class="fs-card fs-stage">
        <div class="fs-stage-head">
          <strong>${escapeHtml(l.tabs.colorway)}</strong>
          <div class="fs-actions">
            <button type="button" class="soft" data-fs-act="sendCwTryon">→ ${escapeHtml(l.tabs.tryon)}</button>
            <button type="button" class="soft" data-fs-act="dlCwPng">${escapeHtml(l.dlPng)}</button>
            <button type="button" class="primary" data-fs-act="saveCw">${escapeHtml(l.saveCol)}</button>
          </div>
        </div>
        <div class="fs-canvas-wrap"><canvas id="fsCwCanvas" width="760" height="500"></canvas></div>
        ${state.cwSheetUrl ? `<div class="fs-sheet-wrap"><img src="${state.cwSheetUrl}" alt="Colorway 4-Up"><button type="button" class="soft" data-fs-act="dlCwSheet">${escapeHtml(l.dlPng)} (4-Up)</button></div>` : ''}
      </div>
    </div>`;
  }

  function renderMotif(l) {
    return `<div class="fs-grid">
      <div class="fs-card">
        <div class="fs-lbl">${escapeHtml(l.motifStyle)}</div>
        <div class="fs-chip-grid">${Object.keys(l.styles).map(k => `<button type="button" class="${state.motifStyle === k ? 'on' : ''}" data-fs-motif="${k}">${escapeHtml(l.styles[k])}</button>`).join('')}</div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.repeatLbl)}</label>
            <select id="fsMotifRep"><option value="straight" ${state.motifRepeat === 'straight' ? 'selected' : ''}>Straight</option><option value="halfdrop" ${state.motifRepeat === 'halfdrop' ? 'selected' : ''}>Half-Drop</option><option value="mirror" ${state.motifRepeat === 'mirror' ? 'selected' : ''}>Mirror</option></select>
          </div>
          <div class="fs-field"><label>${escapeHtml(l.densityLbl)}: ${state.motifDensity}</label><input id="fsMotifDens" type="range" min="2" max="10" value="${state.motifDensity}"></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.rotLbl)}: ${state.motifRot}°</label><input id="fsMotifRot" type="range" min="-180" max="180" step="5" value="${state.motifRot}"></div>
          <div class="fs-field"><label>${escapeHtml(l.lineLbl)}: ${state.motifLine}</label><input id="fsMotifLine" type="range" min="0.5" max="6" step="0.1" value="${state.motifLine}"></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>Base</label><input id="fsMotifBase" type="color" value="${escapeHtml(state.motifBase)}"></div>
          <div class="fs-field"><label>Color 1</label><input id="fsMotifC1" type="color" value="${escapeHtml(state.motifC1)}"></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>Color 2</label><input id="fsMotifC2" type="color" value="${escapeHtml(state.motifC2)}"></div>
          <div class="fs-field"><label>Color 3</label><input id="fsMotifC3" type="color" value="${escapeHtml(state.motifC3)}"></div>
        </div>
        <label class="fs-check"><input id="fsMotifWeave" type="checkbox" ${state.motifWeave ? 'checked' : ''}> ${escapeHtml(l.weaveLbl)}</label>
      </div>
      <div class="fs-card fs-stage">
        <div class="fs-stage-head">
          <strong>${escapeHtml(l.styles[state.motifStyle])} · 3×3 Seamless</strong>
          <div class="fs-actions">
            <button type="button" class="soft" data-fs-act="dlMotifTile">${escapeHtml(l.dlTile)}</button>
            <button type="button" class="primary" data-fs-act="saveMotif">${escapeHtml(l.saveCol)}</button>
          </div>
        </div>
        <div class="fs-canvas-wrap"><canvas id="fsMotifCanvas" width="600" height="600"></canvas></div>
      </div>
    </div>`;
  }

  function renderTryon(l) {
    return `<div class="fs-grid">
      <div class="fs-card">
        <div class="fs-lbl">${escapeHtml(l.modelLbl)}</div>
        <div class="fs-seg">${['female', 'male', 'child'].map(m => `<button type="button" class="${state.tryonModel === m && !state.tryonModelUrl ? 'on' : ''}" data-fs-model="${m}">${escapeHtml(l.models[m])}</button>`).join('')}</div>
        <div class="fs-actions">
          <button type="button" class="soft" data-fs-act="uploadModel">${escapeHtml(l.uploadModel)}</button>
          <button type="button" class="soft" data-fs-act="uploadGarment">${escapeHtml(l.uploadGarment)}</button>
          <button type="button" class="soft" data-fs-act="loadFlatTryon">${escapeHtml(l.useFlat)}</button>
        </div>
        <hr class="fs-hr">
        <div class="fs-lbl">${escapeHtml(l.garmentLayer)}</div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.posX)}: ${state.tryonX}px</label><input id="fsToX" type="range" min="-220" max="220" value="${state.tryonX}"></div>
          <div class="fs-field"><label>${escapeHtml(l.posY)}: ${state.tryonY}px</label><input id="fsToY" type="range" min="-220" max="220" value="${state.tryonY}"></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.scaleLbl)}: ${Math.round(state.tryonScale * 100)}%</label><input id="fsToScale" type="range" min="0.25" max="2.0" step="0.02" value="${state.tryonScale}"></div>
          <div class="fs-field"><label>${escapeHtml(l.rotLbl)}: ${state.tryonRot}°</label><input id="fsToRot" type="range" min="-45" max="45" value="${state.tryonRot}"></div>
        </div>
        <div class="fs-row-2">
          <div class="fs-field"><label>${escapeHtml(l.opacityLbl)}: ${Math.round(state.tryonOpacity * 100)}%</label><input id="fsToOp" type="range" min="0.1" max="1" step="0.02" value="${state.tryonOpacity}"></div>
          <div class="fs-field"><label>${escapeHtml(l.blendLbl)}</label>
            <select id="fsToBlend"><option value="source-over" ${state.tryonBlend === 'source-over' ? 'selected' : ''}>Normal</option><option value="multiply" ${state.tryonBlend === 'multiply' ? 'selected' : ''}>Multiply</option><option value="overlay" ${state.tryonBlend === 'overlay' ? 'selected' : ''}>Overlay</option><option value="soft-light" ${state.tryonBlend === 'soft-light' ? 'selected' : ''}>Soft Light</option></select>
          </div>
        </div>
        <div class="fs-field"><label>${escapeHtml(l.beforeAfter)}: ${state.tryonSplit}%</label><input id="fsToSplit" type="range" min="0" max="100" value="${state.tryonSplit}"></div>
        <div class="fs-actions">
          <button type="button" class="soft ${state.tryonFlip ? 'on' : ''}" data-fs-act="toFlip">${escapeHtml(l.flipBtn)}</button>
          <button type="button" class="soft" data-fs-act="toReset">${escapeHtml(l.resetBtn)}</button>
        </div>
      </div>
      <div class="fs-card fs-stage">
        <div class="fs-stage-head">
          <strong>${escapeHtml(l.tabs.tryon)}</strong>
          <div class="fs-actions">
            <button type="button" class="soft" data-fs-act="send3d">${escapeHtml(l.send3d)}</button>
            <button type="button" class="soft" data-fs-act="dlTryonPng">${escapeHtml(l.dlPng)}</button>
            <button type="button" class="primary" data-fs-act="saveTryon">${escapeHtml(l.saveCol)}</button>
          </div>
        </div>
        <div class="fs-canvas-wrap"><canvas id="fsTryonCanvas" width="560" height="620"></canvas></div>
      </div>
    </div>`;
  }

  function renderGallery(l) {
    const filtered = state.galleryFilter === 'all' ? state.gallery : state.gallery.filter(i => i.kind === state.galleryFilter);
    const filters = ['all', 'concept', 'sketch', 'colorway', 'motif', 'tryon'];
    return `<div class="fs-card">
      <div class="fs-stage-head">
        <strong>${escapeHtml(l.tabs.gallery)} (${filtered.length})</strong>
        <div class="fs-seg">${filters.map(f => `<button type="button" class="${state.galleryFilter === f ? 'on' : ''}" data-fs-gfilter="${f}">${escapeHtml(f === 'all' ? l.all : l.tabs[f])}</button>`).join('')}</div>
      </div>
      ${filtered.length
        ? `<div class="fs-gallery">${filtered.map(it => `<div class="fs-gal-card"><img src="${escapeHtml(it.dataUrl)}" alt="${escapeHtml(it.title)}"><div class="fs-gal-foot"><div><b>${escapeHtml(it.title)}</b><small>${escapeHtml(it.at)}</small></div><div class="fs-actions"><button type="button" class="soft" data-fs-gdl="${escapeHtml(it.id)}">${escapeHtml(l.download)}</button><button type="button" class="soft" data-fs-gdel="${escapeHtml(it.id)}">${escapeHtml(l.delete)}</button></div></div></div>`).join('')}</div>`
        : `<div class="fs-empty">${escapeHtml(l.emptyGallery)}</div>`}
    </div>`;
  }

  function drawSketchInit() {
    const cv = root.querySelector('#fsSketchCanvas');
    if (!cv) return;
    const g = cv.getContext('2d');
    if (state.sketchDataUrl) {
      const img = new Image();
      img.onload = () => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, cv.width, cv.height);
        const sc = Math.min(cv.width / img.width, cv.height / img.height);
        const dw = img.width * sc, dh = img.height * sc;
        g.drawImage(img, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
      };
      img.src = state.sketchDataUrl;
    } else {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, cv.width, cv.height);
      if (state.mirror) {
        g.strokeStyle = 'rgba(148,163,184,0.35)';
        g.setLineDash([6, 6]);
        g.beginPath(); g.moveTo(cv.width / 2, 0); g.lineTo(cv.width / 2, cv.height); g.stroke();
        g.setLineDash([]);
      }
    }

    let drawing = false;
    let lastX = 0, lastY = 0;
    const getPos = e => {
      const r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)];
    };
    const strokeSeg = (x0, y0, x1, y1) => {
      g.strokeStyle = state.brushTool === 'eraser' ? '#ffffff' : state.brushColor;
      g.lineWidth = state.brushTool === 'eraser' ? state.brushSize * 2.5 : state.brushSize;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      if (state.mirror) {
        g.beginPath(); g.moveTo(cv.width - x0, y0); g.lineTo(cv.width - x1, y1); g.stroke();
      }
    };
    cv.onpointerdown = e => {
      sketchBackup = null;
      sketchExtracted = false;
      state.sketchUndo.push(cv.toDataURL('image/png'));
      if (state.sketchUndo.length > 15) state.sketchUndo.shift();
      drawing = true;
      [lastX, lastY] = getPos(e);
      cv.setPointerCapture(e.pointerId);
      strokeSeg(lastX, lastY, lastX + 0.1, lastY + 0.1);
    };
    cv.onpointermove = e => {
      if (!drawing) return;
      const [x, y] = getPos(e);
      strokeSeg(lastX, lastY, x, y);
      lastX = x; lastY = y;
    };
    cv.onpointerup = () => {
      if (!drawing) return;
      drawing = false;
      state.sketchDataUrl = cv.toDataURL('image/png');
    };
  }

  function redrawColorway() {
    const cv = root.querySelector('#fsCwCanvas');
    if (!cv) return;
    const g = cv.getContext('2d');
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, cv.width, cv.height);
    if (!cwImg) return;
    const sc = Math.min(cv.width / cwImg.width, cv.height / cwImg.height);
    const dw = Math.round(cwImg.width * sc), dh = Math.round(cwImg.height * sc);
    const ox = Math.round((cv.width - dw) / 2), oy = Math.round((cv.height - dh) / 2);
    g.drawImage(cwImg, ox, oy, dw, dh);
    const imgData = g.getImageData(ox, oy, dw, dh);
    const recolored = recolorImageData(imgData.data, state.cwTarget, state.cwNew, {
      tolerance: state.cwTol,
      softness: state.cwSoft,
      strength: state.cwStrength,
      satDelta: state.cwSat,
      lightDelta: state.cwLight
    });
    g.putImageData(new ImageData(recolored, dw, dh), ox, oy);
    if (state.cwOverlay !== 'none') {
      g.save();
      g.globalAlpha = state.cwOverlayOpacity;
      g.globalCompositeOperation = 'multiply';
      g.beginPath(); g.rect(ox, oy, dw, dh); g.clip();
      drawFabricTexture(g, cv.width, cv.height, state.cwOverlay, state.cwOverlayScale, state.cwOverlayColor);
      g.restore();
    }
    cv.onclick = e => {
      if (!state.cwPicking) return;
      const r = cv.getBoundingClientRect();
      const px = Math.round((e.clientX - r.left) * (cv.width / r.width));
      const py = Math.round((e.clientY - r.top) * (cv.height / r.height));
      const raw = document.createElement('canvas');
      raw.width = cv.width; raw.height = cv.height;
      const rg = raw.getContext('2d');
      rg.drawImage(cwImg, ox, oy, dw, dh);
      const d = rg.getImageData(clamp(px, 0, cv.width - 1), clamp(py, 0, cv.height - 1), 1, 1).data;
      state.cwTarget = rgbToHex(d[0], d[1], d[2]);
      state.cwPicking = false;
      render();
    };
  }

  function ensureCwImage() {
    if (cwImg && state.cwSourceUrl) { redrawColorway(); return; }
    if (state.cwSourceUrl) {
      const img = new Image();
      img.onload = () => { cwImg = img; redrawColorway(); };
      img.src = state.cwSourceUrl;
      return;
    }
    svgToDataUrl(currentFlatSvg('#f8fafc'), 760, 490, '#f8fafc').then(url => {
      state.cwSourceUrl = url;
      const img = new Image();
      img.onload = () => { cwImg = img; redrawColorway(); };
      img.src = url;
    }).catch(() => {});
  }

  function redrawMotif() {
    const cv = root.querySelector('#fsMotifCanvas');
    if (!cv) return;
    const g = cv.getContext('2d');
    const tile = document.createElement('canvas');
    tile.width = 200; tile.height = 200;
    drawSeamlessMotif(tile.getContext('2d'), 200, {
      style: state.motifStyle,
      repeat: state.motifRepeat,
      density: state.motifDensity,
      rotation: state.motifRot,
      lineWidth: state.motifLine,
      weaveGrain: state.motifWeave,
      base: state.motifBase,
      c1: state.motifC1,
      c2: state.motifC2,
      c3: state.motifC3
    });
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) {
        g.drawImage(tile, x * 200, y * 200);
      }
    }
  }

  function redrawTryon() {
    const cv = root.querySelector('#fsTryonCanvas');
    if (!cv) return;
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    const drawBase = () => {
      if (tryonModelImg) {
        g.fillStyle = '#e2e8f0';
        g.fillRect(0, 0, w, h);
        const sc = Math.max(w / tryonModelImg.width, h / tryonModelImg.height);
        const dw = tryonModelImg.width * sc, dh = tryonModelImg.height * sc;
        g.drawImage(tryonModelImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
      } else {
        drawMannequinBackdrop(g, w, h, state.tryonModel);
      }
    };
    drawBase();
    if (!tryonGarmentImg) return;
    const splitX = Math.round((w * state.tryonSplit) / 100);
    g.save();
    g.beginPath(); g.rect(0, 0, splitX, h); g.clip();
    g.translate(w / 2 + state.tryonX, h / 2 + state.tryonY);
    g.rotate((state.tryonRot * Math.PI) / 180);
    g.scale((state.tryonFlip ? -1 : 1) * state.tryonScale, state.tryonScale);
    g.globalAlpha = state.tryonOpacity;
    g.globalCompositeOperation = state.tryonBlend;
    const gw = 340, gh = gw * (tryonGarmentImg.height / Math.max(1, tryonGarmentImg.width));
    g.drawImage(tryonGarmentImg, -gw / 2, -gh / 2, gw, gh);
    g.restore();

    if (state.tryonSplit > 0 && state.tryonSplit < 100) {
      g.strokeStyle = '#0f172a';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(splitX, 0); g.lineTo(splitX, h); g.stroke();
    }
  }

  function ensureTryonGarment() {
    if (tryonGarmentImg && state.tryonGarmentUrl) { redrawTryon(); return; }
    if (state.tryonGarmentUrl) {
      const img = new Image();
      img.onload = () => { tryonGarmentImg = img; redrawTryon(); };
      img.src = state.tryonGarmentUrl;
      return;
    }
    // Crop front view only from flat SVG for try-on
    const frontSvg = renderFlatSvg({
      category: state.category,
      color: state.color,
      trimColor: state.trimColor,
      neck: state.neck,
      sleeve: state.sleeve,
      hem: state.hem,
      buttons: state.buttons,
      darts: state.darts,
      fabric: state.fabric,
      bgColor: 'transparent'
    }).replace('viewBox="0 0 560 360" width="560" height="360"', 'viewBox="35 28 230 315" width="460" height="630"');
    svgToDataUrl(frontSvg, 460, 630, '').then(url => {
      state.tryonGarmentUrl = url;
      const img = new Image();
      img.onload = () => { tryonGarmentImg = img; redrawTryon(); };
      img.src = url;
    }).catch(() => {});
  }

  function render() {
    const l = t();
    const tabs = ['concept', 'sketch', 'colorway', 'motif', 'tryon', 'gallery'];
    let body = '';
    if (state.tab === 'concept') body = renderConcept(l);
    else if (state.tab === 'sketch') body = renderSketch(l);
    else if (state.tab === 'colorway') body = renderColorway(l);
    else if (state.tab === 'motif') body = renderMotif(l);
    else if (state.tab === 'tryon') body = renderTryon(l);
    else body = renderGallery(l);

    root.innerHTML = `<div class="fs-wrap">
      <div class="fs-head">
        <h1>${escapeHtml(l.title)}</h1>
        <div class="fs-tabs" role="tablist">${tabs.map(k => `<button type="button" role="tab" aria-selected="${state.tab === k}" class="fs-tab ${state.tab === k ? 'on' : ''}" data-fs-tab="${k}">${escapeHtml(l.tabs[k])}</button>`).join('')}</div>
      </div>
      ${state.msg ? `<div class="fs-toast-inline">${escapeHtml(state.msg)}</div>` : ''}
      ${body}
      <input type="file" id="fsFileInput" accept="image/png,image/jpeg,image/webp" hidden>
    </div>`;

    if (state.tab === 'sketch') drawSketchInit();
    if (state.tab === 'colorway') ensureCwImage();
    if (state.tab === 'motif') redrawMotif();
    if (state.tab === 'tryon') {
      if (state.tryonModelUrl && !tryonModelImg) {
        const img = new Image();
        img.onload = () => { tryonModelImg = img; ensureTryonGarment(); };
        img.src = state.tryonModelUrl;
      } else {
        ensureTryonGarment();
      }
    }
  }

  let pendingUploadTarget = '';
  function triggerUpload(target) {
    pendingUploadTarget = target;
    const inp = root.querySelector('#fsFileInput');
    if (inp) { inp.value = ''; inp.click(); }
  }

  root.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'fsFileInput') {
      const f = e.target.files?.[0];
      if (!f || f.size > 10 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return;
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        if (pendingUploadTarget === 'sketch') {
          sketchBackup = null; sketchExtracted = false;
          state.sketchDataUrl = url;
          render();
        } else if (pendingUploadTarget === 'colorway') {
          state.cwSourceUrl = url; cwImg = null; state.cwSheetUrl = null;
          render();
        } else if (pendingUploadTarget === 'model') {
          state.tryonModelUrl = url; tryonModelImg = null;
          render();
        } else if (pendingUploadTarget === 'garment') {
          state.tryonGarmentUrl = url; tryonGarmentImg = null;
          render();
        }
      };
      reader.readAsDataURL(f);
      return;
    }
    if (id === 'fsCat') {
      const preset = STUDIO_CATEGORIES.find(c => c.id === e.target.value);
      state.category = e.target.value;
      if (preset) {
        state.fabric = preset.fab;
        state.neck = preset.neck;
        state.sleeve = preset.sleeve;
        state.hem = preset.hem;
        state.buttons = preset.buttons;
        state.darts = preset.darts;
      }
      render(); return;
    }
    if (id === 'fsFab') { state.fabric = e.target.value; render(); return; }
    if (id === 'fsNeck') { state.neck = e.target.value; render(); return; }
    if (id === 'fsSleeve') { state.sleeve = e.target.value; render(); return; }
    if (id === 'fsHem') { state.hem = e.target.value; render(); return; }
    if (id === 'fsDarts') { state.darts = e.target.checked; render(); return; }
    if (id === 'fsMirror') { state.mirror = e.target.checked; render(); return; }
    if (id === 'fsEdgeInvert') { state.edgeInvert = e.target.checked; return; }
    if (id === 'fsCwOv') { state.cwOverlay = e.target.value; redrawColorway(); return; }
    if (id === 'fsMotifRep') { state.motifRepeat = e.target.value; redrawMotif(); return; }
    if (id === 'fsMotifWeave') { state.motifWeave = e.target.checked; redrawMotif(); return; }
    if (id === 'fsToBlend') { state.tryonBlend = e.target.value; redrawTryon(); return; }
  });

  root.addEventListener('input', e => {
    const id = e.target.id, v = e.target.value;
    if (id === 'fsBrief') { state.brief = v; return; }
    if (id === 'fsSeason') { state.season = v; return; }
    if (id === 'fsBtns') { state.buttons = clamp(v, 0, 9) | 0; render(); return; }
    if (id === 'fsColor') { state.color = v; render(); return; }
    if (id === 'fsTrim') { state.trimColor = v; render(); return; }
    if (id === 'fsBrushSize') { state.brushSize = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().sizeLbl + ': ' + v + 'px'; return; }
    if (id === 'fsBrushCol') { state.brushColor = v; return; }
    if (id === 'fsEdgeThresh') { state.edgeThresh = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().threshLbl + ': ' + v; return; }
    if (id === 'fsEdgeContrast') { state.edgeContrast = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().contrastLbl + ': ' + Number(v).toFixed(2); return; }
    if (id === 'fsEdgeInk') { state.edgeInk = v; return; }
    if (id === 'fsCwTarget') { state.cwTarget = v; redrawColorway(); return; }
    if (id === 'fsCwNew') { state.cwNew = v; redrawColorway(); return; }
    if (id === 'fsCwTol') { state.cwTol = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().tolLbl + ': ' + v; redrawColorway(); return; }
    if (id === 'fsCwSoft') { state.cwSoft = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().softLbl + ': ' + v; redrawColorway(); return; }
    if (id === 'fsCwStr') { state.cwStrength = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().strLbl + ': ' + Math.round(v * 100) + '%'; redrawColorway(); return; }
    if (id === 'fsCwSat') { state.cwSat = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().satLbl + ': ' + Math.round(v * 100) + '%'; redrawColorway(); return; }
    if (id === 'fsCwLight') { state.cwLight = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().lightLbl + ': ' + Math.round(v * 100) + '%'; redrawColorway(); return; }
    if (id === 'fsCwOvCol') { state.cwOverlayColor = v; redrawColorway(); return; }
    if (id === 'fsCwOvScale') { state.cwOverlayScale = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().scaleLbl + ': ' + v + 'px'; redrawColorway(); return; }
    if (id === 'fsCwOvOp') { state.cwOverlayOpacity = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().opacityLbl + ': ' + Math.round(v * 100) + '%'; redrawColorway(); return; }
    if (id === 'fsMotifDens') { state.motifDensity = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().densityLbl + ': ' + v; redrawMotif(); return; }
    if (id === 'fsMotifRot') { state.motifRot = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().rotLbl + ': ' + v + '°'; redrawMotif(); return; }
    if (id === 'fsMotifLine') { state.motifLine = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().lineLbl + ': ' + v; redrawMotif(); return; }
    if (id === 'fsMotifBase') { state.motifBase = v; redrawMotif(); return; }
    if (id === 'fsMotifC1') { state.motifC1 = v; redrawMotif(); return; }
    if (id === 'fsMotifC2') { state.motifC2 = v; redrawMotif(); return; }
    if (id === 'fsMotifC3') { state.motifC3 = v; redrawMotif(); return; }
    if (id === 'fsToX') { state.tryonX = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().posX + ': ' + v + 'px'; redrawTryon(); return; }
    if (id === 'fsToY') { state.tryonY = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().posY + ': ' + v + 'px'; redrawTryon(); return; }
    if (id === 'fsToScale') { state.tryonScale = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().scaleLbl + ': ' + Math.round(v * 100) + '%'; redrawTryon(); return; }
    if (id === 'fsToRot') { state.tryonRot = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().rotLbl + ': ' + v + '°'; redrawTryon(); return; }
    if (id === 'fsToOp') { state.tryonOpacity = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().opacityLbl + ': ' + Math.round(v * 100) + '%'; redrawTryon(); return; }
    if (id === 'fsToSplit') { state.tryonSplit = Number(v); const lbl = e.target.previousElementSibling; if (lbl) lbl.textContent = t().beforeAfter + ': ' + v + '%'; redrawTryon(); return; }
  });

  root.addEventListener('click', async e => {
    const el = e.target.closest('button');
    if (!el) return;
    state.msg = '';

    if (el.dataset.fsTab) { state.tab = el.dataset.fsTab; render(); return; }
    if (el.dataset.fsPal) {
      const p = STUDIO_PALETTES.find(x => x.id === el.dataset.fsPal);
      if (p) { state.paletteId = p.id; state.color = p.colors[0]; state.trimColor = p.colors[1]; render(); }
      return;
    }
    if (el.dataset.fsCol) { state.color = el.dataset.fsCol; render(); return; }
    if (el.dataset.fsBrush) { state.brushTool = el.dataset.fsBrush; render(); return; }
    if (el.dataset.fsMotif) { state.motifStyle = el.dataset.fsMotif; render(); return; }
    if (el.dataset.fsModel) { state.tryonModel = el.dataset.fsModel; state.tryonModelUrl = null; tryonModelImg = null; render(); return; }
    if (el.dataset.fsGfilter) { state.galleryFilter = el.dataset.fsGfilter; render(); return; }
    if (el.dataset.fsGdel) {
      state.gallery = state.gallery.filter(i => i.id !== el.dataset.fsGdel);
      saveCollection(state.gallery);
      render();
      return;
    }
    if (el.dataset.fsGdl) {
      const item = state.gallery.find(i => i.id === el.dataset.fsGdl);
      if (item) downloadDataUrl(`${item.kind}-${item.id}.png`, item.dataUrl);
      return;
    }

    const act = el.dataset.fsAct;
    if (!act) return;

    if (act === 'send3d') {
      const preset = STUDIO_CATEGORIES.find(c => c.id === state.category);
      ctx.sendTo3D?.({
        silhouette: preset?.sil3d || 'auto',
        fabric: ['cotton', 'linen', 'silk', 'denim', 'batik', 'stripe', 'plaid'].includes(state.fabric) ? state.fabric : 'cotton',
        color: state.color
      });
      return;
    }
    if (act === 'dlFlatSvg') { downloadText(`flat-${state.category}.svg`, currentFlatSvg('#ffffff'), 'image/svg+xml'); return; }
    if (act === 'dlFlatPng') {
      const url = await svgToDataUrl(currentFlatSvg('#f8fafc'), 1120, 720, '#f8fafc');
      downloadDataUrl(`flat-${state.category}.png`, url);
      return;
    }
    if (act === 'saveFlat') {
      const url = await svgToDataUrl(currentFlatSvg('#f8fafc'), 840, 540, '#f8fafc');
      pushCollection('concept', state.spec?.title || `${t().catNames[state.category]} · ${state.season}`, url);
      return;
    }
    if (act === 'genSpec') {
      if (!state.brief.trim()) {
        state.specError = t().briefPh;
        render();
        return;
      }
      state.specBusy = true;
      state.specError = '';
      render();
      try {
        const res = await fetch('/api/studio/concept-sheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brief: state.brief,
            category: state.category,
            fabric: state.fabric,
            season: state.season,
            language: getLang()
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.spec) {
          state.specError = data?.error || t().noSpec;
        } else {
          state.spec = data.spec;
          if (data.spec.colorway?.[0]?.hex) state.color = data.spec.colorway[0].hex;
          if (data.spec.colorway?.[1]?.hex) state.trimColor = data.spec.colorway[1].hex;
        }
      } catch {
        state.specError = t().noSpec;
      } finally {
        state.specBusy = false;
        render();
      }
      return;
    }
    if (act === 'uploadSketch') { triggerUpload('sketch'); return; }
    if (act === 'loadFlatSketch') {
      sketchBackup = null; sketchExtracted = false;
      state.sketchDataUrl = await svgToDataUrl(currentFlatSvg('#ffffff'), 760, 540, '#ffffff');
      render(); return;
    }
    if (act === 'sketchUndo') {
      const prev = state.sketchUndo.pop();
      if (prev) { state.sketchDataUrl = prev; render(); }
      return;
    }
    if (act === 'sketchClear') {
      sketchBackup = null; sketchExtracted = false; state.sketchDataUrl = null;
      render(); return;
    }
    if (act === 'extractLines') {
      const cv = root.querySelector('#fsSketchCanvas');
      if (!cv) return;
      const g = cv.getContext('2d');
      if (!sketchExtracted) {
        sketchBackup = g.getImageData(0, 0, cv.width, cv.height);
        sketchExtracted = true;
      }
      const src = sketchBackup || g.getImageData(0, 0, cv.width, cv.height);
      const edges = extractEdgesFromImageData(src.data, cv.width, cv.height, {
        threshold: state.edgeThresh,
        contrast: state.edgeContrast,
        invert: state.edgeInvert,
        inkColor: state.edgeInk,
        bgColor: '#ffffff'
      });
      g.putImageData(new ImageData(edges, cv.width, cv.height), 0, 0);
      state.sketchDataUrl = cv.toDataURL('image/png');
      return;
    }
    if (act === 'restoreSketch') {
      const cv = root.querySelector('#fsSketchCanvas');
      if (cv && sketchBackup) {
        cv.getContext('2d').putImageData(sketchBackup, 0, 0);
        state.sketchDataUrl = cv.toDataURL('image/png');
        sketchExtracted = false;
      }
      return;
    }
    if (act === 'sendSketchCw') {
      const cv = root.querySelector('#fsSketchCanvas');
      if (cv) { state.cwSourceUrl = cv.toDataURL('image/png'); cwImg = null; state.tab = 'colorway'; render(); }
      return;
    }
    if (act === 'dlSketchPng') {
      const cv = root.querySelector('#fsSketchCanvas');
      if (cv) downloadDataUrl('sketch-lineart.png', cv.toDataURL('image/png'));
      return;
    }
    if (act === 'saveSketch') {
      const cv = root.querySelector('#fsSketchCanvas');
      if (cv) pushCollection('sketch', t().tabs.sketch, cv.toDataURL('image/png'));
      return;
    }
    if (act === 'uploadCw') { triggerUpload('colorway'); return; }
    if (act === 'loadFlatCw') {
      cwImg = null; state.cwSheetUrl = null;
      state.cwSourceUrl = await svgToDataUrl(currentFlatSvg('#f8fafc'), 760, 490, '#f8fafc');
      state.cwTarget = state.color;
      render(); return;
    }
    if (act === 'cwPick') { state.cwPicking = !state.cwPicking; render(); return; }
    if (act === 'cwReset') { state.cwTol = 48; state.cwSoft = 30; state.cwStrength = 0.92; state.cwSat = 0; state.cwLight = 0; state.cwOverlay = 'none'; state.cwSheetUrl = null; render(); return; }
    if (act === 'cwSheet4') {
      if (!cwImg) return;
      const pal = STUDIO_PALETTES.find(p => p.id === state.paletteId) || STUDIO_PALETTES[0];
      const colors = [state.cwNew, ...pal.colors].slice(0, 4);
      const sheet = document.createElement('canvas');
      sheet.width = 960; sheet.height = 680;
      const sg = sheet.getContext('2d');
      sg.fillStyle = '#ffffff'; sg.fillRect(0, 0, 960, 680);
      colors.forEach((hex, idx) => {
        const qx = (idx % 2) * 480 + 16, qy = Math.floor(idx / 2) * 340 + 16;
        const qw = 448, qh = 286;
        const off = document.createElement('canvas');
        off.width = qw; off.height = qh;
        const og = off.getContext('2d');
        og.fillStyle = '#f8fafc'; og.fillRect(0, 0, qw, qh);
        const sc = Math.min(qw / cwImg.width, qh / cwImg.height);
        const dw = Math.round(cwImg.width * sc), dh = Math.round(cwImg.height * sc);
        const ox = Math.round((qw - dw) / 2), oy = Math.round((qh - dh) / 2);
        og.drawImage(cwImg, ox, oy, dw, dh);
        const imgD = og.getImageData(ox, oy, dw, dh);
        const rec = recolorImageData(imgD.data, state.cwTarget, hex, { tolerance: state.cwTol, softness: state.cwSoft, strength: state.cwStrength, satDelta: state.cwSat, lightDelta: state.cwLight });
        og.putImageData(new ImageData(rec, dw, dh), ox, oy);
        sg.drawImage(off, qx, qy);
        sg.fillStyle = hex; sg.fillRect(qx, qy + qh + 6, 16, 16);
        sg.fillStyle = '#0f172a'; sg.font = '600 13px system-ui,sans-serif';
        sg.fillText(hex.toUpperCase(), qx + 24, qy + qh + 19);
      });
      state.cwSheetUrl = sheet.toDataURL('image/png');
      render();
      return;
    }
    if (act === 'dlCwSheet' && state.cwSheetUrl) { downloadDataUrl('colorway-sheet-4up.png', state.cwSheetUrl); return; }
    if (act === 'sendCwTryon') {
      const cv = root.querySelector('#fsCwCanvas');
      if (cv) { state.tryonGarmentUrl = cv.toDataURL('image/png'); tryonGarmentImg = null; state.tab = 'tryon'; render(); }
      return;
    }
    if (act === 'dlCwPng') {
      const cv = root.querySelector('#fsCwCanvas');
      if (cv) downloadDataUrl('colorway-swap.png', cv.toDataURL('image/png'));
      return;
    }
    if (act === 'saveCw') {
      const cv = root.querySelector('#fsCwCanvas');
      if (cv) pushCollection('colorway', `Colorway ${state.cwNew.toUpperCase()}`, cv.toDataURL('image/png'));
      return;
    }
    if (act === 'dlMotifTile') {
      const tile = document.createElement('canvas');
      tile.width = 1024; tile.height = 1024;
      drawSeamlessMotif(tile.getContext('2d'), 1024, {
        style: state.motifStyle, repeat: state.motifRepeat, density: state.motifDensity,
        rotation: state.motifRot, lineWidth: state.motifLine * 4, weaveGrain: state.motifWeave,
        base: state.motifBase, c1: state.motifC1, c2: state.motifC2, c3: state.motifC3
      });
      downloadDataUrl(`motif-${state.motifStyle}-1024.png`, tile.toDataURL('image/png'));
      return;
    }
    if (act === 'saveMotif') {
      const cv = root.querySelector('#fsMotifCanvas');
      if (cv) pushCollection('motif', `${t().styles[state.motifStyle]} Motif`, cv.toDataURL('image/png'));
      return;
    }
    if (act === 'uploadModel') { triggerUpload('model'); return; }
    if (act === 'uploadGarment') { triggerUpload('garment'); return; }
    if (act === 'loadFlatTryon') { state.tryonGarmentUrl = null; tryonGarmentImg = null; ensureTryonGarment(); return; }
    if (act === 'toFlip') { state.tryonFlip = !state.tryonFlip; render(); return; }
    if (act === 'toReset') { state.tryonX = 0; state.tryonY = -40; state.tryonScale = 0.92; state.tryonRot = 0; state.tryonOpacity = 0.96; state.tryonFlip = false; state.tryonBlend = 'source-over'; state.tryonSplit = 100; render(); return; }
    if (act === 'dlTryonPng') {
      const cv = root.querySelector('#fsTryonCanvas');
      if (cv) downloadDataUrl('virtual-tryon.png', cv.toDataURL('image/png'));
      return;
    }
    if (act === 'saveTryon') {
      const cv = root.querySelector('#fsTryonCanvas');
      if (cv) pushCollection('tryon', t().tabs.tryon, cv.toDataURL('image/png'));
      return;
    }
  });

  render();
  return { render };
}
