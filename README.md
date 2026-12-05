# Nihongo Reader 日本語 · Romaji · العربية

Lecteur japonais en Next.js (App Router, TypeScript, Tailwind, composants style shadcn/ui, Lucide) :
voix japonaise, romaji (Hepburn), furigana, contrôle de grammaire, traduction en arabe standard (Fusha).

## Installation
```bash
npm install
cp .env.example .env.local      # Windows : copy .env.example .env.local
npm run dev                     # http://localhost:3000
```
Production : `npm run build && npm start`. Node 20+ requis.

## Configuration (`.env.local`)
| Fonction | Variables |
|---|---|
| Traduction arabe, vérification et correction grammaticale, kana → kanji | `ANTHROPIC_API_KEY` (+ `ANTHROPIC_MODEL`) **ou** `OPENAI_API_KEY` (+ `OPENAI_MODEL`) ; `LLM_PROVIDER` pour forcer l'un des deux |
| Voix cloud OpenAI | `OPENAI_API_KEY`, `OPENAI_TTS_MODEL` |
| Voix cloud ElevenLabs | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_IDS=id:Nom,id2:Nom2` |
| Voix cloud Azure | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` (ex. `japaneast`) |

**Sans aucune clé** : l'éditeur, le romaji, le furigana, le découpage, les contrôles locaux et la lecture
« Browser (free, ja-JP) » fonctionnent. Les clés ne quittent jamais le serveur (routes `/api/*`).
Une voix japonaise doit être installée sur l'appareil pour le mode navigateur.

## Structure
```
src/
├─ app/
│  ├─ layout.tsx · page.tsx · globals.css
│  └─ api/
│     ├─ analyze/route.ts    kuromoji → tokens, romaji, furigana
│     ├─ tts/route.ts        GET: moteurs configurés · POST: audio MP3 (OpenAI / ElevenLabs / Azure)
│     ├─ translate/route.ts  japonais → arabe Fusha, passe de révision « stricte », texte long par morceaux
│     └─ japanese/route.ts   check / fix (grammaire) / kanji (kana → kanji)
├─ components/
│  ├─ workspace.tsx          page principale (éditeur, vues, grammaire, panneau arabe, historique)
│  ├─ audio-bar.tsx          barre de lecture fixe en bas
│  ├─ use-chunk-player.ts    file de lecture par segments, préchargement, export
│  ├─ text-view.tsx          affichage Japonais / Furigana / Romaji / Côte à côte
│  └─ ui/                    button, slider, switch
└─ lib/  chunker.ts · romaji.ts · rules.ts · japanese.ts · llm.ts · utils.ts
```

## Comment ça marche
- **Découpage** (`chunker.ts`) : coupe à `。！？`, aux retours à la ligne, puis aux `、`, enfin à longueur fixe.
  Les segments gardent leur position dans le texte → surlignage et clic sur un mot pour sauter au segment.
- **Lecture** : segment par segment ; moteurs cloud préchargent les 2 suivants. Navigateur : la pause relance
  le segment (fiable sur mobile). Hauteur (pitch) : moteur navigateur uniquement.
- **Romaji → japonais** : un texte en lettres latines est converti en kana (wanakana) puis lu en ja-JP ;
  « Kana → Kanji (AI) » produit l'écriture kanji/kana naturelle.
- **Arabe** : prompt strict (nahw / sarf, i'rab, accords, pas de calque) + passe de relecture optionnelle.

## Limites connues
- Romaji et furigana sont calculés par dictionnaire (kuromoji) : les lectures ambiguës (ex. 今日 きょう/こんにち)
  peuvent être inexactes. Affichage limité aux 120 000 premiers caractères (la lecture n'est pas limitée).
- Le contrôle grammatical et la traduction sont faits par un LLM : très bons, mais pas garantis à 100 %.
  Relisez les textes importants.
- L'export audio exige un moteur cloud ; « Tout » concatène les MP3 de chaque segment.
- Le surlignage suit le segment en cours (pas chaque mot).
