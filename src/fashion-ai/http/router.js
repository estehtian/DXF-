import crypto from 'node:crypto';
import express from 'express';
import { FASHION_AI_MODULES, getFashionAiModule } from '../modules/registry.js';
import { createAiProvider } from '../providers/index.js';
import { ProviderError } from '../providers/gemini.js';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PROMPT_CHARS = 4000;
const DEFAULT_IMAGE_BYTES = 5 * 1024 * 1024;

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
}

function validateImage(image) {
  if (image == null) return null;
  if (!image || typeof image !== 'object' || !IMAGE_TYPES.has(image.mimeType)) {
    throw Object.assign(new Error('Image must be JPEG, PNG, or WebP.'), { status: 400 });
  }
  const data = String(image.data || '');
  if (!data || data.length > Math.ceil((Number(process.env.AI_MAX_IMAGE_BYTES) || DEFAULT_IMAGE_BYTES) * 4 / 3) + 8) {
    throw Object.assign(new Error('Image is missing or exceeds the configured size limit.'), { status: 413 });
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw Object.assign(new Error('Image data is invalid.'), { status: 400 });
  }
  const decoded = Buffer.from(data, 'base64');
  const maxBytes = Math.min(10 * 1024 * 1024, Math.max(1024, Number(process.env.AI_MAX_IMAGE_BYTES) || DEFAULT_IMAGE_BYTES));
  if (!decoded.length || decoded.length > maxBytes) {
    throw Object.assign(new Error('Image exceeds the configured size limit.'), { status: 413 });
  }
  return { mimeType: image.mimeType, data };
}

export function createFashionAiRouter() {
  const router = express.Router();

  router.get('/modules', (_req, res) => {
    res.json({
      provider: process.env.AI_PROVIDER || 'gemini',
      enabled: process.env.FASHION_AI_ENABLED === 'true',
      modules: Object.values(FASHION_AI_MODULES).map(({ id, label, purpose }) => ({ id, label, purpose }))
    });
  });

  router.post('/:moduleId', express.json({ limit: '8mb' }), async (req, res) => {
    if (process.env.FASHION_AI_ENABLED !== 'true') {
      return res.status(503).json({ error: 'Fashion AI is disabled by server configuration.' });
    }
    const configuredToken = process.env.FASHION_AI_ACCESS_TOKEN?.trim();
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!configuredToken || !constantTimeEqual(bearer, configuredToken)) {
      return res.status(401).json({ error: 'Fashion AI access token is missing or invalid.' });
    }

    const module = getFashionAiModule(req.params.moduleId);
    if (!module) return res.status(404).json({ error: 'Fashion AI module not found.' });

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
      return res.status(400).json({ error: `Prompt must contain 1-${MAX_PROMPT_CHARS} characters.` });
    }

    try {
      const image = validateImage(req.body?.image);
      const provider = createAiProvider();
      const result = await provider.generate({ instruction: module.instruction, prompt, image });
      return res.json({
        module: module.id,
        provider: provider.id,
        model: result.model,
        result: result.text,
        disclaimer: 'AI output is a draft for review, not a validated production pattern, material test, or physical fit assessment.'
      });
    } catch (error) {
      const status = error instanceof ProviderError ? error.status : (error.status || 400);
      return res.status(status).json({ error: error.message || 'Fashion AI request failed.' });
    }
  });

  return router;
}
