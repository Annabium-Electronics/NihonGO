import { chunkText } from '@/lib/chunker';
import { ApiError, errJson, llm, pool } from '@/lib/llm';
export const runtime = 'nodejs';
export const maxDuration = 300;

const TRANSLATE = `You are a senior Japanese→Arabic translator working in Modern Standard Arabic (Fusha) only.
Rules:
- Translate the MEANING, never word-by-word. No calques of Japanese syntax; use natural Arabic syntax (nominal or verbal sentence as appropriate).
- Grammar (nahw): correct case endings (irab) in every construction, idafa, agreement of adjectives, verbs and pronouns in gender/number/definiteness, correct prepositions and particles (إنّ وأخواتها، كان وأخواتها), number–noun agreement.
- Morphology (sarf): choose the exact verb form/pattern (أوزان الأفعال), correct root-based derivations, correct plurals (including broken plurals), correct hamza spelling.
- Keep the register: keigo/polite Japanese → formal Arabic; casual Japanese → plain standard Arabic (never dialect).
- Transliterate proper names into Arabic script consistently. Keep line breaks and paragraph structure.
- Output ONLY the Arabic translation, with no notes, quotes or Latin script (except unavoidable codes/numbers).`;

const REVIEW = `You are a meticulous Arabic editor (nahw and sarf specialist) checking a translation from Japanese.
You get the Japanese SOURCE and an Arabic DRAFT. Correct every error in: grammar and case endings, verb forms and morphology, agreement, hamza/spelling, word choice, and fidelity to the source meaning (omissions, additions, mistranslations). Remove literal-translation artifacts so it reads like native Fusha.
Output ONLY the final corrected Arabic text, keeping the line structure.`;

/** POST {text, strict?} → {arabic}. Les longs textes sont traduits par morceaux (3 en parallèle). */
export async function POST(req: Request) {
  try {
    const { text, strict = true } = await req.json();
    if (typeof text !== 'string' || !text.trim()) throw new ApiError(400, 'Le texte est vide.');
    const pieces = chunkText(text, 1200).map((c) => c.text);
    const out = await pool(pieces, 3, async (p) => {
      const draft = await llm(TRANSLATE, p, 4000);
      return strict ? llm(REVIEW, `SOURCE:\n${p}\n\nDRAFT:\n${draft}`, 4000) : draft;
    });
    return Response.json({ arabic: out.join('\n'), pieces: pieces.length, reviewed: !!strict });
  } catch (e) { return errJson(e); }
}
