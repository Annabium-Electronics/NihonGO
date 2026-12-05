import { analyze } from '@/lib/japanese';
import { errJson } from '@/lib/llm';
export const runtime = 'nodejs';
export const maxDuration = 60;

/** POST {text} → tokens avec romaji et furigana (kuromoji, Hepburn). Limité à 120 000 caractères. */
export async function POST(req: Request) {
  try {
    const { text } = await req.json();
    if (typeof text !== 'string' || !text.trim()) return Response.json({ tokens: [] });
    return Response.json({ tokens: await analyze(text.slice(0, 120_000)) });
  } catch (e) { return errJson(e); }
}
