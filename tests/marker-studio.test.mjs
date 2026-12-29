import test from 'node:test';
import assert from 'node:assert/strict';
import * as ME from '../public/assets/marker-engine.js';

function rectPoly(w, h, ox = 0, oy = 0) {
  return [
    { x: ox, y: oy },
    { x: ox + w, y: oy },
    { x: ox + w, y: oy + h },
    { x: ox, y: oy + h }
  ];
}

function lShapePoly(w, h, cutW, cutH) {
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h - cutH },
    { x: w - cutW, y: h - cutH },
    { x: w - cutW, y: h },
    { x: 0, y: h }
  ];
}

test('unit conversions and yards formatting are dimensionally exact', () => {
  assert.ok(Math.abs(ME.toCm(25.4, 'mm') - 2.54) < 1e-6);
  assert.ok(Math.abs(ME.toCm(10, 'in') - 25.4) < 1e-6);
  assert.ok(Math.abs(ME.fromCm(152.4, 'in') - 60) < 1e-4);
  assert.ok(Math.abs(ME.areaFromCm2(100, 'mm') - 10000) < 1e-4);
  assert.equal(ME.formatYardsAndInches(91.44), '1yd 0.00"');
});

test('polygon normalization, area, centroid, and geometry validation', () => {
  const poly = rectPoly(20, 10, 5, 7);
  const norm = ME.normalizePolygon(poly);
  const b = ME.polygonBounds(norm);
  assert.equal(b.minX, 0);
  assert.equal(b.minY, 0);
  assert.equal(b.w, 20);
  assert.equal(b.h, 10);
  assert.ok(Math.abs(ME.polygonArea(norm) - 200) < 1e-3);
  const c = ME.polygonCentroid(norm);
  assert.ok(Math.abs(c.x - 10) < 1e-3 && Math.abs(c.y - 5) < 1e-3);

  const valid = ME.validatePolygonGeometry(norm);
  assert.equal(valid.valid, true);

  const bowtie = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
  const invalid = ME.validatePolygonGeometry(bowtie);
  assert.equal(invalid.valid, false);
  assert.ok(invalid.issues.some(i => i.code === 'SELF_INTERSECT'));
});

test('polygon overlap detection distinguishes overlapping, spaced, and concave nests', () => {
  const a = rectPoly(20, 20, 0, 0);
  const bOverlap = rectPoly(20, 20, 10, 10);
  const bSpaced = rectPoly(20, 20, 21, 0);
  assert.equal(ME.polygonsOverlap(a, bOverlap, 0), true);
  assert.equal(ME.polygonsOverlap(a, bSpaced, 0.5), false);
  assert.equal(ME.polygonsOverlap(a, bSpaced, 2.0), true);

  // Concave L-shape with small rectangle tucked inside its notch (zero overlap)
  const bigL = lShapePoly(40, 40, 20, 20);
  const smallInNotch = rectPoly(18, 18, 21, 21);
  assert.equal(ME.polygonsOverlap(bigL, smallInNotch, 0.5), false);
});

test('component classification recognizes garment parts', () => {
  assert.equal(ME.classifyComponent('L-FRT FAC XXS'), 'FACING');
  assert.equal(ME.classifyComponent('BK BODY'), 'BACK');
  assert.equal(ME.classifyComponent('SLV LEFT'), 'SLEEVE');
  assert.equal(ME.classifyComponent('OUT-CLR'), 'COLLAR');
  assert.equal(ME.classifyComponent('PKT X4'), 'POCKET');
  assert.equal(ME.classifyComponent('CUFF BAND'), 'CUFF');
  assert.equal(ME.classifyComponent('WAISTBAND FRONT'), 'WAISTBAND');
});

test('SVG pattern import parses polygon, rect, and path contours', () => {
  const svg = `<svg viewBox="0 0 200 100">
    <rect id="bg" x="0" y="0" width="200" height="100"/>
    <rect id="POCKET_1" x="10" y="10" width="14" height="16"/>
    <polygon id="COLLAR" points="0,0 40,0 38,8 2,8"/>
    <path id="FRONT_PANEL" d="M 0 0 L 25 0 L 25 50 L 0 50 Z"/>
  </svg>`;
  const pcs = ME.parseSVGPatterns(svg, { scale: 1 });
  assert.equal(pcs.length, 3);
  const cats = new Set(pcs.map(p => p.category));
  assert.ok(cats.has('POCKET') && cats.has('COLLAR') && cats.has('FRONT'));
});

test('DXF pattern import parses LWPOLYLINE, GRAIN, NOTCH, and TEXT', () => {
  const dxf = [
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LWPOLYLINE', '8', 'CUT', '90', '4', '70', '1',
    '10', '0', '20', '0', '10', '300', '20', '0', '10', '300', '20', '500', '10', '0', '20', '500',
    '0', 'LINE', '8', 'GRAIN', '10', '150', '20', '50', '30', '0', '11', '150', '21', '450', '31', '0',
    '0', 'LINE', '8', 'NOTCH', '10', '0', '20', '250', '30', '0', '11', '10', '21', '250', '31', '0',
    '0', 'TEXT', '8', 'TEXT', '10', '150', '20', '250', '30', '0', '40', '20', '1', 'BACK_PANEL',
    '0', 'ENDSEC', '0', 'EOF'
  ].join('\n');
  const pcs = ME.parseDXFPatterns(dxf, { unit: 'mm', flipY: true });
  assert.equal(pcs.length, 1);
  assert.equal(pcs[0].name, 'BACK_PANEL');
  assert.equal(pcs[0].category, 'BACK');
  assert.ok(Math.abs(pcs[0].w - 30) < 0.1);
  assert.ok(Math.abs(pcs[0].h - 50) < 0.1);
  assert.equal(pcs[0].notches.length, 1);
});

test('size ratios, fabric restrictions, and undo/redo history work accurately', () => {
  const proj = ME.createDefaultMarkerProject({
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeRatios: { XS: 1, S: 2, M: 3, L: 2, XL: 1 },
    patterns: [
      ME.buildMarkerPieceFromCadStat({ name: 'FRONT', w: 25, h: 60, poly: rectPoly(25, 60) }, 0),
      ME.buildMarkerPieceFromCadStat({ name: 'SLEEVE', w: 20, h: 45, pair: true, poly: rectPoly(20, 45) }, 1)
    ]
  });
  const req = ME.calculatePieceRequirements(proj);
  assert.equal(req.totalGarments, 9);
  // 9 fronts + 18 sleeves (pair) = 27 total pieces
  assert.equal(req.totalRequired, 27);

  // One-way fabric locks rotations strictly to [0]
  const oneWayFab = ME.createDefaultFabric({ fabricMode: 'one-way', napDirection: 'one-way' });
  assert.deepEqual(ME.getAllowedAnglesForPiece(proj.patterns[0], oneWayFab, true), [0]);
  // Two-way grain-locked restricts to [0, 180]
  const twoWayFab = ME.createDefaultFabric({ fabricMode: 'two-way', napDirection: 'none' });
  assert.deepEqual(ME.getAllowedAnglesForPiece(proj.patterns[0], twoWayFab, false), [0, 180]);

  // History undo/redo
  const h = ME.createHistoryStack(10);
  ME.pushHistory(h, { step: 1 });
  ME.pushHistory(h, { step: 2 });
  const u1 = ME.undoHistory(h, { step: 3 });
  assert.equal(u1.step, 2);
  const r1 = ME.redoHistory(h, u1);
  assert.equal(r1.step, 3);
});

test('auto-nesting produces zero overlaps and accurate efficiency calculation', () => {
  const proj = ME.createDefaultMarkerProject({
    sizes: ['S', 'M'],
    sizeRatios: { S: 1, M: 1 },
    gapCm: 0.5,
    fabric: ME.createDefaultFabric({ widthCm: 150, effectiveWidthCm: 146, fabricMode: 'two-way' }),
    patterns: [
      ME.buildMarkerPieceFromCadStat({ name: 'FRONT', w: 30, h: 60, poly: rectPoly(30, 60) }, 0),
      ME.buildMarkerPieceFromCadStat({ name: 'BACK', w: 28, h: 62, poly: rectPoly(28, 62) }, 1),
      ME.buildMarkerPieceFromCadStat({ name: 'SLEEVE', w: 22, h: 48, pair: true, poly: rectPoly(22, 48) }, 2),
      ME.buildMarkerPieceFromCadStat({ name: 'POCKET', w: 12, h: 14, pair: true, poly: rectPoly(12, 14) }, 3)
    ]
  });
  proj.placements = ME.expandPlacementsFromRequirements(proj, []);
  const res = ME.runAutoNesting(proj, { runs: 4 });
  assert.equal(res.unplaced.length, 0);
  assert.equal(res.collisions.length, 0);
  assert.equal(res.violations.valid, true);
  assert.ok(res.efficiencyPct > 30 && res.efficiencyPct <= 100);
  assert.ok(res.markerLengthCm > 0);
  assert.equal(res.runsSummary.length, 4);

  const analytics = ME.analyzeMarkerEfficiency(proj, res.placements, res.markerLengthCm);
  const expectedEff = (analytics.usedAreaCm2 / (analytics.effectiveWidthCm * analytics.markerLengthCm)) * 100;
  assert.ok(Math.abs(analytics.efficiencyPct - expectedEff) < 0.05);

  const bundles = ME.generateBundles(proj, res.placements);
  assert.equal(bundles.totalBundles, 2);
  assert.equal(bundles.placedBundles, 2);
  assert.equal(bundles.hasMissing, false);
  assert.equal(bundles.hasDuplicates, false);

  const prep = ME.validateCuttingPrep(proj, res.placements, res.markerLengthCm);
  assert.equal(prep.ready, true);

  const ai = ME.analyzeMarkerDeterministic(proj, res.placements, analytics, bundles, prep);
  assert.ok(ai.summary.includes(String(analytics.efficiencyPct)));
});

test('export adapters produce valid DXF, SVG, PDF, CSV (formula-safe), and XLSX ZIP', () => {
  const proj = ME.createDefaultMarkerProject({
    name: '=CMD|Test',
    sizes: ['M'],
    sizeRatios: { M: 1 },
    patterns: [ME.buildMarkerPieceFromCadStat({ name: 'FRONT', w: 25, h: 40, poly: rectPoly(25, 40) }, 0)]
  });
  proj.placements = ME.expandPlacementsFromRequirements(proj, []);
  const nested = ME.runAutoNesting(proj, { runs: 2 });
  const analytics = ME.analyzeMarkerEfficiency(proj, nested.placements, nested.markerLengthCm);
  const bundles = ME.generateBundles(proj, nested.placements);
  const prep = ME.validateCuttingPrep(proj, nested.placements, nested.markerLengthCm);

  const dxf = ME.exportMarkerDXF(proj, nested.placements, nested.markerLengthCm);
  assert.ok(dxf.includes('MARKER_BORDER') && dxf.includes('LWPOLYLINE') && dxf.includes('CUT') && dxf.includes('EOF'));

  const svg = ME.exportMarkerSVG(proj, nested.placements, nested.markerLengthCm);
  assert.ok(svg.startsWith('<svg') && svg.includes('<polygon') && svg.includes('</svg>'));

  const pdf = ME.exportMarkerPDF(proj, nested.placements, analytics, bundles, prep);
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.includes('xref') && pdf.trim().endsWith('%%EOF'));

  const csv = ME.exportProductionCSV(proj, nested.placements, analytics, bundles);
  assert.ok(csv.includes("'=CMD|Test")); // formula injection neutralized

  const xlsx = ME.exportMaterialXLSX(proj, nested.placements, analytics, bundles);
  assert.ok(xlsx instanceof Uint8Array && xlsx.byteLength > 500);
  // ZIP local file header magic PK\x03\x04
  assert.equal(xlsx[0], 0x50);
  assert.equal(xlsx[1], 0x4b);
  assert.equal(xlsx[2], 0x03);
  assert.equal(xlsx[3], 0x04);
  const xlsxText = new TextDecoder('latin1').decode(xlsx);
  assert.ok(xlsxText.includes('xl/worksheets/sheet1.xml') && xlsxText.includes('xl/workbook.xml'));
});

test('manual violation detection catches overlaps and out-of-bounds pieces', () => {
  const proj = ME.createDefaultMarkerProject({
    sizes: ['M'],
    sizeRatios: { M: 2 },
    gapCm: 0.5,
    fabric: ME.createDefaultFabric({ widthCm: 100, effectiveWidthCm: 96 }),
    patterns: [ME.buildMarkerPieceFromCadStat({ name: 'FRONT', w: 30, h: 60, poly: rectPoly(30, 60) }, 0)]
  });
  proj.placements = ME.expandPlacementsFromRequirements(proj, []);
  proj.placements[0].placed = true;
  proj.placements[0].x = 0;
  proj.placements[0].y = 0;
  proj.placements[1].placed = true;
  proj.placements[1].x = 10; // overlaps [0]
  proj.placements[1].y = 50; // exceeds effective width 96 (50 + 60 = 110)

  const viol = ME.detectPlacementViolations(proj, proj.placements, 0);
  assert.equal(viol.valid, false);
  assert.equal(viol.overlapPairs.length, 1);
  assert.equal(viol.boundaryIssues.length, 1);
});
