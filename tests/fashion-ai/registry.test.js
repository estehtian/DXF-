import test from 'node:test';
import assert from 'node:assert/strict';
import { FASHION_AI_MODULES, getFashionAiModule } from '../../src/fashion-ai/modules/registry.js';

test('registers seven distinct fashion AI modules', () => {
  assert.equal(Object.keys(FASHION_AI_MODULES).length, 7);
  assert.equal(new Set(Object.keys(FASHION_AI_MODULES)).size, 7);
  for (const id of ['garment', 'fabric', 'graphic', 'artwork', 'trim', 'snapshot', 'tryon']) {
    assert.equal(getFashionAiModule(id)?.id, id);
    assert.ok(getFashionAiModule(id).instruction.length > 30);
  }
});

test('unknown module IDs are rejected', () => {
  assert.equal(getFashionAiModule('unknown'), null);
});
