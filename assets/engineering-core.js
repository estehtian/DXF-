// Pure engineering modules for AI FASHION ENGINEERING 3000 integration.
// Zero browser/DOM dependencies so the exact same code runs in the app and in node:test.

export const MEASUREMENT_FIELDS = [
  { key: 'height', labelId: 'Tinggi Badan', labelEn: 'Height', labelHe: 'גובה', unit: 'cm', min: 80, max: 230, group: 'core' },
  { key: 'shoulderWidth', labelId: 'Lebar Bahu', labelEn: 'Shoulder Width', labelHe: 'רוחב כתפיים', unit: 'cm', min: 22, max: 68, group: 'upper' },
  { key: 'chest', labelId: 'Lingkar Dada (Chest)', labelEn: 'Chest Circumference', labelHe: 'היקף חזה', unit: 'cm', min: 48, max: 165, group: 'upper' },
  { key: 'bust', labelId: 'Lingkar Bust', labelEn: 'Bust Circumference', labelHe: 'היקף חזה עליון', unit: 'cm', min: 48, max: 165, group: 'upper' },
  { key: 'waist', labelId: 'Lingkar Pinggang', labelEn: 'Waist Circumference', labelHe: 'היקף מותניים', unit: 'cm', min: 40, max: 160, group: 'core' },
  { key: 'hip', labelId: 'Lingkar Pinggul', labelEn: 'Hip Circumference', labelHe: 'היקף ירכיים', unit: 'cm', min: 50, max: 180, group: 'lower' },
  { key: 'armLength', labelId: 'Panjang Lengan (Arm)', labelEn: 'Arm Length', labelHe: 'אורך זרוע', unit: 'cm', min: 28, max: 85, group: 'upper' },
  { key: 'sleeveLength', labelId: 'Panjang Lengan Baju', labelEn: 'Sleeve Length', labelHe: 'אורך שרוול', unit: 'cm', min: 15, max: 85, group: 'upper' },
  { key: 'neck', labelId: 'Lingkar Leher', labelEn: 'Neck Circumference', labelHe: 'היקף צוואר', unit: 'cm', min: 22, max: 58, group: 'upper' },
  { key: 'inseam', labelId: 'Panjang Dalam Kaki', labelEn: 'Inseam', labelHe: 'אורך רגל פנימי', unit: 'cm', min: 30, max: 110, group: 'lower' },
  { key: 'outseam', labelId: 'Panjang Luar Kaki', labelEn: 'Outseam', labelHe: 'אורך רגל חיצוני', unit: 'cm', min: 45, max: 135, group: 'lower' },
  { key: 'thigh', labelId: 'Lingkar Paha', labelEn: 'Thigh Circumference', labelHe: 'היקף ירך עליונה', unit: 'cm', min: 28, max: 98, group: 'lower' },
  { key: 'knee', labelId: 'Lingkar Lutut', labelEn: 'Knee Circumference', labelHe: 'היקף ברך', unit: 'cm', min: 20, max: 65, group: 'lower' },
  { key: 'ankle', labelId: 'Lingkar Pergelangan Kaki', labelEn: 'Ankle Circumference', labelHe: 'היקף קרסול', unit: 'cm', min: 13, max: 40, group: 'lower' },
  { key: 'footLength', labelId: 'Panjang Telapak Kaki', labelEn: 'Foot Length', labelHe: 'אורך כף רגל', unit: 'cm', min: 12, max: 36, group: 'lower' }
];

// Never invent missing measurements: blank or invalid inputs stay null.
export function sanitizeMeasurements(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const f of MEASUREMENT_FIELDS) {
    const raw = src[f.key];
    if (raw === '' || raw === null || raw === undefined) {
      out[f.key] = null;
      continue;
    }
    const n = Number(raw);
    out[f.key] = Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
  }
  return out;
}

export function validateMeasurements(m = {}) {
  const src = m && typeof m === 'object' ? m : {};
  const issues = [];
  const nums = {};
  let filled = 0;
  for (const f of MEASUREMENT_FIELDS) {
    const val = src[f.key];
    if (val === null || val === undefined || val === '') continue;
    filled++;
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) {
      issues.push({ field: f.key, severity: 'error', msgId: `${f.labelId} tidak valid`, msgEn: `${f.labelEn} is invalid`, msgHe: `${f.labelHe} אינו תקין` });
      continue;
    }
    nums[f.key] = n;
    if (n < f.min || n > f.max) {
      issues.push({
        field: f.key,
        severity: 'warn',
        msgId: `${f.labelId} (${n} cm) di luar rentang umum ${f.min}–${f.max} cm`,
        msgEn: `${f.labelEn} (${n} cm) outside typical range ${f.min}–${f.max} cm`,
        msgHe: `${f.labelHe} (${n} ס"מ) מחוץ לטווח המקובל ${f.min}–${f.max} ס"מ`
      });
    }
  }
  if (nums.hip !== undefined && nums.waist !== undefined && nums.hip < nums.waist - 20) {
    issues.push({
      field: 'hip',
      severity: 'warn',
      msgId: 'Lingkar pinggul jauh lebih kecil dari pinggang — periksa kembali ukuran.',
      msgEn: 'Hip is significantly smaller than waist — please double check.',
      msgHe: 'היקף הירכיים קטן משמעותית מהמותניים — נא לבדוק שוב.'
    });
  }
  if (nums.outseam !== undefined && nums.inseam !== undefined && nums.outseam <= nums.inseam) {
    issues.push({
      field: 'outseam',
      severity: 'error',
      msgId: 'Outseam harus lebih besar dari Inseam.',
      msgEn: 'Outseam must be greater than Inseam.',
      msgHe: 'אורך רגל חיצוני חייב להיות גדול מאורך רגל פנימי.'
    });
  }
  return { filled, total: MEASUREMENT_FIELDS.length, missing: MEASUREMENT_FIELDS.length - filled, issues, valid: !issues.some(i => i.severity === 'error') };
}

export function compareMeasurements(a = {}, b = {}) {
  const ma = sanitizeMeasurements(a);
  const mb = sanitizeMeasurements(b);
  return MEASUREMENT_FIELDS.map(f => {
    const va = ma[f.key];
    const vb = mb[f.key];
    const diff = va !== null && vb !== null ? Math.round((vb - va) * 100) / 100 : null;
    return { key: f.key, labelId: f.labelId, labelEn: f.labelEn, labelHe: f.labelHe, a: va, b: vb, diff };
  });
}

export function measurementsToCSV(profileName, m = {}) {
  const clean = sanitizeMeasurements(m);
  const esc = s => {
    const raw = String(s ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = ['profile,field,label_en,label_id,value_cm'];
  for (const f of MEASUREMENT_FIELDS) {
    const v = clean[f.key];
    lines.push([esc(profileName), f.key, esc(f.labelEn), esc(f.labelId), v === null ? '' : v].join(','));
  }
  return lines.join('\n');
}

function splitCsvLine(line, delim = ',') {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parseMeasurementsCSV(text) {
  const out = {};
  const known = new Set(MEASUREMENT_FIELDS.map(f => f.key));
  const rawText = String(text ?? '').replace(/^\uFEFF/, '');
  const lines = rawText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (!lines.length) return sanitizeMeasurements(out);
  const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  for (const line of lines) {
    const cols = splitCsvLine(line, delim);
    // Support either (profile,field,label_en,label_id,value_cm) or (field,value_cm)
    if (cols.length >= 5 && known.has(cols[1])) out[cols[1]] = cols[4] === '' ? null : Number(cols[4]);
    else if (cols.length >= 2 && known.has(cols[0])) out[cols[0]] = cols[1] === '' ? null : Number(cols[1]);
  }
  return sanitizeMeasurements(out);
}

// Virtual Fitting / Ease evaluation: compares actual 2D CAD piece geometry against profile.
// Does NOT invent missing body measurements or claim physical cloth collision simulation.
export function evaluateVirtualFit(pieceStats = [], measurements = {}, options = {}) {
  const list = (Array.isArray(pieceStats) ? pieceStats : []).filter(p => p && Number.isFinite(Number(p.w)) && Number(p.w) > 0 && Number.isFinite(Number(p.h)) && Number(p.h) > 0).map(p => ({ ...p, w: Number(p.w), h: Number(p.h) }));
  const m = sanitizeMeasurements(measurements);
  const front = list.find(p => p.kind === 'front' || /depan|front/i.test(p.name || ''));
  const back = list.find(p => p.kind === 'back' || /belakang|back/i.test(p.name || ''));
  const sleeve = list.find(p => p.kind === 'sleeve' || /tangan|sleeve|manga/i.test(p.name || ''));
  const skirt = list.find(p => p.kind === 'skirt' || /rok|skirt|falda/i.test(p.name || ''));

  const rows = [];
  const classify = (ease, minOpt, maxOpt) => {
    if (ease === null) return 'missing';
    if (ease < 0) return 'tight';
    if (ease < minOpt) return 'snug';
    if (ease <= maxOpt) return 'optimal';
    return 'loose';
  };

  // Full garment circumference estimate from half-front/half-back widths (x2 each on fold, or x1 if already unfolded)
  const isFoldFront = front ? (front.onFold !== false) : true;
  const isFoldBack = back ? (back.onFold !== false) : true;
  const garmentChest = (front && back)
    ? Math.round(((front.w * (isFoldFront ? 2 : 1)) + (back.w * (isFoldBack ? 2 : 1))) * 100) / 100
    : front ? Math.round((front.w * (isFoldFront ? 4 : 2)) * 100) / 100 : null;
  const bodyChest = m.bust ?? m.chest ?? null;
  if (garmentChest !== null || bodyChest !== null) {
    const ease = garmentChest !== null && bodyChest !== null ? Math.round((garmentChest - bodyChest) * 100) / 100 : null;
    rows.push({
      metric: 'chest',
      labelId: 'Lingkar Dada / Bust',
      labelEn: 'Chest / Bust Ease',
      labelHe: 'מרווח חזה',
      bodyCm: bodyChest,
      garmentCm: garmentChest,
      easeCm: ease,
      status: classify(ease, 4, 16),
      targetRange: '+4 to +16 cm'
    });
  }

  // Waist / skirt check
  if (skirt) {
    const garmentWaist = Math.round(skirt.w * (skirt.onFold !== false ? 2 : 1) * 100) / 100;
    const ease = m.waist !== null ? Math.round((garmentWaist - m.waist) * 100) / 100 : null;
    rows.push({
      metric: 'waist',
      labelId: 'Lingkar Pinggang (Rok)',
      labelEn: 'Waist Ease (Skirt)',
      labelHe: 'מרווח מותניים (חצאית)',
      bodyCm: m.waist,
      garmentCm: garmentWaist,
      easeCm: ease,
      status: classify(ease, 2, 10),
      targetRange: '+2 to +10 cm'
    });
  }

  // Sleeve length check
  if (sleeve) {
    const garmentSleeve = Math.round(sleeve.h * 100) / 100;
    const bodySleeve = m.sleeveLength ?? m.armLength ?? null;
    const ease = bodySleeve !== null ? Math.round((garmentSleeve - bodySleeve) * 100) / 100 : null;
    rows.push({
      metric: 'sleeve',
      labelId: 'Panjang Lengan',
      labelEn: 'Sleeve Length',
      labelHe: 'אורך שרוול',
      bodyCm: bodySleeve,
      garmentCm: garmentSleeve,
      easeCm: ease,
      status: ease === null ? 'missing' : (ease < -25 ? 'short' : (Math.abs(ease) <= 4 ? 'optimal' : (ease < 0 ? 'snug' : 'loose'))),
      targetRange: 'Short / 0 to +4 cm'
    });
  }

  // Shoulder span comparison (if front exists)
  if (front && m.shoulderWidth !== null) {
    // Approximate garment shoulder from ~77% of half-front width x2 on block pattern
    const estShoulder = Math.round((front.w * (isFoldFront ? 1.54 : 0.77)) * 100) / 100;
    const ease = Math.round((estShoulder - m.shoulderWidth) * 100) / 100;
    rows.push({
      metric: 'shoulder',
      labelId: 'Lebar Bahu (est. blok)',
      labelEn: 'Shoulder Width (est.)',
      labelHe: 'רוחב כתפיים (משוער)',
      bodyCm: m.shoulderWidth,
      garmentCm: estShoulder,
      easeCm: ease,
      status: classify(ease, -1, 5),
      targetRange: '-1 to +5 cm'
    });
  }

  return {
    rows,
    hasPieces: list.length > 0,
    simulationType: 'parametric-ease',
    noteId: 'Evaluasi ini menggunakan kalkulasi selisih geometris (ease allowance) dari pola 2D terhadap profil tubuh — bukan simulasi tabrakan kain fisika real-time.',
    noteEn: 'This evaluation uses geometric ease-allowance comparison between 2D pattern pieces and body measurements — not real-time physical cloth collision simulation.',
    noteHe: 'הערכה זו משתמשת בהשוואת מרווחי נוחות גיאומטריים (ease allowance) בין גזרות 2D למידות הגוף — ולא בסימולציית התנגשות בד פיזיקלית בזמן אמת.'
  };
}

// Shelf/Strip Bin-Packing Marker Studio with manual drag/rotate overrides & manual fabric length/width.
function rotatedBounds(rawW, rawH, rotDeg) {
  const r = ((Math.round(rotDeg / 90) * 90) % 360 + 360) % 360;
  return (r === 90 || r === 270) ? { w: rawH, h: rawW, rot: r } : { w: rawW, h: rawH, rot: r };
}

function rectsOverlap(a, b, tol = 0.05) {
  return (
    a.x + tol < b.x + b.w &&
    a.x + a.w - tol > b.x &&
    a.y + tol < b.y + b.h &&
    a.y + a.h - tol > b.y
  );
}

export function computeMarkerLayout(piecesInput = [], options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const list = Array.isArray(piecesInput) ? piecesInput : [];
  const rawWidth = Number(opts.fabricWidthCm);
  const fabricWidth = Number.isFinite(rawWidth) && rawWidth > 0 ? Math.max(20, Math.min(500, rawWidth)) : 150;
  const manualLenRaw = Number(opts.markerLengthCm);
  const manualLengthActive = Number.isFinite(manualLenRaw) && manualLenRaw > 0;
  const manualLength = manualLengthActive ? Math.max(20, Math.min(2000, manualLenRaw)) : 0;
  const rawGap = opts.gapCm === '' || opts.gapCm === null || opts.gapCm === undefined ? NaN : Number(opts.gapCm);
  const gap = Number.isFinite(rawGap) ? Math.max(0, Math.min(20, rawGap)) : 1.0;
  const allowFlip = Boolean(opts.allow180);
  const manualPos = (opts.manualPositions && typeof opts.manualPositions === 'object') ? opts.manualPositions : {};

  // Expand pieces by qty and pair
  const expanded = [];
  for (const p of list) {
    if (!p || typeof p !== 'object') continue;
    const rawW = Number(p.w);
    const rawH = Number(p.h);
    if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) continue;
    const qtyNum = Number(p.qty);
    const count = Math.max(1, Math.min(40, Number.isFinite(qtyNum) && qtyNum > 0 ? Math.round(qtyNum) : 1)) * (p.pair ? 2 : 1);
    const areaNum = Number(p.area);
    const area = Number.isFinite(areaNum) && areaNum > 0 ? areaNum : rawW * rawH;
    const safeName = String(p.name || 'Piece');
    const cleanPoly = Array.isArray(p.poly)
      ? p.poly.filter(q => q && Number.isFinite(Number(q.x)) && Number.isFinite(Number(q.y))).map(q => ({ x: Number(q.x), y: Number(q.y) }))
      : [];
    const srcMinX = Number(p.minX);
    const srcMinY = Number(p.minY);
    for (let k = 0; k < count; k++) {
      const autoRot = (allowFlip && rawH > rawW && rawW <= fabricWidth) ? 90 : 0;
      const b = rotatedBounds(rawW, rawH, autoRot);
      expanded.push({
        name: p.pair && count >= 2 ? `${safeName} (${k % 2 === 0 ? 'L' : 'R'})` : safeName,
        rawW,
        rawH,
        w: b.w,
        h: b.h,
        rot: b.rot,
        area,
        rotated: b.rot === 90 || b.rot === 270,
        poly: cleanPoly.length >= 3 ? cleanPoly : null,
        srcMinX: Number.isFinite(srcMinX) ? srcMinX : 0,
        srcMinY: Number.isFinite(srcMinY) ? srcMinY : 0
      });
    }
  }

  // Sort tallest-first for deterministic shelf auto-packing
  expanded.sort((a, b) => (b.h - a.h) || (b.w - a.w));

  const placed = [];
  let cursorX = gap;
  let cursorY = gap;
  let shelfW = 0;
  let totalArea = 0;

  for (let idx = 0; idx < expanded.length; idx++) {
    const item = expanded[idx];
    if (item.h + gap * 2 > fabricWidth && cursorY > gap) {
      cursorX += shelfW + gap;
      cursorY = gap;
      shelfW = 0;
    }
    if (cursorY + item.h + gap > fabricWidth && cursorY > gap) {
      cursorX += shelfW + gap;
      cursorY = gap;
      shelfW = 0;
    }
    let px = Math.round(cursorX * 100) / 100;
    let py = Math.round(cursorY * 100) / 100;
    let pw = item.w;
    let ph = item.h;
    let rot = item.rot;
    let isManual = false;

    const ov = Object.prototype.hasOwnProperty.call(manualPos, idx) ? manualPos[idx] : null;
    if (ov && typeof ov === 'object' && ov.x !== '' && ov.x !== null && ov.x !== undefined && ov.y !== '' && ov.y !== null && ov.y !== undefined && Number.isFinite(Number(ov.x)) && Number.isFinite(Number(ov.y))) {
      isManual = true;
      px = Math.max(0, Math.round(Number(ov.x) * 100) / 100);
      py = Math.max(0, Math.round(Number(ov.y) * 100) / 100);
      if (ov.rot !== '' && ov.rot !== null && ov.rot !== undefined && Number.isFinite(Number(ov.rot))) {
        const rb = rotatedBounds(item.rawW, item.rawH, Number(ov.rot));
        pw = rb.w; ph = rb.h; rot = rb.rot;
      }
    }

    placed.push({
      ...item,
      idx,
      x: px,
      y: py,
      w: pw,
      h: ph,
      rot,
      rotated: rot === 90 || rot === 270,
      isManual,
      overflowW: (py + ph) > fabricWidth + 0.05,
      overflowL: false,
      oversized: (py + ph) > fabricWidth + 0.05
    });

    shelfW = Math.max(shelfW, item.w);
    cursorY += item.h + gap;
    totalArea += item.area;
  }

  const maxRight = placed.reduce((m, p) => Math.max(m, p.x + p.w), 0);
  const autoLenCm = placed.length ? Math.round((maxRight + gap) * 100) / 100 : 0;
  const markerLenCm = manualLengthActive ? manualLength : autoLenCm;

  // Check manual length overflow and pairwise overlap
  const overlapSet = new Set();
  for (let i = 0; i < placed.length; i++) {
    if (manualLengthActive && (placed[i].x + placed[i].w) > markerLenCm + 0.05) {
      placed[i].overflowL = true;
      placed[i].oversized = true;
    }
    for (let j = i + 1; j < placed.length; j++) {
      if (rectsOverlap(placed[i], placed[j])) {
        overlapSet.add(i);
        overlapSet.add(j);
      }
    }
  }

  const fabricAreaCm2 = markerLenCm * fabricWidth;
  const efficiencyPct = fabricAreaCm2 > 0 ? Math.min(100, Math.round((totalArea / fabricAreaCm2) * 1000) / 10) : 0;
  const wastePct = fabricAreaCm2 > 0 ? Math.max(0, Math.round((100 - efficiencyPct) * 10) / 10) : 0;

  return {
    fabricWidthCm: fabricWidth,
    gapCm: gap,
    pieceCount: placed.length,
    autoLengthCm: autoLenCm,
    markerLengthCm: markerLenCm,
    markerLengthM: Math.round((markerLenCm / 100) * 1000) / 1000,
    manualLengthActive,
    totalPieceAreaCm2: Math.round(totalArea * 10) / 10,
    fabricAreaCm2: Math.round(fabricAreaCm2 * 10) / 10,
    efficiencyPct,
    wastePct,
    hasOversized: placed.some(p => p.oversized),
    hasOverlap: overlapSet.size > 0,
    overlappingIndices: [...overlapSet],
    manualCount: placed.filter(p => p.isManual).length,
    placed
  };
}

function transformPolyPoint(p, q) {
  const minX = Number.isFinite(p.srcMinX) ? p.srcMinX : 0;
  const minY = Number.isFinite(p.srcMinY) ? p.srcMinY : 0;
  const lx = q.x - minX;
  const ly = q.y - minY;
  const r = p.rot || (p.rotated ? 90 : 0);
  if (r === 90) return { x: p.x + ly, y: p.y + (p.rawW - lx) };
  if (r === 180) return { x: p.x + (p.rawW - lx), y: p.y + (p.rawH - ly) };
  if (r === 270) return { x: p.x + (p.rawH - ly), y: p.y + lx };
  return { x: p.x + lx, y: p.y + ly };
}

export function renderMarkerSVG(layout, options = {}) {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lay = layout && typeof layout === 'object' ? layout : {};
  const opts = options && typeof options === 'object' ? options : {};
  const placed = Array.isArray(lay.placed) ? lay.placed : [];
  const dark = Boolean(opts.dark);
  const interactive = Boolean(opts.interactive);
  const selectedIdx = Number.isInteger(opts.selectedIdx) ? opts.selectedIdx : -1;
  const overlapSet = new Set(Array.isArray(lay.overlappingIndices) ? lay.overlappingIndices : []);

  const bg = dark ? '#0b1220' : '#f8fafc';
  const gridCol = dark ? '#1e293b' : '#e2e8f0';
  const edgeCol = lay.manualLengthActive ? (dark ? '#a78bfa' : '#7c3aed') : (dark ? '#38bdf8' : '#0284c7');
  const pieceFill = dark ? 'rgba(56,189,248,0.20)' : 'rgba(2,132,199,0.13)';
  const selFill = dark ? 'rgba(6,182,212,0.34)' : 'rgba(6,182,212,0.24)';
  const pieceStroke = dark ? '#7dd3fc' : '#0369a1';
  const selStroke = dark ? '#22d3ee' : '#0891b2';
  const warnStroke = dark ? '#fb7185' : '#e11d48';
  const overlapStroke = dark ? '#fbbf24' : '#d97706';
  const textCol = dark ? '#e2e8f0' : '#0f172a';
  const mutedCol = dark ? '#94a3b8' : '#475569';

  const maxPieceRight = placed.reduce((m, p) => Math.max(m, (Number(p?.x) || 0) + (Number(p?.w) || 0)), 0);
  const maxPieceBot = placed.reduce((m, p) => Math.max(m, (Number(p?.y) || 0) + (Number(p?.h) || 0)), 0);
  const len = Math.max(60, Number.isFinite(Number(lay.markerLengthCm)) && Number(lay.markerLengthCm) > 0 ? Number(lay.markerLengthCm) : 80);
  const wid = Math.max(40, Number.isFinite(Number(lay.fabricWidthCm)) && Number(lay.fabricWidthCm) > 0 ? Number(lay.fabricWidthCm) : 150);
  const lenM = Number.isFinite(Number(lay.markerLengthM)) ? Number(lay.markerLengthM) : len / 100;
  const effPct = Number.isFinite(Number(lay.efficiencyPct)) ? Number(lay.efficiencyPct) : 0;
  const drawW = Math.max(len, maxPieceRight + 4);
  const drawH = Math.max(wid, maxPieceBot + 4);
  const pad = 12;
  const vbW = drawW + pad * 2;
  const vbH = drawH + pad * 2;

  let grid = '';
  for (let x = 0; x <= drawW; x += 10) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${drawH}" stroke="${gridCol}" stroke-width="${x % 50 === 0 ? 0.85 : 0.35}"/>`;
  for (let y = 0; y <= drawH; y += 10) grid += `<line x1="0" y1="${y}" x2="${drawW}" y2="${y}" stroke="${gridCol}" stroke-width="${y % 50 === 0 ? 0.85 : 0.35}"/>`;

  const shapes = placed.map((p, i) => {
    if (!p || !Number.isFinite(Number(p.w)) || !Number.isFinite(Number(p.h))) return '';
    const idx = Number.isInteger(p.idx) ? p.idx : i;
    const isSel = idx === selectedIdx;
    const isOv = overlapSet.has(idx);
    const stroke = p.oversized ? warnStroke : (isOv ? overlapStroke : (isSel ? selStroke : pieceStroke));
    const fill = isSel ? selFill : pieceFill;
    const sw = isSel ? 1.7 : (p.oversized || isOv ? 1.45 : 0.9);
    const px = Number(p.x) || 0;
    const py = Number(p.y) || 0;
    const pw = Number(p.w) || 0;
    const ph = Number(p.h) || 0;
    const cx = px + pw / 2;
    const cy = py + ph / 2;
    const fs = Math.max(2.6, Math.min(5.2, Math.min(pw, ph) * 0.16));
    const dash = isOv ? ' stroke-dasharray="3 2"' : '';
    const validPoly = Array.isArray(p.poly) && p.poly.length >= 3 && p.poly.every(q => q && Number.isFinite(Number(q.x)) && Number.isFinite(Number(q.y)));
    let shape;
    if (validPoly && Number.isFinite(Number(p.rawW)) && Number.isFinite(Number(p.rawH))) {
      const d = 'M' + p.poly.map(q => {
        const pt = transformPolyPoint({ ...p, x: px, y: py, rawW: Number(p.rawW), rawH: Number(p.rawH) }, { x: Number(q.x), y: Number(q.y) });
        return `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
      }).join('L') + 'Z';
      shape = `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
    } else {
      shape = `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
    }
    const attr = interactive ? ` data-mk-idx="${idx}" style="cursor:grab"` : '';
    const rotTag = p.rot ? ` (${p.rot}°)` : '';
    const labelName = String(p.name || 'Piece').slice(0, 14) + rotTag;
    return `<g${attr}>${shape}<text x="${cx.toFixed(2)}" y="${cy.toFixed(2)}" font-size="${fs.toFixed(2)}" font-family="Arial,sans-serif" font-weight="600" fill="${textCol}" text-anchor="middle" dominant-baseline="middle" pointer-events="none">${esc(labelName)}</text></g>`;
  }).join('');

  return `<svg class="eng-marker-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${vbW} ${vbH}" width="${drawW}cm" height="${drawH}cm" role="img" aria-label="Marker layout">` +
    `<rect x="${-pad}" y="${-pad}" width="${vbW}" height="${vbH}" fill="${bg}"/>` +
    grid +
    `<rect x="0" y="0" width="${len}" height="${wid}" fill="none" stroke="${edgeCol}" stroke-width="1.45" stroke-dasharray="4 2"/>` +
    shapes +
    `<text x="${len / 2}" y="${Math.max(wid, drawH - 2) + 7.5}" font-size="4.4" font-family="Consolas,monospace" fill="${mutedCol}" text-anchor="middle">Marker ${len.toFixed(1)} cm (${lenM.toFixed(2)} m)${lay.manualLengthActive ? ' [MANUAL]' : ''} × Width ${wid} cm · Efficiency ${effPct}%</text>` +
    `</svg>`;
}

// Pure-JS PDF 1.4 binary writer for real downloadable Engineering Tech Pack PDFs (zero external deps).
function pdfEsc(str) {
  return String(str ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function buildEngineeringPDF(report = {}) {
  const rep = report && typeof report === 'object' ? report : {};
  const pageW = 595, pageH = 842; // A4 pt
  const margin = 42;
  const lineH = 14;
  const maxChars = 94;
  const lines = [];

  const push = (txt, size = 10, bold = false, color = '0.09 0.14 0.22') => {
    const clean = String(txt ?? '').replace(/[^\x20-\x7E]/g, ' ');
    const clipped = clean.length > maxChars ? clean.slice(0, maxChars - 3) + '...' : clean;
    lines.push({ txt: pdfEsc(clipped), size, bold, color });
  };
  const sep = () => push('--------------------------------------------------------------------------------------', 9, false, '0.72 0.78 0.85');

  push(rep.title || 'AI FASHION ENGINEERING 3000 - PRODUCTION REPORT', 15, true, '0.02 0.45 0.65');
  push(`Brand: ${rep.brand || 'FASHION STYLE ESTEHTIAN'}   |   Generated: ${rep.generatedAt || new Date().toISOString().slice(0, 19).replace('T', ' ')}`, 9, false, '0.35 0.42 0.52');
  push(`Style / Silhouette: ${rep.silhouette || '-'}   |   Fabric: ${rep.fabric || '-'}   |   Color: ${rep.color || '-'}`, 9.5, false, '0.20 0.26 0.35');
  sep();

  // Pattern Pieces
  push('1. PATTERN PIECES SUMMARY', 11, true, '0.06 0.25 0.48');
  const pieces = Array.isArray(rep.pieces) ? rep.pieces : [];
  if (!pieces.length) {
    push('No pattern pieces on active board.', 9.5, false, '0.45 0.50 0.58');
  } else {
    push('Piece Name                 | Size (W x H cm) | Qty | Pair | Details', 9, true, '0.25 0.32 0.42');
    for (const p of pieces.slice(0, 200)) {
      if (!p || typeof p !== 'object') continue;
      const nm = String(p.name || 'Piece').slice(0, 26).padEnd(26, ' ');
      const sz = `${(Number(p.w) || 0).toFixed(1)} x ${(Number(p.h) || 0).toFixed(1)}`.padEnd(15, ' ');
      const qt = String(p.qty || 1).padEnd(3, ' ');
      const pr = (p.pair ? 'Yes' : 'No').padEnd(4, ' ');
      const dt = `${p.darts || 0}D/${p.pleats || 0}P/${p.notches || 0}N/${p.buttons || 0}B`;
      push(`${nm} | ${sz} | ${qt} | ${pr} | ${dt}`, 8.5, false, '0.12 0.17 0.24');
    }
  }
  sep();

  // Marker & Fabric Consumption
  if (rep.marker && typeof rep.marker === 'object') {
    const mk = rep.marker;
    const mkLenCm = Number(mk.markerLengthCm) || 0;
    const mkLenM = Number.isFinite(Number(mk.markerLengthM)) ? Number(mk.markerLengthM) : mkLenCm / 100;
    push('2. MARKER PLANNING & FABRIC CONSUMPTION', 11, true, '0.06 0.25 0.48');
    push(`Fabric Width: ${mk.fabricWidthCm ?? '-'} cm   |   Gap: ${mk.gapCm ?? '-'} cm   |   Pieces Placed: ${mk.pieceCount ?? 0}`, 9.5);
    push(`Marker Length: ${mkLenCm} cm (${mkLenM.toFixed(2)} m)   |   Efficiency: ${mk.efficiencyPct ?? 0}%   |   Waste: ${mk.wastePct ?? 0}%`, 9.5);
    sep();
  }

  // Body Measurements
  push('3. BODY MEASUREMENT PROFILE', 11, true, '0.06 0.25 0.48');
  const meas = sanitizeMeasurements(rep.measurements);
  const filledPairs = MEASUREMENT_FIELDS.filter(f => meas[f.key] !== null);
  if (!filledPairs.length) {
    push('No body measurements recorded (missing values are not fabricated).', 9.5, false, '0.45 0.50 0.58');
  } else {
    push(`Profile: ${rep.profileName || 'Default'} (${filledPairs.length}/${MEASUREMENT_FIELDS.length} recorded)`, 9, false, '0.35 0.42 0.52');
    for (let i = 0; i < filledPairs.length; i += 2) {
      const a = filledPairs[i];
      const b = filledPairs[i + 1];
      const left = `${a.labelEn}: ${meas[a.key]} cm`.padEnd(38, ' ');
      const right = b ? `${b.labelEn}: ${meas[b.key]} cm` : '';
      push(left + right, 9);
    }
  }
  sep();

  // Virtual Fitting / Ease
  if (rep.fitting && Array.isArray(rep.fitting.rows) && rep.fitting.rows.length) {
    push('4. VIRTUAL FITTING EASE REPORT (PARAMETRIC)', 11, true, '0.06 0.25 0.48');
    for (const r of rep.fitting.rows) {
      if (!r || typeof r !== 'object') continue;
      const easeNum = r.easeCm === null || r.easeCm === undefined ? null : Number(r.easeCm);
      const easeTxt = easeNum === null || !Number.isFinite(easeNum) ? 'N/A (missing)' : `${easeNum >= 0 ? '+' : ''}${easeNum} cm`;
      const statusTxt = String(r.status || 'unknown').toUpperCase();
      push(`${r.labelEn || r.metric || 'Metric'}: Body ${r.bodyCm ?? '-'} cm | Garment ${r.garmentCm ?? '-'} cm | Ease ${easeTxt} [${statusTxt}]`, 9);
    }
    sep();
  }

  // QC Checklist
  if (Array.isArray(rep.checklist) && rep.checklist.length) {
    push('5. QUALITY CONTROL CHECKLIST', 11, true, '0.06 0.25 0.48');
    for (const c of rep.checklist.slice(0, 60)) {
      if (!c || typeof c !== 'object') continue;
      push(`[${c.done ? 'X' : ' '}] ${c.item || ''}`, 9);
    }
  }

  // Paginate lines into PDF pages (reserves footer & title spacing)
  const maxLinesPerPage = Math.max(10, Math.floor((pageH - margin * 2 - 36) / lineH));
  const pages = [];
  for (let i = 0; i < lines.length; i += maxLinesPerPage) pages.push(lines.slice(i, i + maxLinesPerPage));
  if (!pages.length) pages.push([]);

  // Build PDF objects
  const objs = [];
  const addObj = body => { objs.push(body); return objs.length; };

  const fReg = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  const fBold = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageObjNums = [];
  const contentObjNums = [];
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageLines = pages[pIdx];
    const cmds = [];
    // Header accent bar
    cmds.push('0.03 0.52 0.72 rg');
    cmds.push(`0 ${pageH - 12} ${pageW} 12 re f`);
    let y = pageH - margin;
    for (const ln of pageLines) {
      cmds.push('BT');
      cmds.push(`/${ln.bold ? 'F2' : 'F1'} ${ln.size} Tf`);
      cmds.push(`${ln.color} rg`);
      cmds.push(`${margin} ${y} Td`);
      cmds.push(`(${ln.txt}) Tj`);
      cmds.push('ET');
      y -= ln.size >= 14 ? 20 : lineH;
    }
    // Footer
    cmds.push('BT');
    cmds.push('/F1 8 Tf 0.45 0.50 0.58 rg');
    cmds.push(`${margin} 24 Td`);
    cmds.push(`(Page ${pIdx + 1} of ${pages.length} - Validated CAD/Production Export - Verify before cutting) Tj`);
    cmds.push('ET');

    const stream = cmds.join('\n');
    const cNum = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    contentObjNums.push(cNum);
    pageObjNums.push(0); // placeholder filled below
  }

  const pagesNum = objs.length + pageObjNums.length + 1;
  for (let i = 0; i < pageObjNums.length; i++) {
    pageObjNums[i] = addObj(`<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fReg} 0 R /F2 ${fBold} 0 R >> >> /Contents ${contentObjNums[i]} 0 R >>`);
  }
  const actualPagesNum = addObj(`<< /Type /Pages /Kids [${pageObjNums.map(n => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`);
  const catalogNum = addObj(`<< /Type /Catalog /Pages ${actualPagesNum} 0 R >>`);

  // Assemble PDF with exact byte offsets
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objs.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogNum} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}
