import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEASUREMENT_FIELDS,
  sanitizeMeasurements,
  validateMeasurements,
  compareMeasurements,
  measurementsToCSV,
  parseMeasurementsCSV,
  evaluateVirtualFit,
  computeMarkerLayout,
  renderMarkerSVG,
  buildEngineeringPDF
} from '../public/assets/engineering-core.js';
import { analyzeModFile } from '../public/assets/avatar-engine.js';
import { OTL, SAMPLE } from '../public/assets/lightburn-converter.js';
import {
  extractEdgesFromImageData,
  recolorImageData,
  renderFlatSvg,
  hexToRgb,
  rgbToHsl,
  hslToRgb
} from '../public/assets/fashion-studio.js';

test('measurements: 15 fields, blanks stay null, validation & CSV round-trip', () => {
  assert.equal(MEASUREMENT_FIELDS.length, 15);
  assert.ok(MEASUREMENT_FIELDS.every(f => typeof f.labelHe === 'string' && f.labelHe.length > 0));
  const s = sanitizeMeasurements({ height: '165', bust: '88', waist: '', hip: -5, inseam: 78, outseam: 72 });
  assert.equal(s.height, 165);
  assert.equal(s.bust, 88);
  assert.equal(s.waist, null);
  assert.equal(s.hip, null);
  assert.equal(s.neck, null);

  const val = validateMeasurements(s);
  assert.equal(val.filled, 4);
  assert.equal(val.missing, 11);
  assert.equal(val.valid, false);
  assert.ok(val.issues.some(i => i.field === 'outseam' && i.severity === 'error'));

  const cmp = compareMeasurements(s, sanitizeMeasurements({ height: 170, bust: 92 }));
  const hRow = cmp.find(r => r.key === 'height');
  const bRow = cmp.find(r => r.key === 'bust');
  const wRow = cmp.find(r => r.key === 'waist');
  assert.equal(hRow.diff, 5);
  assert.equal(bRow.diff, 4);
  assert.equal(wRow.diff, null);

  const csv = measurementsToCSV('Studio M', s);
  const parsed = parseMeasurementsCSV(csv);
  assert.equal(parsed.height, 165);
  assert.equal(parsed.bust, 88);
  assert.equal(parsed.waist, null);
});

test('virtual fitting: computes parametric ease honestly without fabricating missing values', () => {
  const pieces = [
    { name: 'Front Bodice', kind: 'front', w: 24, h: 62, onFold: true },
    { name: 'Back Bodice', kind: 'back', w: 24, h: 62, onFold: true },
    { name: 'Sleeve', kind: 'sleeve', w: 30, h: 58, onFold: false }
  ];
  const fit = evaluateVirtualFit(pieces, { bust: 88, shoulderWidth: 38 });
  assert.equal(fit.simulationType, 'parametric-ease');
  const chest = fit.rows.find(r => r.metric === 'chest');
  const sleeve = fit.rows.find(r => r.metric === 'sleeve');
  assert.equal(chest.garmentCm, 96);
  assert.equal(chest.easeCm, 8);
  assert.equal(chest.status, 'optimal');
  assert.equal(sleeve.easeCm, null);
  assert.equal(sleeve.status, 'missing');
});

test('marker studio: deterministic packing, L/R pairs, oversized detection & SVG export', () => {
  const layout = computeMarkerLayout(
    [
      { name: 'Front', w: 26, h: 65, qty: 1, pair: false },
      { name: 'Sleeve', w: 32, h: 55, qty: 1, pair: true }
    ],
    { fabricWidthCm: 150, gapCm: 1, allow180: true }
  );
  assert.equal(layout.pieceCount, 3);
  assert.equal(layout.hasOversized, false);
  assert.ok(layout.markerLengthCm > 0);
  assert.ok(Math.abs(layout.efficiencyPct + layout.wastePct - 100) < 0.2);
  assert.ok(layout.placed.some(p => p.name.includes('(L)')));
  assert.ok(layout.placed.some(p => p.name.includes('(R)')));

  const oversized = computeMarkerLayout([{ name: 'Huge', w: 180, h: 180 }], { fabricWidthCm: 120, gapCm: 1, allow180: true });
  assert.equal(oversized.hasOversized, true);

  const svgDark = renderMarkerSVG(layout, { dark: true });
  assert.ok(svgDark.startsWith('<svg '));
  assert.ok(svgDark.includes('#0b1220'));
  assert.ok(svgDark.includes('</svg>'));
});

test('marker studio: manual length, drag placement, 90° rotation, overflow & overlap detection', () => {
  const pieces = [
    { name: 'Front', w: 20, h: 50, qty: 1, pair: false },
    { name: 'Back', w: 20, h: 50, qty: 1, pair: false }
  ];
  const manual = computeMarkerLayout(pieces, {
    fabricWidthCm: 100,
    gapCm: 1,
    markerLengthCm: 60,
    manualPositions: {
      0: { x: 2, y: 5, rot: 90 },
      1: { x: 30, y: 15, rot: 0 }
    }
  });
  assert.equal(manual.manualLengthActive, true);
  assert.equal(manual.markerLengthCm, 60);
  assert.equal(manual.manualCount, 2);
  // Piece 0 rotated 90° swaps width & height: w=50, h=20
  const p0 = manual.placed.find(p => p.idx === 0);
  assert.equal(p0.rot, 90);
  assert.equal(p0.w, 50);
  assert.equal(p0.h, 20);
  // Piece 0 spans x=[2..52], y=[5..25]; Piece 1 spans x=[30..50], y=[15..65] -> overlap!
  assert.equal(manual.hasOverlap, true);
  assert.ok(manual.overlappingIndices.includes(0));
  assert.ok(manual.overlappingIndices.includes(1));

  // Force overflow along manual marker length (x=40, w=50 => 90 > 60)
  const overflow = computeMarkerLayout(pieces, {
    fabricWidthCm: 100,
    gapCm: 1,
    markerLengthCm: 60,
    manualPositions: {
      0: { x: 40, y: 5, rot: 90 },
      1: { x: 2, y: 60, rot: 0 }
    }
  });
  assert.equal(overflow.placed.find(p => p.idx === 0).overflowL, true);
  assert.equal(overflow.placed.find(p => p.idx === 1).overflowW, true);
  assert.equal(overflow.hasOversized, true);

  const svgInt = renderMarkerSVG(manual, { dark: false, interactive: true, selectedIdx: 0 });
  assert.ok(svgInt.includes('data-mk-idx="0"'));
  assert.ok(svgInt.includes('cursor:grab'));
  assert.ok(svgInt.includes('[MANUAL]'));
  assert.ok(svgInt.includes('#7c3aed'));
});

test('PDF 1.4 writer: produces valid header, accurate xref offsets, and EOF trailer', () => {
  const pdf = buildEngineeringPDF({
    title: 'ENGINEERING TEST REPORT',
    brand: 'FASHION STYLE ESTEHTIAN',
    silhouette: 'shirt',
    fabric: 'cotton',
    color: '#2563eb',
    pieces: [{ name: 'Front', w: 24, h: 65, qty: 1, pair: false, darts: 1, pleats: 0, notches: 2, buttons: 5 }],
    marker: { fabricWidthCm: 150, gapCm: 1, pieceCount: 1, markerLengthCm: 67, markerLengthM: 0.67, efficiencyPct: 50, wastePct: 50 },
    profileName: 'Size M',
    measurements: { height: 165, bust: 88, waist: 70 },
    fitting: { rows: [{ labelEn: 'Chest Ease', bodyCm: 88, garmentCm: 96, easeCm: 8, status: 'optimal' }] },
    checklist: [{ item: 'Verify grainline', done: true }]
  });
  assert.ok(pdf.startsWith('%PDF-1.4\n'));
  assert.ok(pdf.trimEnd().endsWith('%%EOF'));

  const startXrefMatch = pdf.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch);
  const startXref = Number(startXrefMatch[1]);
  assert.equal(pdf.slice(startXref, startXref + 4), 'xref');

  // Verify every listed object offset points to its actual "N 0 obj"
  const xrefBlock = pdf.slice(startXref).split('trailer')[0].trim().split('\n').slice(2);
  for (let i = 1; i < xrefBlock.length; i++) {
    const offset = Number(xrefBlock[i].slice(0, 10));
    assert.ok(pdf.slice(offset, offset + 20).startsWith(`${i} 0 obj\n`), `Object ${i} offset mismatch`);
  }
});

test('avatar .mod adapter: honest binary inspection with SHA-256 and zero fake conversion', async () => {
  const sampleBytes = new TextEncoder().encode('CAD_MOD_TEST\x00\x01eva-1\x00height\x00chest\x00waist\x00');
  const res = await analyzeModFile('eva-1.mod', sampleBytes.buffer);
  assert.equal(res.supported, false);
  assert.equal(res.format, 'proprietary-mod');
  assert.equal(res.fileName, 'eva-1.mod');
  assert.equal(res.byteSize, sampleBytes.byteLength);
  assert.match(res.sha256, /^[0-9a-f]{64}$/);
  assert.ok(res.keywordHints.some(k => /eva|height|chest|waist/i.test(k)));
  assert.ok(res.limitationId.includes('proprietary'));
  assert.ok(res.limitationHe && res.limitationHe.length > 10);
  assert.ok(res.workflowEn.length >= 2);
  assert.ok(res.workflowHe.length >= 2);
});

test('lightburn converter: SAMPLE DXF converts cleanly for T, slit, and V notches', () => {
  for (const notch of ['t', 'slit', 'v']) {
    const out = OTL.run(SAMPLE, { ...OTL.DEFAULTS, notch });
    assert.ok(out && typeof out.dxf === 'string' && out.dxf.includes('SECTION'));
    assert.ok(out.dxf.includes('CUT'));
    assert.ok(out.res && out.pat);
    assert.ok(!out.dxf.includes('NaN'));
  }
  // UTF-8 BOM & omitted options safety
  const bomOut = OTL.run('\uFEFF' + SAMPLE);
  assert.ok(bomOut.dxf.includes('SECTION'));
  assert.ok(!bomOut.dxf.includes('NaN'));
  // Invalid bulge value should never leak NaN into output
  const badBulge = SAMPLE.replace('10\n220\n20\n0', '10\n220\n20\n0\n42\nNaN');
  const bulgeOut = OTL.run(badBulge, { notch: 'v' });
  assert.ok(!bulgeOut.dxf.includes('NaN'));
  assert.equal(OTL.outName(''), 'pattern - LightBurn.dxf');
  assert.equal(OTL.outName('front.dxf'), 'front - LightBurn.dxf');
});

test('fashion studio: HSL round-trip, edge extraction, selective color swap & flat SVG', () => {
  const [r, g, b] = hexToRgb('#1e64b4');
  const [h, s, l] = rgbToHsl(r, g, b);
  const [r2, g2, b2] = hslToRgb(h, s, l);
  assert.ok(Math.abs(r - r2) <= 2 && Math.abs(g - g2) <= 2 && Math.abs(b - b2) <= 2);

  // Create 8x8 white canvas with dark 4x4 square in center -> Sobel finds inner edges
  const w = 8, ht = 8;
  const src = new Uint8ClampedArray(w * ht * 4).fill(255);
  for (let y = 2; y < 6; y++) {
    for (let x = 2; x < 6; x++) {
      const o = (y * w + x) * 4;
      src[o] = 20; src[o + 1] = 80; src[o + 2] = 180; src[o + 3] = 255;
    }
  }
  const edges = extractEdgesFromImageData(src, w, ht, { threshold: 40, inkColor: '#000000', bgColor: '#ffffff' });
  assert.equal(edges.length, src.length);
  // Corner stays background white, edge pixel darkens
  assert.equal(edges[0], 255);
  const edgeIdx = (2 * w + 2) * 4;
  assert.ok(edges[edgeIdx] < 120);

  // Selective color swap turns blue square toward red while preserving white background
  const rec = recolorImageData(src, '#1450b4', '#cc2222', { tolerance: 45, softness: 20, strength: 1 });
  assert.equal(rec[0], 255);
  assert.equal(rec[1], 255);
  const sq = (3 * w + 3) * 4;
  assert.ok(rec[sq] > rec[sq + 2], 'recolored pixel should shift from blue to red');

  for (const cat of ['dress', 'shirt', 'blazer', 'skirt', 'trousers']) {
    const svg = renderFlatSvg({ category: cat, color: '#0f4c5c', fabric: 'batik', neck: 'lapel', sleeve: 'long', buttons: 3, darts: true });
    assert.ok(svg.startsWith('<svg ') && svg.includes('</svg>'));
    assert.ok(svg.includes('FRONT') && svg.includes('BACK'));
  }
});

test('engineering-core hardening: omitted gapCm, null/string inputs, RFC-4180 CSV, SVG & PDF safety', () => {
  // Omitted / null / empty gapCm must NEVER produce NaN
  for (const badGap of [undefined, null, '', NaN]) {
    const lay = computeMarkerLayout([{ name: 'Panel', w: 20, h: 40 }], { gapCm: badGap });
    assert.equal(lay.gapCm, 1);
    assert.ok(Number.isFinite(lay.markerLengthCm) && lay.markerLengthCm > 0);
    assert.ok(Number.isFinite(lay.efficiencyPct));
  }

  // Null / non-object inputs must never throw
  assert.equal(sanitizeMeasurements(null).height, null);
  assert.equal(validateMeasurements(null).valid, true);
  assert.equal(compareMeasurements(null, null).length, 15);
  assert.equal(evaluateVirtualFit(null, null).rows.length, 0);
  assert.equal(computeMarkerLayout(null, null).pieceCount, 0);
  assert.ok(renderMarkerSVG(null, null).startsWith('<svg '));
  assert.ok(buildEngineeringPDF(null).startsWith('%PDF-1.4\n'));

  // String numbers compare numerically (not lexicographically '100' <= '80')
  const strVal = validateMeasurements({ outseam: '100', inseam: '80', hip: '95', waist: '70', bust: -3 });
  assert.ok(!strVal.issues.some(i => i.field === 'outseam'));
  assert.ok(strVal.issues.some(i => i.field === 'bust' && i.severity === 'error'));

  // RFC-4180 CSV with UTF-8 BOM, quoted comma in profile name, and semicolon delimiter
  const quotedCsv = '\uFEFFprofile,field,label_en,label_id,value_cm\n"Studio, Size M",height,"Height","Tinggi",168\n"A ""Pro"" Fit",waist,"Waist","Pinggang",68\n';
  const parsedQuoted = parseMeasurementsCSV(quotedCsv);
  assert.equal(parsedQuoted.height, 168);
  assert.equal(parsedQuoted.waist, 68);
  const semiCsv = 'field;value_cm\nbust;90\nhip;96\n';
  const parsedSemi = parseMeasurementsCSV(semiCsv);
  assert.equal(parsedSemi.bust, 90);
  assert.equal(parsedSemi.hip, 96);

  // SVG includes eng-marker-svg class, overlap dasharray on paths, and ignores bad poly coords
  const ovLay = computeMarkerLayout(
    [
      { name: undefined, w: 20, h: 30, poly: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 30 }] },
      { name: 'B', w: 20, h: 30, poly: [{ x: 0, y: 0 }, { x: NaN, y: 0 }, { x: 20, y: 30 }] }
    ],
    { fabricWidthCm: 100, manualPositions: { 0: { x: 0, y: 0 }, 1: { x: 5, y: 5 } } }
  );
  const svg = renderMarkerSVG(ovLay);
  assert.ok(svg.includes('class="eng-marker-svg"'));
  assert.ok(svg.includes('stroke-dasharray="3 2"'));
  assert.ok(!svg.includes('NaN'));

  // PDF safely handles missing status, null rows, and very long text
  const safePdf = buildEngineeringPDF({
    title: 'X'.repeat(180),
    pieces: [null, { name: 'Sleeve', w: 25, h: 55 }],
    marker: { fabricWidthCm: 150, markerLengthCm: 60 },
    fitting: { rows: [null, { labelEn: 'Ease', easeCm: null }] },
    checklist: [null, { item: 'Check seam', done: true }]
  });
  assert.ok(safePdf.startsWith('%PDF-1.4\n'));
  assert.ok(safePdf.includes('[UNKNOWN]'));
  assert.ok(safePdf.trimEnd().endsWith('%%EOF'));
});

