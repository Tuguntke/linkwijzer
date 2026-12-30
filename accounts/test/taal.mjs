// Controleert zonder browser of elke tekst uit de scripts en de server een Engelse vertaling heeft. Vaste HTML controleert alles.mjs.
import { readFileSync } from 'node:fs';
const lees = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
export const EN = (() => { const w = {}; const s = lees('app/taal.js'); return Function(s.slice(s.indexOf('const EN={'), s.indexOf('\n};\n') + 3) + 'return EN')(w); })();
export const gebruikt = new Set();
for (const [f, start] of [['app/account.js', 0], ['../index.html', 1]]) {
  let s = lees(f); if (start) s = s.slice(s.indexOf('\n<script>'));
  for (const m of s.matchAll(/(?<![\w$.])T\(/g)) { // eerste argument, tot de komma of het haakje op hetzelfde niveau
    let i = m.index + 2, d = 0, q = '', lit = '';
    for (; i < s.length; i++) { const c = s[i];
      if (q) { if (c === q) { q = ''; if (/\p{L}/u.test(lit)) gebruikt.add(lit); } else lit += c; continue; }
      if (c === "'") { q = c; lit = ''; } else if (c === '(') d++; else if (c === ')') { if (!d--) break; } else if (c === ',' && !d) break; }
  }
  for (const m of s.matchAll(/\blink\('\w+','([^']+)'\)/g)) gebruikt.add(m[1]);
}
for (const m of lees('server/api.js').matchAll(/(?:new Fout\(\d+, |eis\([^\n]*?, |tekst = )(['`])((?:(?!\1).)*\p{L}(?:(?!\1).)*)\1/gu)) if (/[. ]/.test(m[2])) gebruikt.add(m[2].replace('${MAX_PASSKEYS}', '10'));
export const ontbreekt = [...gebruikt].filter(k => !Object.hasOwn(EN, k));
const gaten = s => (s.match(/\{\d\}/g) || []).sort().join(), tags = s => (s.match(/<\/?\w+/g) || []).sort().join();
export const ongelijk = Object.entries(EN).filter(([a, b]) => gaten(a) !== gaten(b) || tags(a) !== tags(b)).map(([a]) => a);
if (process.argv[1]?.endsWith('taal.mjs')) { console.log(JSON.stringify({ ontbreekt, ongelijk }, null, 1)); process.exitCode = ontbreekt.length || ongelijk.length ? 1 : 0; }
