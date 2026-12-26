import { createGeminiProvider } from './gemini.js';

export function createAiProvider() {
  const provider = (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase();
  if (provider !== 'gemini') throw new Error(`Provider AI belum didukung: ${provider}`);
  const timeoutMs = Math.min(120000, Math.max(5000, Number(process.env.AI_REQUEST_TIMEOUT_MS) || 45000));
  return createGeminiProvider({ timeoutMs });
}
