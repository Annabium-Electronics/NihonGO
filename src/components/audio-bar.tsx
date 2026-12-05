'use client';
import { useState } from 'react';
import { Download, Loader2, Pause, Play, SkipBack, SkipForward, Square, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import type { Player } from './use-chunk-player';

export interface Provider { id: string; label: string; voices: { id: string; name: string }[] }
interface Props {
  p: Player; total: number; providers: Provider[];
  engine: string; setEngine: (s: string) => void; voice: string; setVoice: (s: string) => void;
  speed: number; setSpeed: (n: number) => void; pitch: number; setPitch: (n: number) => void; volume: number; setVolume: (n: number) => void;
}
const sel = 'h-8 max-w-[11rem] rounded-md border border-border bg-background px-2 text-xs';

export function voiceOptions(engine: string, p: Player, providers: Provider[]) {
  return engine === 'browser' ? p.jaVoices.map((v) => ({ id: v.voiceURI, name: `${v.name} (${v.lang})` })) : providers.find((x) => x.id === engine)?.voices ?? [];
}

/** Barre de lecture fixe en bas : transport, progression par segments, réglages, export. */
export default function AudioBar(a: Props) {
  const { p, total } = a;
  const [dl, setDl] = useState<string | null>(null);
  const playing = p.state === 'playing' || p.state === 'loading';
  const voices = voiceOptions(a.engine, p, a.providers);
  const cloud = a.engine !== 'browser';
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto max-w-[1600px] space-y-2 px-3 py-2">
        <div className="flex items-center gap-3">
          <span className="w-28 shrink-0 text-xs tabular-nums text-muted-foreground">Chunk {total ? p.idx + 1 : 0} of {total}</span>
          <Slider aria-label="Position" min={0} max={Math.max(0, total - 1)} step={1} value={[p.idx]} disabled={!total} onValueChange={([v]) => p.jump(v)} />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="icon" aria-label="Previous chunk" onClick={p.prev}><SkipBack className="h-4 w-4" /></Button>
            <Button size="lg" aria-label={playing ? 'Pause' : 'Play'} onClick={() => (playing ? p.pause() : p.play())}>
              {p.state === 'loading' ? <Loader2 className="h-5 w-5 animate-spin" /> : playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </Button>
            <Button variant="ghost" size="icon" aria-label="Stop" onClick={p.stop}><Square className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" aria-label="Next chunk" onClick={p.next}><SkipForward className="h-4 w-4" /></Button>
          </div>
          <label className="flex items-center gap-1.5 text-xs">Engine
            <select className={sel} value={a.engine} onChange={(e) => a.setEngine(e.target.value)}>
              <option value="browser">Browser (free, ja-JP)</option>
              {a.providers.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs">Voice
            <select className={sel} value={a.voice} onChange={(e) => a.setVoice(e.target.value)}>
              {voices.length ? voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>) : <option value="">No voice found</option>}
            </select>
          </label>
          <label className="flex w-36 items-center gap-2 text-xs">Speed {a.speed.toFixed(1)}×
            <Slider min={0.5} max={2} step={0.1} value={[a.speed]} onValueChange={([v]) => a.setSpeed(v)} />
          </label>
          <label className={`flex w-36 items-center gap-2 text-xs ${cloud ? 'opacity-40' : ''}`} title={cloud ? 'Pitch is only supported by the browser engine' : ''}>Pitch {a.pitch.toFixed(1)}
            <Slider min={0.5} max={2} step={0.1} value={[a.pitch]} disabled={cloud} onValueChange={([v]) => a.setPitch(v)} />
          </label>
          <label className="flex w-28 items-center gap-2 text-xs"><Volume2 className="h-4 w-4 shrink-0" />
            <Slider min={0} max={1} step={0.05} value={[a.volume]} onValueChange={([v]) => a.setVolume(v)} />
          </label>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" disabled={!total} onClick={p.downloadChunk}><Download className="h-3.5 w-3.5" />Chunk</Button>
            <Button variant="outline" size="sm" disabled={!total || !!dl} onClick={async () => { await p.downloadAll((d, n) => setDl(`${d}/${n}`)); setDl(null); }}>
              {dl ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{dl}</> : <><Download className="h-3.5 w-3.5" />All</>}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
