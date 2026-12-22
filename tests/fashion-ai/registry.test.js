import test from 'node:test';
import assert from 'node:assert/strict';
import { FASHION_AI_MODULES, getFashionAiModule } from '../../src/fashion-ai/modules/registry.js';

test('registers all seven Style3D-inspired Fashion AI modules', () => {
  assert.deepEqual(Object.keys(FASHION_AI_MODULES).sort(), [
    'artwork', 'fabric', 'garment', 'graphic', 'snapshot', 'trim', 'tryon'
  ]);
  for (const module of Object.values(FASHION_AI_MODULES)) {
    assert.ok(module.label);
    assert.ok(module.purpose);
    assert.ok(module.instruction);
  }
});

test('unknown module IDs are rejected', () => {
  assert.equal(getFashionAiModule('unknown-module'), null);
});
