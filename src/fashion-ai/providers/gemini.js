const DEFAULT_MODEL = 'gemini-2.0-flash';

export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

export function createGeminiProvider({ apiKey, model = DEFAULT_MODEL, timeoutMs = 45000 } = {}) {
  if (!apiKey) throw new ProviderError('AI provider is not configured.', 503);

  return {
    id: 'gemini',
    async generate({ instruction, prompt, image }) {
      const parts = [{ text: [instruction, 'User request:', prompt].join('\n\n') }];
      if (image) {
        parts.push({
          inline_data: {
            mime_type: image.mimeType,
            data: image.data
          }
        });
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: { temperature: 0.4, maxOutputTokens: 1800 }
            }),
            signal: controller.signal
          }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          const status = response.status === 429 ? 429 : 502;
          throw new ProviderError(
            response.status === 429 ? 'AI provider rate limit reached.' : 'AI provider request failed.',
            status
          );
        }
        const text = payload?.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || '')
          .join('\n')
          .trim();
        if (!text) throw new ProviderError('AI provider returned an empty response.');
        return { text, model };
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (error?.name === 'AbortError') throw new ProviderError('AI provider request timed out.', 504);
        throw new ProviderError('AI provider is temporarily unavailable.', 502);
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}
