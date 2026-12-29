import test from 'node:test';
import assert from 'node:assert/strict';
import * as FE from '../public/assets/fitting-engine.js';

test('avatar collider builds anatomical primitives from measurements and projects colliding points outward', () => {
  const col = FE.buildAvatarCollider({ height: 170, chest: 92, bust: 94, waist: 72, hip: 98 });
  assert.ok(Math.abs(col.heightM - 1.7) < 1e-4);
  assert.ok(col.primitives.length >= 10);

  // Point placed deep inside chest ellipsoid must be pushed outward
  const hitRes = FE.projectPointOutsideCollider(0, col.landmarks.chestY, 0.01, col, 0.01);
  assert.equal(hitRes.hit, true);
  assert.ok(Math.hypot(hitRes.x, hitRes.z) > col.chestR * 0.7);
});

test('starter garment panel builder and seam auto-detection generate linked construction topology', () => {
  const panels = FE.createStarterGarmentPanels('shirt', { bust: 92, neck: 36, sleeveLength: 58 });
  assert.ok(panels.length >= 5);
  assert.ok(panels.some(p => p.category === 'FRONT'));
  assert.ok(panels.some(p => p.category === 'BACK'));
  assert.ok(panels.some(p => p.category === 'SLEEVE'));
  assert.ok(panels.some(p => p.category === 'COLLAR'));

  const seams = FE.detectDefaultSeams(panels);
  assert.ok(seams.length >= 3);
  assert.ok(seams.every(s => s.active && s.panelAId && s.panelBId));
});

test('cloth physics simulation steps stably, enforces avatar collision, and computes strain metrics', () => {
  const col = FE.buildAvatarCollider();
  const panels = FE.createStarterGarmentPanels('shirt', col.measurements);
  const seams = FE.detectDefaultSeams(panels);
  const sim = FE.createClothSimulation(panels, seams, col, FE.FABRIC_PRESETS.cotton, 'medium');

  assert.ok(sim.particles.length > 100);
  assert.ok(sim.springs.length > 300);
  assert.ok(sim.seamConstraints.length > 0);

  for (let i = 0; i < 30; i++) FE.stepClothSimulation(sim, 1 / 60);
  assert.equal(sim.steps, 30);
  assert.ok(sim.particles.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)));
  assert.ok(Number.isFinite(sim.metrics.avgStretchPct) && sim.metrics.avgStretchPct >= 0);
  assert.ok(Number.isFinite(sim.metrics.minClearanceCm) && sim.metrics.minClearanceCm >= 0);
});

test('fabric presets expose configurable simulation properties with honest disclaimer notes', () => {
  for (const id of ['cotton', 'denim', 'polyester', 'jersey', 'linen', 'knit', 'satin']) {
    const p = FE.FABRIC_PRESETS[id];
    assert.ok(p, `missing preset ${id}`);
    assert.ok(p.densityGsm > 0 && p.thicknessMm > 0);
    assert.ok(p.note.toLowerCase().includes('not lab-measured'));
  }
  assert.ok(FE.FABRIC_PRESETS.denim.bendStiffness > FE.FABRIC_PRESETS.satin.bendStiffness);
});

test('fit analyzer, revisions, and deterministic fitting assistant operate accurately', () => {
  const proj = FE.createDefaultFittingProject({
    fabricId: 'jersey',
    measurements: { height: 168, bust: 90, waist: 72, hip: 96, sleeveLength: 58 }
  });
  const col = FE.buildAvatarCollider(proj.measurements);
  const sim = FE.createClothSimulation(proj.panels, proj.seams, col, FE.FABRIC_PRESETS.jersey, 'low');
  FE.stepClothSimulation(sim, 1 / 60);

  const report = FE.computeClothFitAnalysis(sim, col, proj.panels);
  assert.ok(report.rows.length >= 3);
  assert.ok(['clearance', 'potential_tension', 'collision'].includes(report.overall));

  const ai = FE.analyzeFittingDeterministic(proj, report);
  assert.ok(ai.summary.includes('Jersey Knit'));

  const rev = FE.recordRevision(proj, 'Baseline Check');
  assert.equal(proj.revisions.length, 1);
  assert.equal(rev.label, 'Baseline Check');
});

test('trousers template generates lower-body panels with inseam and outseam relationships', () => {
  const panels = FE.createStarterGarmentPanels('trousers', { hip: 98, outseam: 100 });
  assert.equal(panels.length, 4);
  const seams = FE.detectDefaultSeams(panels);
  assert.equal(seams.length, 4);
});
