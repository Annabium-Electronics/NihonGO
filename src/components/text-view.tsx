'use client';
import { useEffect, useMemo, useRef } from 'react';
import type { Chunk } from '@/lib/chunker';
import { cn } from '@/lib/utils';

export type Tok = { s: string; o: number; ro: string; f?: { t: string; r?: string }[] };
export type View = 'jp' | 'furi' | 'romaji' | 'inter';
const PUNCT = /^[\s\p{P}\p{S}]+$/u;

/** Affichage synchronisé : kanji/kana, furigana, romaji ou interlinéaire. Cliquer un mot saute à son segment. */
export default function TextView({ tokens, chunks, text, view, current, playing, onJump }: {
  tokens: Tok[]; chunks: Chunk[]; text: string; view: View; current: number; playing: boolean; onJump: (i: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chunkOf = useMemo(() => {
    const m: number[] = []; let c = 0;
    for (const t of tokens) { while (c < chunks.length - 1 && t.o >= chunks[c].end) c++; m.push(c); }
    return m;
  }, [tokens, chunks]);
  useEffect(() => {
    if (!playing) return;
    box.current?.querySelector(`[data-chunk="${current}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [current, playing]);

  if (!text.trim()) return <p className="p-4 text-sm text-muted-foreground">The reading view appears here once you enter some text.</p>;
  if (!tokens.length)
    return (
      <div ref={box} className="space-y-1 p-3 text-lg leading-8">
        {chunks.map((c, i) => <span key={i} data-chunk={i} onClick={() => onJump(i)} className={cn('mr-1 cursor-pointer rounded px-0.5 hover:bg-accent', i === current && 'bg-primary/20')}>{c.text}</span>)}
      </div>
    );
  return (
    <div ref={box} className="p-3 text-xl leading-[2.6rem]">
      {tokens.map((t, i) => {
        if (t.s.includes('\n')) return <br key={i} />;
        const cls = cn('cursor-pointer rounded px-px hover:bg-accent', chunkOf[i] === current && 'bg-primary/20');
        const p = { 'data-chunk': chunkOf[i], onClick: () => onJump(chunkOf[i]), className: cls } as const;
        if (view === 'romaji') return <span key={i} {...p}>{t.ro}{PUNCT.test(t.s) ? '' : ' '}</span>;
        if (view === 'furi' && t.f) return <ruby key={i} {...p}>{t.f.map((g, j) => (g.r ? <span key={j}>{g.t}<rt>{g.r}</rt></span> : <span key={j}>{g.t}</span>))}</ruby>;
        if (view === 'inter') return (
          <span key={i} {...p} className={cn(cls, 'mx-px inline-flex flex-col items-center align-top leading-tight')}>
            <span className="text-[0.6rem] text-muted-foreground">{PUNCT.test(t.s) ? '\u00a0' : t.ro}</span><span>{t.s}</span>
          </span>
        );
        return <span key={i} {...p}>{t.s}</span>;
      })}
    </div>
  );
}
