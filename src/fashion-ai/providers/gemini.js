const DEFAULT_MODEL = 'gemini-2.5-flash';

export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

export function createGeminiProvider({
  apiKey = process.env.GEMINI_API_KEY?.trim(),
  model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
  timeoutMs = 45000
} = {}) {
  if (!apiKey) throw new ProviderError('GEMINI_API_KEY belum dikonfigurasi di server.', 503);

  return {
    id: 'gemini',
    async generate({ instruction, prompt, image }) {
      const parts = [{ text: [instruction, 'Brief pengguna:', prompt].join('\n\n') }];
      if (image) parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: { temperature: 0.45, maxOutputTokens: 2200 }
            }),
            signal: controller.signal
          }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 429) throw new ProviderError('Batas permintaan AI tercapai. Coba lagi nanti.', 429);
          throw new ProviderError('Layanan Gemini gagal memproses permintaan.', 502);
        }
        const text = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('\n').trim();
        if (!text) throw new ProviderError('Gemini mengembalikan hasil kosong.');
        return { text, model };
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (error?.name === 'AbortError') throw new ProviderError('Permintaan AI melewati batas waktu.', 504);
        throw new ProviderError('Layanan AI sedang tidak tersedia.', 502);
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}
