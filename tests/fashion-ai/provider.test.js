import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiProvider } from '../../src/fashion-ai/providers/index.js';
import { createGeminiProvider } from '../../src/fashion-ai/providers/gemini.js';

test('provider registry rejects unimplemented providers', () => {
  assert.throws(() => createAiProvider({ provider: 'unknown' }), /Unsupported AI provider/);
});

test('Gemini provider requires a server-side API key', () => {
  assert.throws(() => createGeminiProvider({ apiKey: '' }), /not configured/);
});
