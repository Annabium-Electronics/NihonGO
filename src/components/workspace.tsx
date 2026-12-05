'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { AlertTriangle, ClipboardPaste, Copy, History, Languages, Loader2, Minus, Moon, Plus, Sparkles, SpellCheck, Sun, Trash2, Undo2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { chunkText, fmtDuration, readingSeconds } from '@/lib/chunker';
import { looksLikeRomaji, romajiToKana } from '@/lib/romaji';
import { localChecks, type Issue } from '@/lib/rules';
import { useChunkPlayer } from './use-chunk-player';
import AudioBar, { voiceOptions, type Provider } from './audio-bar';
import TextView, { type Tok, type View } from './text-view';

type Hist = { id: string; ts: number; text: string };
const LS = { hist: 'nr-history', set: 'nr-settings', draft: 'nr-draft' };
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') as T; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } };

async function api<T = any>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Erreur ${r.status}`);
  return j;
}

export default function Workspace() {
  const { resolvedTheme, setTheme } = useTheme();
  const [text, setText] = useState('');
  const [view, setView] = useState<View>('jp');
  const [tokens, setTokens] = useState<Tok[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [arabic, setArabic] = useState('');
  const [strict, setStrict] = useState(true);
  const [fs, setFs] = useState(22);
  const [busy, setBusy] = useState<string | null>(null);
  const [undo, setUndo] = useState<string | null>(null);
  const [hist, setHist] = useState<Hist[]>([]);
  const [showHist, setShowHist] = useState(false);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [engine, setEngine] = useState('browser');
  const [voice, setVoice] = useState('');
  const [speed, setSpeed] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [volume, setVolume] = useState(1);
  const [ready, setReady] = useState(false);

  const romaji = looksLikeRomaji(text);
  const speakText = useMemo(() => (romaji ? romajiToKana(text) : text), [text, romaji]);
  const chunks = useMemo(() => chunkText(speakText, engine === 'browser' ? 120 : 260), [speakText, engine]);
  const onError = useCallback((m: string) => toast.error(m), []);
  const player = useChunkPlayer({ chunks, engine, voice, speed, pitch, volume, onError });

  // ---- chargement initial : réglages, brouillon, historique, moteurs TTS configurés
  useEffect(() => {
    const s = load<any>(LS.set, {});
    if (s.engine) setEngine(s.engine); if (s.voice) setVoice(s.voice);
    if (s.speed) setSpeed(s.speed); if (s.pitch) setPitch(s.pitch); if (s.volume != null) setVolume(s.volume);
    if (s.fs) setFs(s.fs); if (s.view) setView(s.view); if (s.strict != null) setStrict(s.strict);
    setText(load<string>(LS.draft, '')); setHist(load<Hist[]>(LS.hist, []));
    fetch('/api/tts').then((r) => r.json()).then((j) => setProviders(j.providers ?? [])).catch(() => {}).finally(() => setReady(true));
  }, []);
  useEffect(() => { if (ready) save(LS.set, { engine, voice, speed, pitch, volume, fs, view, strict }); }, [ready, engine, voice, speed, pitch, volume, fs, view, strict]);
  useEffect(() => { // brouillon + historique (anti-rebond)
    if (!ready) return;
    const t = setTimeout(() => {
      save(LS.draft, text);
      if (!text.trim()) return;
      const id = text.trim().slice(0, 40);
      setHist((h) => { const n = [{ id, ts: Date.now(), text }, ...h.filter((x) => x.id !== id)].slice(0, 10); save(LS.hist, n); return n; });
    }, 1500);
    return () => clearTimeout(t);
  }, [ready, text]);
  useEffect(() => { // voix valide pour le moteur choisi
    const v = voiceOptions(engine, player, providers);
    if (v.length && !v.some((x) => x.id === voice)) setVoice(v[0].id);
  }, [engine, voice, providers, player.jaVoices]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && engine !== 'browser' && !providers.some((p) => p.id === engine)) setEngine('browser'); }, [ready, engine, providers]);

  // ---- analyse (romaji + furigana) avec anti-rebond
  useEffect(() => {
    if (!speakText.trim()) { setTokens([]); return; }
    const ac = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: speakText }), signal: ac.signal });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setTokens(j.tokens);
        if (speakText.length > 120_000) toast.info('Furigana/romaji display covers the first 120,000 characters (playback is unaffected).');
      } catch (e) { if ((e as Error).name !== 'AbortError') { setTokens([]); toast.error(`Analysis failed: ${(e as Error).message}`); } }
    }, 700);
    return () => { clearTimeout(t); ac.abort(); };
  }, [speakText]);

  const run = async (label: string, fn: () => Promise<void>) => {
    if (!speakText.trim()) return toast.error('Enter some text first.');
    setBusy(label);
    try { await fn(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };
  const check = () => run('check', async () => {
    const local = localChecks(speakText);
    let ai: Issue[] = [];
    try { ai = (await api<{ issues: Issue[] }>('/api/japanese', { mode: 'check', text: speakText })).issues; }
    catch (e) { toast.warning(`AI check unavailable (${(e as Error).message}). Showing local checks only.`); }
    const all = [...local, ...ai]; setIssues(all);
    if (!all.length) toast.success('No grammar or conjugation issue found.');
  });
  const fix = () => run('fix', async () => {
    const j = await api<{ text: string }>('/api/japanese', { mode: 'fix', text: speakText });
    setUndo(text); setText(j.text); setIssues([]); toast.success('Grammar & conjugation polished.');
  });
  const toKanji = () => run('kanji', async () => {
    const j = await api<{ text: string }>('/api/japanese', { mode: 'kanji', text: speakText });
    setUndo(text); setText(j.text); toast.success('Converted to kanji–kana text.');
  });
  const translate = () => run('translate', async () => {
    const j = await api<{ arabic: string }>('/api/translate', { text: speakText, strict });
    setArabic(j.arabic);
  });

  const paste = async () => {
    try { const t = await navigator.clipboard.readText(); if (!t) return toast.error('The clipboard is empty.'); setText((x) => x + t); }
    catch { toast.error('Clipboard access was denied. Paste with Ctrl/Cmd+V instead.'); }
  };
  const morphemes = tokens.length ? tokens.filter((t) => !/^[\s\p{P}\p{S}]+$/u.test(t.s)).length : 0;
  const seg = (v: View, l: string) => (
    <button key={v} onClick={() => setView(v)} className={`rounded px-2.5 py-1 text-xs ${view === v ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>{l}</button>
  );

  return (
    <div className="min-h-screen pb-52">
      <header className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3">
        <h1 className="flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-primary" />Nihongo Reader <span className="text-sm font-normal text-muted-foreground">日本語 · Romaji · العربية</span></h1>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label="History" onClick={() => setShowHist((s) => !s)}><History className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>{resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>
        </div>
      </header>

      {showHist && (
        <div className="mx-auto mb-3 max-w-[1600px] px-4">
          <div className="rounded-lg border border-border bg-card p-2 text-sm">
            {hist.length ? hist.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-accent">
                <button className="truncate text-left" onClick={() => { setText(h.text); setShowHist(false); }}>{h.text.slice(0, 80).replace(/\n/g, ' ')}</button>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">{new Date(h.ts).toLocaleString()}
                  <button aria-label="Delete" onClick={() => setHist((x) => { const n = x.filter((y) => y.id !== h.id); save(LS.hist, n); return n; })}><Trash2 className="h-3.5 w-3.5" /></button></span>
              </div>
            )) : <p className="p-2 text-muted-foreground">No recent sessions yet.</p>}
          </div>
        </div>
      )}

      <main className="mx-auto grid max-w-[1600px] gap-4 px-4 lg:grid-cols-2">
        {/* ---- Panneau gauche : japonais / romaji ---- */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={paste}><ClipboardPaste className="h-3.5 w-3.5" />Paste from clipboard</Button>
            <Button variant="outline" size="sm" onClick={() => { setText(''); setIssues([]); setArabic(''); player.stop(); }}><Trash2 className="h-3.5 w-3.5" />Clear</Button>
            {undo !== null && <Button variant="ghost" size="sm" onClick={() => { setText(undo); setUndo(null); }}><Undo2 className="h-3.5 w-3.5" />Undo change</Button>}
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">
              {text.length.toLocaleString()} chars · {(morphemes || (text.trim() ? text.trim().split(/\s+/).length : 0)).toLocaleString()} {morphemes ? 'morphemes' : 'words'} · ≈ {fmtDuration(readingSeconds(speakText.length, speed))}
            </span>
          </div>
          <textarea dir="auto" lang="ja" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
            placeholder="日本語を入力 · Paste Japanese (any length) or type romaji, e.g. “konnichiwa, genki desu ka?”"
            className="h-56 w-full resize-y rounded-md border border-border bg-background p-3 text-lg leading-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          {romaji && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/10 p-2 text-sm">
              <Wand2 className="h-4 w-4 text-primary" />Romaji detected — it is read aloud as: <b className="font-normal">{speakText.slice(0, 40)}{speakText.length > 40 ? '…' : ''}</b>
              <Button size="sm" variant="outline" onClick={() => { setUndo(text); setText(speakText); }}>Convert to kana</Button>
              <Button size="sm" onClick={toKanji} disabled={!!busy}>{busy === 'kanji' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Kana → Kanji (AI)</Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1 w-fit">
            {seg('jp', '日本語')}{seg('furi', 'Furigana')}{seg('romaji', 'Romaji')}{seg('inter', 'Side-by-side')}
          </div>
          <div className="max-h-[38vh] min-h-24 overflow-auto rounded-md border border-border bg-background">
            <TextView tokens={tokens} chunks={chunks} text={speakText} view={view} current={player.idx} playing={player.state !== 'idle'} onJump={player.jump} />
          </div>
          <div className="space-y-2 rounded-md border border-border p-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1 text-sm font-medium"><SpellCheck className="h-4 w-4" />Grammar & conjugation</span>
              <Button size="sm" variant="outline" onClick={check} disabled={!!busy}>{busy === 'check' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Check</Button>
              <Button size="sm" onClick={fix} disabled={!!busy}>{busy === 'fix' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Fix Grammar & Conjugation</Button>
              {!romaji && <Button size="sm" variant="ghost" onClick={toKanji} disabled={!!busy}>{busy === 'kanji' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Kana → Kanji (AI)</Button>}
            </div>
            {issues.length > 0 && (
              <ul className="max-h-40 space-y-1 overflow-auto text-sm">
                {issues.map((i, k) => (
                  <li key={k} className="flex gap-2 rounded bg-muted p-1.5">
                    <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${i.severity === 'error' ? 'text-destructive' : 'text-amber-500'}`} />
                    <span>{i.quote && <b className="mr-1">「{i.quote}」</b>}{i.issue}{i.suggestion && <span className="text-muted-foreground"> → {i.suggestion}</span>}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* ---- Panneau droit : arabe ---- */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={translate} disabled={!!busy}>{busy === 'translate' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}Translate to Arabic</Button>
            <label className="flex items-center gap-2 text-sm"><Switch checked={strict} onCheckedChange={setStrict} />Strict linguistic review</label>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="icon" aria-label="Smaller text" onClick={() => setFs((s) => Math.max(14, s - 2))}><Minus className="h-4 w-4" /></Button>
              <span className="w-8 text-center text-xs tabular-nums">{fs}</span>
              <Button variant="ghost" size="icon" aria-label="Larger text" onClick={() => setFs((s) => Math.min(48, s + 2))}><Plus className="h-4 w-4" /></Button>
              <Button variant="outline" size="sm" disabled={!arabic} onClick={() => { navigator.clipboard.writeText(arabic).then(() => toast.success('Copied.'), () => toast.error('Copy failed.')); }}><Copy className="h-3.5 w-3.5" />Copy</Button>
            </div>
          </div>
          <div dir="rtl" lang="ar" style={{ fontSize: fs }} className="ar min-h-[22rem] whitespace-pre-wrap rounded-md border border-border bg-background p-4 text-right">
            {busy === 'translate' ? <span className="text-muted-foreground" dir="ltr">Translating{strict ? ' and reviewing' : ''}… long texts are processed in parts.</span> : arabic || <span className="text-muted-foreground">الترجمة العربية الفصحى تظهر هنا</span>}
          </div>
          <p className="text-xs text-muted-foreground">AI translation in Modern Standard Arabic. Even with the strict review pass, always proofread important or published texts.</p>
        </section>
      </main>

      <AudioBar p={player} total={chunks.length} providers={providers} engine={engine} setEngine={setEngine} voice={voice} setVoice={setVoice}
        speed={speed} setSpeed={setSpeed} pitch={pitch} setPitch={setPitch} volume={volume} setVolume={setVolume} />
    </div>
  );
}
