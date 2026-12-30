// Maakt dist/: dezelfde index.html als de gewone Linkwijzer, plus account.js. Stopt met een fout als er iets niet klopt.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url)), bron = join(hier, '..'), uit = join(hier, 'dist');
rmSync(uit, { recursive: true, force: true });
mkdirSync(uit);

// Alleen deze bestanden gaan mee. links.json, thema.json en icons/ horen bij de demo en blijven er bewust buiten.
for (const f of ['fonts', 'manifest.json', 'sw.js', ...readdirSync(bron).filter(f => /^signpost.*\.(png|svg)$/.test(f))]) cpSync(join(bron, f), join(uit, f), { recursive: true });
for (const f of ['taal.js', 'account.js', '404.html']) cpSync(join(hier, 'app', f), join(uit, f));

cpSync(join(hier, 'node_modules/qrcode-generator/dist/qrcode.js'), join(uit, 'qrcode.js')); // MIT-licentie staat bovenin het bestand

// Handleiding, voorwaarden en privacy, in het Nederlands en Engels
const lees = f => readFileSync(join(hier, f), 'utf8');
const versie = /VOORWAARDEN = '(\d{4}-\d\d-\d\d)'/.exec(lees('server/api.js'))?.[1];
if (!versie || !lees('app/account.js').includes(`VOORWAARDEN='${versie}'`)) throw new Error('De versie van de voorwaarden in server/api.js en app/account.js is niet gelijk.');
const { naam, email } = JSON.parse(lees('app/beheerder.json')), veilig = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const persoon = veilig(naam).replace(/\.$/, ''); // de punt van 'Jan J.' is ook de punt van de zin
const post = email && `<a href="mailto:${veilig(email)}">${veilig(email)}</a>`;
const PAGINAS = { handleiding: ['handleiding.html', 'manual.html', 'Handleiding', 'Manual'], voorwaarden: ['voorwaarden.html', 'terms.html', 'Algemene voorwaarden', 'Terms and conditions'], privacy: ['privacy.html', 'privacy-en.html', 'Privacy', 'Privacy'] };
for (const [bestand, p] of Object.entries(PAGINAS)) for (const [i, taal] of ['nl', 'en'].entries()) {
  const beheerder = (i ? `Linkwijzer is run by ${persoon || 'the person who sent you the invitation'}.` : `Linkwijzer wordt beheerd door ${persoon || 'de persoon van wie je de uitnodiging kreeg'}.`)
    + (post ? ` Contact: ${post}.` : '');
  const datum = new Date(versie + 'T12:00:00Z').toLocaleDateString(i ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
  writeFileSync(join(uit, p[i]), `<!doctype html>
<html lang="${taal}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${p[2 + i]} – Linkwijzer</title><link rel="icon" href="signpost.svg" type="image/svg+xml">
<style>:root{color-scheme:light dark}body{margin:0 auto;max-width:640px;padding:16px 16px 48px;font:16px/1.6 system-ui,sans-serif;background:light-dark(#f4efe4,#15202b);color:light-dark(#1f2937,#e8eef4)}h1{font-size:26px;line-height:1.2}h2{font-size:19px;margin:28px 0 6px}a{color:light-dark(#0f5f8a,#7cc4ec)}p,ul,ol{margin:8px 0}li{margin:4px 0}ul,ol{padding-left:24px}nav{display:flex;justify-content:space-between}nav a{padding:10px 0}.let{border-left:4px solid #b4573a;padding:8px 12px;background:light-dark(#fff,#1f2d3a)}.klein{font-size:14px}@media print{nav{display:none}body{background:#fff;color:#000;max-width:none}}</style></head><body>
<nav><a href="/">${i ? 'To Linkwijzer' : 'Naar Linkwijzer'}</a><a href="${p[1 - i]}" lang="${i ? 'nl' : 'en'}">${i ? 'Nederlands' : 'English'}</a></nav>
${lees(`app/paginas/${bestand}.${taal}.html`).replaceAll('{{BEHEERDER}}', beheerder).replaceAll('{{VERSIE}}', datum)}</body></html>
`);
}

const html = readFileSync(join(bron, 'index.html'), 'utf8');
if (!html.includes('window.LW_ACCOUNT')) throw new Error('index.html mist de aansluiting voor accounts.');
if (html.split('\n<script>\n').length !== 2) throw new Error('Precies één ingebed script verwacht in index.html.');
const script = html.split('\n<script>')[1].split('</script>')[0];
if (/\son[a-z]+\s*=\s*["']/i.test(html.replace(script, ''))) throw new Error('Ingebedde event-handlers werken niet met de beveiligingsregels.');
writeFileSync(join(uit, 'index.html'), html.replace('\n<script>\n', '\n<script src="taal.js"></script>\n<script src="account.js"></script>\n<script>\n'));

const hash = createHash('sha256').update(script).digest('base64');
writeFileSync(join(uit, '_headers'), `/*
  Content-Security-Policy: default-src 'none'; script-src 'self' 'sha256-${hash}'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache
`);
console.log('dist/ gemaakt, versie ' + html.match(/APP_VERSION='([\d.]+)'/)[1]);
