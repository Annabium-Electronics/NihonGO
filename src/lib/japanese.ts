import path from 'node:path';
import kuromoji from 'kuromoji';
import { toHiragana, toRomaji } from 'wanakana';

/** s=forme écrite, o=position, ro=romaji (Hepburn), f=segments furigana (si kanji). */
export type Tok = { s: string; o: number; ro: string; f?: { t: string; r?: string }[] };

type Tokenizer = kuromoji.Tokenizer<kuromoji.IpadicFeatures>;
let tk: Promise<Tokenizer> | null = null;
const getTokenizer = () =>
  (tk ??= new Promise<Tokenizer>((res, rej) =>
    kuromoji.builder({ dicPath: path.join(process.cwd(), 'node_modules/kuromoji/dict') }).build((e, t) => (e ? rej(e) : res(t))),
  ));

const KANJI = /[\u4e00-\u9fff々〆]/;
const HIRA = /[\u3041-\u3096]/;

/** Aligne la lecture sur les kanji : 食べる/たべる → [食:た][べる]. */
function furigana(surface: string, reading: string) {
  let pre = '', suf = '', s = surface, r = reading;
  while (s.length > 1 && HIRA.test(s[0]) && r[0] === s[0]) { pre += s[0]; s = s.slice(1); r = r.slice(1); }
  while (s.length > 1 && HIRA.test(s.at(-1)!) && r.at(-1) === s.at(-1)) { suf = s.at(-1) + suf; s = s.slice(0, -1); r = r.slice(0, -1); }
  const seg: { t: string; r?: string }[] = [];
  if (pre) seg.push({ t: pre });
  seg.push({ t: s, r });
  if (suf) seg.push({ t: suf });
  return seg;
}

export async function analyze(text: string): Promise<Tok[]> {
  const t = await getTokenizer();
  const out: Tok[] = [];
  let pos = 0;
  for (const k of t.tokenize(text)) {
    const s = k.surface_form;
    const i = text.indexOf(s, pos);
    const o = i >= 0 ? i : pos;
    pos = o + s.length;
    const hasJp = /[\u3040-\u30ff\u4e00-\u9fff]/.test(s);
    const reading = k.reading && k.reading !== '*' ? toHiragana(k.reading) : hasJp ? toHiragana(s) : s;
    let ro = hasJp ? toRomaji(reading) : s;
    if (k.pos === '助詞') ro = ({ は: 'wa', へ: 'e', を: 'o' } as Record<string, string>)[s] ?? ro; // particules prononcées wa / e / o
    const tok: Tok = { s, o, ro };
    if (KANJI.test(s) && reading !== s) tok.f = furigana(s, reading);
    out.push(tok);
  }
  return out;
}
