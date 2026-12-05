'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Chunk } from '@/lib/chunker';

export type PState = 'idle' | 'loading' | 'playing' | 'paused';
export interface PlayerOpts { chunks: Chunk[]; engine: string; voice: string; speed: number; pitch: number; volume: number; onError: (m: string) => void }

/**
 * Lecture segment par segment.
 * - engine === 'browser' : speechSynthesis ja-JP (gratuit). La pause = arrêt + reprise du segment (fiable sur mobile).
 * - sinon : /api/tts → <audio>, avec préchargement des 2 segments suivants.
 */
export function useChunkPlayer(o: PlayerOpts) {
  const ref = useRef(o); ref.current = o;
  const [idx, setIdx] = useState(0);
  const [state, setState] = useState<PState>('idle');
  const [jaVoices, setJaVoices] = useState<SpeechSynthesisVoice[]>([]);
  const gen = useRef(0), idxRef = useRef(0), audio = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<number, { k: string; p: Promise<string> }>());
  const stateRef = useRef<PState>('idle'); stateRef.current = state;

  useEffect(() => {
    audio.current = new Audio();
    const c = cache.current;
    const a = audio.current;
    return () => { a.pause(); c.forEach((v) => v.p.then(URL.revokeObjectURL).catch(() => {})); c.clear(); speechSynthesis?.cancel(); };
  }, []);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const f = () => setJaVoices(speechSynthesis.getVoices().filter((v) => /^ja/i.test(v.lang)));
    f(); speechSynthesis.addEventListener('voiceschanged', f);
    return () => speechSynthesis.removeEventListener('voiceschanged', f);
  }, []);

  const getUrl = useCallback((i: number) => {
    const { engine, voice, chunks } = ref.current;
    const t = chunks[i]?.text ?? '';
    const k = `${engine}|${voice}|${t}`;
    const hit = cache.current.get(i);
    if (hit && hit.k === k) return hit.p;
    hit?.p.then(URL.revokeObjectURL).catch(() => {});
    const p = (async () => {
      const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: engine, voice, text: t }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({ error: r.statusText }))).error || 'Échec de la synthèse vocale');
      return URL.createObjectURL(await r.blob());
    })();
    p.catch(() => { if (cache.current.get(i)?.p === p) cache.current.delete(i); });
    cache.current.set(i, { k, p });
    return p;
  }, []);

  const silence = () => { speechSynthesis?.cancel(); audio.current?.pause(); };

  const playChunk = useCallback(async (i: number) => {
    const o = ref.current;
    if (i >= o.chunks.length) { gen.current++; setState('idle'); idxRef.current = 0; setIdx(0); return; }
    const g = ++gen.current;
    idxRef.current = i; setIdx(i); silence();
    if (o.engine === 'browser') {
      if (!('speechSynthesis' in window)) { o.onError('Ce navigateur ne prend pas en charge speechSynthesis.'); setState('idle'); return; }
      const u = new SpeechSynthesisUtterance(o.chunks[i].text);
      u.lang = 'ja-JP';
      const v = speechSynthesis.getVoices().find((x) => x.voiceURI === o.voice) ?? speechSynthesis.getVoices().find((x) => /^ja/i.test(x.lang));
      if (!v) { o.onError('Aucune voix japonaise (ja-JP) installée sur cet appareil. Installez-en une dans les réglages système, ou utilisez un moteur cloud.'); setState('idle'); return; }
      u.voice = v; u.lang = v.lang; u.rate = o.speed; u.pitch = o.pitch; u.volume = o.volume;
      u.onend = () => { if (g === gen.current) playChunk(i + 1); };
      u.onerror = (e) => { if (g !== gen.current || e.error === 'interrupted' || e.error === 'canceled') return; o.onError(`Erreur de lecture : ${e.error}`); setState('idle'); };
      setState('playing'); speechSynthesis.speak(u);
      return;
    }
    setState('loading');
    try {
      const url = await getUrl(i);
      if (g !== gen.current) return;
      const a = audio.current!;
      a.src = url; a.playbackRate = o.speed; a.preservesPitch = true; a.volume = o.volume;
      a.onended = () => { if (g === gen.current) playChunk(i + 1); };
      await a.play();
      if (g !== gen.current) return;
      setState('playing');
      for (const n of [i + 1, i + 2]) if (n < o.chunks.length) getUrl(n).catch(() => {}); // préchargement
      for (const [k, v] of cache.current) if (k < i - 1) { v.p.then(URL.revokeObjectURL).catch(() => {}); cache.current.delete(k); }
    } catch (e) {
      if (g !== gen.current) return;
      setState('idle'); o.onError(e instanceof Error ? e.message : 'Erreur audio');
    }
  }, [getUrl]);

  // réglages en direct
  useEffect(() => { const a = audio.current; if (a) { a.playbackRate = o.speed; a.volume = o.volume; } }, [o.speed, o.volume]);
  useEffect(() => { // navigateur : l'effet n'est audible qu'au segment suivant → on relance le segment courant
    if (o.engine !== 'browser' || stateRef.current !== 'playing') return;
    const t = setTimeout(() => playChunk(idxRef.current), 350);
    return () => clearTimeout(t);
  }, [o.speed, o.pitch, o.voice, o.volume, o.engine, playChunk]);

  const play = useCallback(() => {
    if (!ref.current.chunks.length) return ref.current.onError('Le texte est vide.');
    if (stateRef.current === 'paused' && ref.current.engine !== 'browser' && audio.current?.src) { audio.current.play(); setState('playing'); return; }
    playChunk(Math.min(idxRef.current, ref.current.chunks.length - 1));
  }, [playChunk]);
  const pause = useCallback(() => { if (ref.current.engine === 'browser') { gen.current++; speechSynthesis.cancel(); } else audio.current?.pause(); setState('paused'); }, []);
  const stop = useCallback(() => { gen.current++; silence(); setState('idle'); }, []);
  const jump = useCallback((i: number) => {
    const n = Math.max(0, Math.min(ref.current.chunks.length - 1, i));
    if (stateRef.current === 'playing' || stateRef.current === 'loading') playChunk(n);
    else { gen.current++; silence(); idxRef.current = n; setIdx(n); setState('idle'); }
  }, [playChunk]);

  const save = (url: string, name: string) => { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); };
  const downloadChunk = useCallback(async () => {
    if (ref.current.engine === 'browser') return ref.current.onError('L’export audio nécessite un moteur cloud (OpenAI, ElevenLabs ou Azure).');
    try { save(await getUrl(idxRef.current), `japonais-${idxRef.current + 1}.mp3`); } catch (e) { ref.current.onError((e as Error).message); }
  }, [getUrl]);
  const downloadAll = useCallback(async (progress: (done: number, total: number) => void) => {
    if (ref.current.engine === 'browser') return ref.current.onError('L’export audio nécessite un moteur cloud (OpenAI, ElevenLabs ou Azure).');
    try {
      const n = ref.current.chunks.length, parts: Blob[] = [];
      for (let i = 0; i < n; i++) { progress(i, n); parts.push(await (await fetch(await getUrl(i))).blob()); }
      progress(n, n);
      const url = URL.createObjectURL(new Blob(parts, { type: 'audio/mpeg' }));
      save(url, 'japonais-complet.mp3'); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { ref.current.onError((e as Error).message); }
  }, [getUrl]);

  return { idx, state, jaVoices, play, pause, stop, jump, next: () => jump(idxRef.current + 1), prev: () => jump(idxRef.current - 1), downloadChunk, downloadAll };
}
export type Player = ReturnType<typeof useChunkPlayer>;
