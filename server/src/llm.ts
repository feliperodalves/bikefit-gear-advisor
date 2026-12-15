/** Provider-agnostic LLM call via an OpenAI-compatible /chat/completions endpoint. */
export type LlmClient = (system: string, user: string) => Promise<string>;

export function createLlmClientFromEnv(env: NodeJS.ProcessEnv = process.env): LlmClient | undefined {
  const apiKey = env.LLM_API_KEY;
  if (!apiKey) return undefined;
  const baseUrl = (env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = env.LLM_MODEL ?? 'gpt-4o-mini';

  return async (system, user) => {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('LLM returned no content');
    return content;
  };
}
