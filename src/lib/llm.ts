/** Appel LLM minimal (Anthropic ou OpenAI) sans SDK. Serveur uniquement. */
export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export function llmProvider(): 'anthropic' | 'openai' {
  const forced = process.env.LLM_PROVIDER;
  if (forced === 'anthropic' || forced === 'openai') return forced;
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  throw new ApiError(503, 'Aucune clé LLM : renseignez ANTHROPIC_API_KEY ou OPENAI_API_KEY dans .env.local.');
}

export async function llm(system: string, user: string, maxTokens = 4000): Promise<string> {
  const p = llmProvider();
  const r = p === 'anthropic'
    ? await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY ?? '', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
      })
    : await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o', temperature: 0.2, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      });
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    const hint = r.status === 401 ? 'clé API invalide' : r.status === 429 ? 'quota ou limite de débit dépassé' : `erreur ${r.status}`;
    throw new ApiError(r.status === 401 || r.status === 429 ? r.status : 502, `Fournisseur LLM (${p}) : ${hint}. ${body.slice(0, 160)}`);
  }
  const j = await r.json();
  const txt = p === 'anthropic' ? j.content?.[0]?.text : j.choices?.[0]?.message?.content;
  if (!txt) throw new ApiError(502, 'Réponse LLM vide.');
  return String(txt).trim();
}

export const parseJson = <T,>(s: string, fallback: T): T => {
  try { return JSON.parse(s.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { return fallback; }
};

/** Exécute `fn` sur chaque élément avec au plus `n` appels simultanés (ordre conservé). */
export async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const res: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; res[i] = await fn(items[i], i); }
  }));
  return res;
}

export const errJson = (e: unknown) => {
  const status = e instanceof ApiError ? e.status : 500;
  return Response.json({ error: e instanceof Error ? e.message : 'Erreur inconnue' }, { status });
};
