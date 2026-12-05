/**
 * Découpage intelligent : coupe aux délimiteurs japonais (。！？ et retours à la ligne),
 * sinon aux virgules (、), et en dernier recours à `max` caractères.
 * Chaque segment garde sa position (start/end) dans le texte d'origine → surlignage et clic précis.
 */
export type Chunk = { text: string; start: number; end: number };

const SENTENCE = /[^。！？!?\n]*[。！？!?]+[」』）)"”]*|[^。！？!?\n]+/g;
const CLAUSE = /[^、，,；;]*[、，,；;]?/g;

export function chunkText(text: string, max = 140): Chunk[] {
  const spans: { s: number; e: number }[] = [];
  const push = (s: number, e: number) => {
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e > s) spans.push({ s, e });
  };
  for (const m of text.matchAll(SENTENCE)) {
    const s0 = m.index!, e0 = s0 + m[0].length;
    if (e0 - s0 <= max) { push(s0, e0); continue; }
    // phrase trop longue : on coupe aux virgules, puis (rarement) à longueur fixe
    let s = s0;
    for (const c of m[0].matchAll(CLAUSE)) {
      if (!c[0]) continue;
      const cs = s0 + c.index!, ce = cs + c[0].length;
      if (ce - s > max && cs > s) { push(s, cs); s = cs; }
    }
    while (e0 - s > max) { push(s, s + max); s += max; }
    push(s, e0);
  }
  const out: Chunk[] = [];
  let cur: { s: number; e: number } | null = null;
  const flush = () => { if (cur) out.push({ text: text.slice(cur.s, cur.e), start: cur.s, end: cur.e }); };
  for (const sp of spans) {
    if (cur && sp.e - cur.s <= max && !text.slice(cur.e, sp.s).includes('\n')) cur.e = sp.e;
    else { flush(); cur = { ...sp }; }
  }
  flush();
  return out;
}

export const readingSeconds = (chars: number, speed = 1) => Math.round(chars / (6 * speed)); // ≈ 360 car./min
export const fmtDuration = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ` : '') + `${Math.floor((s % 3600) / 60)} min ${s % 60} s`;
