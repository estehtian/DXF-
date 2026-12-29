import test from 'node:test';
import assert from 'node:assert/strict';
import * as RAE from '../public/assets/real-avatar-engine.js';

function makeRectMask(width, height, x0, x1, y0, y1) {
  const data = new Uint8Array(width * height);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      data[y * width + x] = 1;
    }
  }
  return { width, height, data };
}

test('ellipse circumference approximates circle and ellipse accurately', () => {
  assert.ok(Math.abs(RAE.ellipseCircumference(10, 10) - 20 * Math.PI) < 0.01);
  assert.ok(Math.abs(RAE.ellipseCircumference(20, 10) - 96.88) < 0.2);
});

test('multi-view silhouette reconstruction tags provenance and flags single-photo limits honestly', () => {
  const front = makeRectMask(100, 200, 34, 66, 10, 190);
  const side = makeRectMask(100, 200, 38, 62, 10, 190);

  const single = RAE.reconstructMeasurementsFromSilhouettes({ heightCm: 170, frontMask: front });
  assert.equal(single.viewMode, 'photo-front-only');
  assert.equal(single.records.chest.provenance, 'photo-front-only');
  assert.ok(single.warnings.some(w => w.includes('Single front photograph')));

  const multi = RAE.reconstructMeasurementsFromSilhouettes({
    heightCm: 170,
    frontMask: front,
    sideMask: side,
    manual: { waist: 71 }
  });
  assert.equal(multi.viewMode, 'photo-front-side');
  assert.equal(multi.records.chest.provenance, 'photo-multi-view');
  assert.equal(multi.records.waist.provenance, 'manual-verified');
  assert.equal(multi.records.waist.valueCm, 71);
  assert.equal(multi.records.waist.confidencePct, 100);
});

test('sculpted human mesh generator builds valid rigged humanoid geometry with normalized skin weights', () => {
  const mesh = RAE.buildSculptedHumanGeometryData({ height: 172, chest: 92, waist: 73, hip: 98 }, { radialSegments: 24 });
  assert.ok(Math.abs(mesh.heightM - 1.72) < 1e-4);
  assert.equal(mesh.bones.length, RAE.HUMANOID_BONES.length);

  const val = RAE.validateAvatarAsset(mesh);
  assert.equal(val.valid, true);
  assert.ok(val.vertexCount > 1000);
  assert.ok(val.triangleCount > 1500);
  assert.ok(val.boneCount >= 20);
  assert.ok(val.checks.every(c => c.ok));
});
