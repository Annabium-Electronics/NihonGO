import { chunkText } from '@/lib/chunker';
import { ApiError, errJson, llm, parseJson, pool } from '@/lib/llm';
import type { Issue } from '@/lib/rules';
export const runtime = 'nodejs';
export const maxDuration = 300;

const CHECK = `You are an expert Japanese linguist (grammar and morphology). Analyse the text for REAL errors only: wrong conjugation (te-form, potential, passive, causative, tense), wrong or missing particles (は/が/を/に/で/へ/と), inconsistent tense or politeness (keigo) level, unnatural phrasing, typos.
Do not flag correct, merely unusual-but-valid Japanese. Reply with ONLY a JSON array (no prose, no code fences):
[{"quote":"exact short excerpt from the text","issue":"what is wrong (English)","suggestion":"the corrected form","severity":"error|warning|style"}]
Return [] if the text is correct.`;
const FIX = `You are an expert Japanese editor. Correct grammar, conjugation, particles, tense/politeness consistency and typos while PRESERVING the original meaning, tone and line breaks. Make the minimum changes needed. Output ONLY the corrected Japanese text.`;
const KANJI = `Convert the following Japanese written in kana (hiragana/katakana) into natural, standard Japanese using kanji where a native writer would. Do not change the words or meaning, and keep line breaks. Output ONLY the converted text.`;

/** POST {mode:'check'|'fix'|'kanji', text} */
export async function POST(req: Request) {
  try {
    const { mode, text } = await req.json();
    if (typeof text !== 'string' || !text.trim()) throw new ApiError(400, 'Le texte est vide.');
    const pieces = chunkText(text, 1500).map((c) => c.text);
    if (mode === 'check') {
      const lists = await pool(pieces, 3, async (p) => parseJson<Issue[]>(await llm(CHECK, p, 2000), []));
      return Response.json({ issues: lists.flat() });
    }
    if (mode === 'fix' || mode === 'kanji') {
      const out = await pool(pieces, 3, (p) => llm(mode === 'fix' ? FIX : KANJI, p, 4000));
      return Response.json({ text: out.join('\n') });
    }
    throw new ApiError(400, 'Mode inconnu.');
  } catch (e) { return errJson(e); }
}
