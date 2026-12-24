import { config } from '../config.js';

export function createLlmClient({
  apiKey = config.llmApiKey,
  provider = config.llmProvider,
  model = config.llmModel,
  fetchImpl = globalThis.fetch,
} = {}) {
  const isConfigured = () => Boolean(apiKey && apiKey.trim());

  async function generateText({
    systemPrompt = '',
    userPrompt,
    timeoutMs = 4000,
    maxTokens = 180,
    temperature = 0.2,
  }) {
    if (!isConfigured()) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (provider === 'groq') {
        const groqModel = model || 'llama-3.1-8b-instant';
        const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: groqModel,
            temperature,
            max_tokens: maxTokens,
            messages: [
              ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: controller.signal,
        });

        if (!res.ok) return null;
        const data = await res.json();
        return data?.choices?.[0]?.message?.content?.trim() || null;
      }

      // Default: Gemini REST API
      const geminiModel = model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        geminiModel
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const body = {
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
        },
      };
      if (systemPrompt) {
        body.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    isConfigured,
    generateText,
  };
}

export const defaultLlm = createLlmClient();
