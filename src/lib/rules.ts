/** Contrôles locaux rapides (sans IA) : signalent les formes suspectes les plus courantes. */
export type Issue = { quote: string; issue: string; suggestion: string; severity: 'error' | 'warning' | 'style' };
export function localChecks(text: string): Issue[] {
  const out: Issue[] = [];
  for (const m of text.matchAll(/[^。！？\n]{0,6}([をがはにでと])\1[^。！？\n]{0,6}/g))
    out.push({ quote: m[0], issue: `Particule « ${m[1]} » répétée`, suggestion: 'Supprimez le doublon.', severity: 'error' });
  const polite = /(です|ます|でした|ました|ません)[。！？]/.test(text);
  const plain = /([^でま]だ|である|った|ない)[。！？]/.test(text);
  if (polite && plain)
    out.push({ quote: '', issue: 'Registres mélangés (です/ます et だ/である)', suggestion: 'Uniformisez le niveau de politesse.', severity: 'warning' });
  if (/[^。！？\n」』）)]\s*$/.test(text.trim()) && /[\u3040-\u30ff\u4e00-\u9fff]$/.test(text.trim()))
    out.push({ quote: text.trim().slice(-8), issue: 'La dernière phrase ne se termine pas par une ponctuation', suggestion: 'Ajoutez 。', severity: 'style' });
  return out;
}
