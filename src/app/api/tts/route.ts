import { ApiError, errJson } from '@/lib/llm';
export const runtime = 'nodejs';
export const maxDuration = 60;

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));

/** GET → fournisseurs TTS configurés (jamais les clés). */
export async function GET() {
  const providers: { id: string; label: string; voices: { id: string; name: string }[] }[] = [];
  const e = process.env;
  if (e.OPENAI_API_KEY) providers.push({ id: 'openai', label: 'OpenAI TTS', voices: ['alloy', 'ash', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'].map((v) => ({ id: v, name: v })) });
  if (e.ELEVENLABS_API_KEY) providers.push({ id: 'elevenlabs', label: 'ElevenLabs', voices: (e.ELEVENLABS_VOICE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [id, name] = s.split(':'); return { id, name: name || id }; }) });
  if (e.AZURE_SPEECH_KEY) providers.push({ id: 'azure', label: 'Azure Speech', voices: ['Nanami', 'Keita', 'Aoi', 'Daichi', 'Mayu', 'Naoki', 'Shiori'].map((n) => ({ id: `ja-JP-${n}Neural`, name: n })) });
  return Response.json({ providers });
}

/** POST {provider, voice, text} → audio/mpeg */
export async function POST(req: Request) {
  try {
    const { provider, voice, text } = await req.json();
    if (typeof text !== 'string' || !text.trim()) throw new ApiError(400, 'Le texte est vide.');
    if (text.length > 4000) throw new ApiError(400, 'Segment trop long (4000 caractères max).');
    const e = process.env;
    let r: Response;
    if (provider === 'openai') {
      if (!e.OPENAI_API_KEY) throw new ApiError(503, 'OPENAI_API_KEY manquante.');
      const model = e.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts';
      r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { authorization: `Bearer ${e.OPENAI_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, voice: voice || 'alloy', input: text, response_format: 'mp3', ...(model.startsWith('gpt-4o') ? { instructions: 'Read in natural, clear Japanese with correct pitch accent.' } : {}) }),
      });
    } else if (provider === 'elevenlabs') {
      if (!e.ELEVENLABS_API_KEY) throw new ApiError(503, 'ELEVENLABS_API_KEY manquante.');
      if (!voice) throw new ApiError(400, 'Aucune voix ElevenLabs (ELEVENLABS_VOICE_IDS).');
      r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': e.ELEVENLABS_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
      });
    } else if (provider === 'azure') {
      if (!e.AZURE_SPEECH_KEY) throw new ApiError(503, 'AZURE_SPEECH_KEY manquante.');
      const v = voice || 'ja-JP-NanamiNeural';
      r = await fetch(`https://${e.AZURE_SPEECH_REGION || 'japaneast'}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': e.AZURE_SPEECH_KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3' },
        body: `<speak version="1.0" xml:lang="ja-JP"><voice name="${xml(v)}">${xml(text)}</voice></speak>`,
      });
    } else throw new ApiError(400, 'Fournisseur TTS inconnu.');
    if (!r.ok) {
      const hint = r.status === 401 || r.status === 403 ? 'clé API refusée' : r.status === 429 ? 'quota ou limite de débit dépassé' : `erreur ${r.status}`;
      throw new ApiError(r.status === 401 || r.status === 429 ? r.status : 502, `TTS ${provider} : ${hint}.`);
    }
    return new Response(r.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
  } catch (err) { return errJson(err); }
}
