import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiProvider, ProviderError } from '../../src/fashion-ai/providers/gemini.js';

test('Gemini provider refuses to start without a server-side API key', () => {
  assert.throws(() => createGeminiProvider({ apiKey: '' }), error => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.status, 503);
    return true;
  });
});

test('provider keeps model configuration explicit', () => {
  const provider = createGeminiProvider({ apiKey: 'test-only', model: 'gemini-2.5-flash' });
  assert.equal(provider.id, 'gemini');
  assert.equal(typeof provider.generate, 'function');
});
