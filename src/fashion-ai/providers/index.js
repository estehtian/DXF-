import { createGeminiProvider } from './gemini.js';

export function createAiProvider({ provider = process.env.AI_PROVIDER || 'gemini' } = {}) {
  if (provider !== 'gemini') {
    throw new Error(`Unsupported AI provider: ${provider}`);
  }
  return createGeminiProvider({
    apiKey: process.env.GEMINI_API_KEY?.trim(),
    model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash',
    timeoutMs: Math.min(120000, Math.max(5000, Number(process.env.AI_REQUEST_TIMEOUT_MS) || 45000))
  });
}
