import express from 'express';
import { FASHION_AI_MODULES, getFashionAiModule } from '../modules/registry.js';
import { createAiProvider } from '../providers/index.js';
import { ProviderError } from '../providers/gemini.js';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PROMPT_CHARS = 4000;
const DEFAULT_IMAGE_BYTES = 5 * 1024 * 1024;

function validateImage(image) {
  if (image == null) return null;
  if (!image || typeof image !== 'object' || !IMAGE_TYPES.has(image.mimeType)) {
    throw Object.assign(new Error('Format gambar harus JPEG, PNG, atau WebP.'), { status: 400 });
  }
  const data = String(image.data || '');
  const maxBytes = Math.min(10 * 1024 * 1024, Math.max(1024, Number(process.env.AI_MAX_IMAGE_BYTES) || DEFAULT_IMAGE_BYTES));
  if (!data || data.length > Math.ceil(maxBytes * 4 / 3) + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw Object.assign(new Error('Data gambar tidak valid atau melebihi batas ukuran.'), { status: 413 });
  }
  const decoded = Buffer.from(data, 'base64');
  if (!decoded.length || decoded.length > maxBytes) {
    throw Object.assign(new Error('Ukuran gambar melebihi batas.'), { status: 413 });
  }
  return { mimeType: image.mimeType, data };
}

export function createFashionAiRouter({ rateLimitMiddleware = (_req, _res, next) => next() } = {}) {
  const router = express.Router();

  router.get('/modules', (_req, res) => {
    res.json({
      provider: process.env.AI_PROVIDER || 'gemini',
      enabled: process.env.FASHION_AI_ENABLED === 'true' && Boolean(process.env.GEMINI_API_KEY?.trim()),
      modules: Object.values(FASHION_AI_MODULES).map(({ id, label, purpose }) => ({ id, label, purpose }))
    });
  });

  const preCheck = (req, res, next) => {
    if (process.env.FASHION_AI_ENABLED !== 'true' || !process.env.GEMINI_API_KEY?.trim()) {
      return res.status(503).json({ error: 'Fashion AI belum diaktifkan pada konfigurasi server.' });
    }
    const module = getFashionAiModule(req.params.moduleId);
    if (!module) return res.status(404).json({ error: 'Modul AI tidak ditemukan.' });
    req.fashionAiModule = module;
    return next();
  };

  router.post('/:moduleId', rateLimitMiddleware, preCheck, express.json({ limit: '8mb' }), async (req, res) => {
    const module = req.fashionAiModule;
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
      return res.status(400).json({ error: `Brief harus berisi 1-${MAX_PROMPT_CHARS} karakter.` });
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
        disclaimer: 'Hasil AI adalah konsep awal untuk ditinjau. Bukan pola DXF tervalidasi, uji material, atau jaminan fitting fisik.'
      });
    } catch (error) {
      const status = error instanceof ProviderError ? error.status : (error.status || 502);
      return res.status(status).json({ error: error.message || 'Permintaan Fashion AI gagal.' });
    }
  });

  return router;
}
