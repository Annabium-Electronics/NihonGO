import { toKana } from 'wanakana';
/** Texte écrit en lettres latines (romaji) sans aucun caractère japonais. */
export function looksLikeRomaji(t: string) {
  const letters = (t.match(/[A-Za-z]/g) || []).length;
  const jp = (t.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) || []).length;
  return letters >= 3 && jp === 0;
}
/** Romaji → kana (minuscules → hiragana, MAJUSCULES → katakana). */
export const romajiToKana = (t: string) => toKana(t, { IMEMode: true });
