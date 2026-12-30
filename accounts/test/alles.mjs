// Test de hele versie met accounts: echte server (wrangler, lokale D1) en Chromium met een nagebootste passkey.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import jsqr from 'jsqr';
import { PNG } from 'pngjs';
import { EN, ontbreekt, ongelijk } from './taal.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const POORT = 8799, URL_ = `http://localhost:${POORT}`, START = 'TEST-START-CODE-0001-ABCD', map = mkdtempSync(join(tmpdir(), 'lw-'));
const bin = 'node_modules/.bin/wrangler', foto = process.env.FOTO, env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
if (existsSync('.dev.vars')) throw new Error('.dev.vars bestaat al; de test zou die overschrijven.');
writeFileSync('.dev.vars', `ORIGIN=${URL_}\nSTART_CODE=${START}\n`);
let server, browser, n = 0; const ok = t => console.log(`ok ${++n} ${t}`);
const sql = q => JSON.parse(execFileSync(bin, ['d1', 'execute', 'linkwijzer', '--local', '--persist-to', map, '--json', '--command', q], { env, stdio: ['ignore', 'pipe', 'ignore'] }))[0].results;
const roep = (m, pad, body, kop = {}) => fetch(`${URL_}/api/${pad}`, { method: m, headers: { ...(m === 'GET' ? {} : { 'Content-Type': 'application/json', Origin: URL_ }), ...kop }, ...(m === 'GET' ? {} : { body: JSON.stringify(body || {}) }) });
const fouten = [], mist = new Set(); // mist: teksten in beeld zonder Engelse vertaling
async function apparaat(prf, breed = 412) {
  const ctx = await browser.newContext({ viewport: { width: breed, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(u => !u.href.startsWith(URL_), r => r.abort());
  await ctx.exposeFunction('meldMist', t => { mist.add(t); }); await ctx.addInitScript(() => { window.LW_MIST = { add: t => window.meldMist(t) }; });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => fouten.push(e.message)); p.on('console', m => { if (/Content Security Policy/i.test(m.text())) fouten.push(m.text()); });
  const c = await ctx.newCDPSession(p); await c.send('WebAuthn.enable');
  const { authenticatorId } = await c.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: prf, isUserVerified: true, automaticPresenceSimulation: true, defaultBackupEligibility: true, defaultBackupState: true } });
  return { ctx, p, c, auth: authenticatorId };
}
const binnen = p => p.waitForFunction(() => /Automatisch opgeslagen in je account/.test(document.querySelector('#status')?.innerText || '') && !document.querySelector('dialog[open]'));
const tik = (p, t) => p.locator('#dAcc').getByRole('button', { name: t, exact: true }).click();
const titel = (p, t) => p.locator('#accT', { hasText: t }).waitFor();
const err = (p, t) => p.locator('#dAcc .err', { hasText: t }).waitFor();
const tegels = p => p.$$eval('#grid a.tile span', x => x.map(y => y.textContent));
const venster = async p => { await p.click('#editBtn'); await p.click('#bar [data-gh]'); await p.locator('#erbij').waitFor(); };
async function erbij(p, url, naam) { await p.locator('#grid [data-slot]').first().click(); await p.fill('#tUrl', url); await p.fill('#tName', naam); await p.click('#fTile button[type=submit]'); await binnen(p); }
async function herstelStap(p) { await titel(p, 'Bewaar je herstelcode'); const code = await p.locator('#dAcc .code').textContent(); await tik(p, 'Klaar'); await err(p, 'Bewaar de code eerst'); await p.check('#heb'); await tik(p, 'Klaar'); return code; }
const overslaan = async (p, t = 'Welkom bij Linkwijzer', k = 'Overslaan') => { await titel(p, t); await tik(p, k); };
const code = async p => { const { data, width, height } = PNG.sync.read(await p.locator('#uit .qr').screenshot()); return jsqr(new Uint8ClampedArray(data), width, height)?.data; };
// Nederlandse tekst die nog in beeld staat terwijl er een andere Engelse tekst voor is
const nederlands = async p => { const t = await p.evaluate(() => { const u = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (e.checkVisibility() && !e.closest('script,style')) u.push(w.currentNode.data.replace(/\s+/g, ' ').trim()); } for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]')) if (e.checkVisibility()) for (const a of ['title', 'aria-label', 'placeholder']) u.push(e.getAttribute(a) || ''); return u; }); return t.filter(x => EN[x] && EN[x] !== x); };
const knip = async (p, naam) => { if (foto) await p.screenshot({ path: join(foto, naam + '.png') }); };
try {
  execFileSync(bin, ['d1', 'migrations', 'apply', 'linkwijzer', '--local', '--persist-to', map], { env, stdio: 'pipe' });
  server = spawn(bin, ['pages', 'dev', '--port', POORT, '--persist-to', map], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = ''; server.stdout.on('data', d => log += d); server.stderr.on('data', d => log += d);
  for (let i = 0; ; i++) { try { if ((await roep('GET', 'kluis')).status === 401) break; } catch { /* nog niet klaar */ } if (i > 100) throw new Error('Server start niet:\n' + log); await new Promise(r => setTimeout(r, 300)); }
  browser = await chromium.launch();

  assert.deepEqual([ontbreekt, ongelijk], [[], []]); ok('elke tekst uit de scripts en de server heeft een Engelse vertaling');

  // --- eerste account (beheerder) ---
  const a = await apparaat(true);
  await a.p.goto(URL_); await titel(a.p, 'Linkwijzer'); await knip(a.p, '1-welkom');
  assert.equal(await a.p.locator('.tile').count(), 0);
  await a.p.keyboard.press('Escape'); await a.p.keyboard.press('Escape'); assert.ok(await a.p.locator('#dAcc').evaluate(d => d.open)); ok('niet ingelogd: welkomstscherm, niet weg te klikken');
  await tik(a.p, 'Account maken'); await a.p.fill('#aCode', 'FOUT-CODE-0000-0000'); await tik(a.p, 'Passkey maken'); await err(a.p, 'Ga eerst akkoord'); await a.p.check('#akk'); await tik(a.p, 'Passkey maken'); await err(a.p, 'klopt niet');
  assert.equal((await a.c.send('WebAuthn.getCredentials', { authenticatorId: a.auth })).credentials.length, 0); assert.equal((await roep('POST', 'registreren/opties', { code: START, voorwaarden: '2020-01-01' })).status, 409); ok('zonder akkoord of met een verkeerde code: geen account en geen losse passkey');
  await a.p.fill('#aCode', START.toLowerCase()); await tik(a.p, 'Passkey maken'); await knip(a.p, '2-herstel');
  let herstelA = await herstelStap(a.p); await overslaan(a.p); await binnen(a.p); await a.p.reload(); await binnen(a.p); assert.match(sql("SELECT v FROM meta WHERE k LIKE 'voorwaarden:%'")[0].v, /^\d{4}-\d\d-\d\d\|\d+$/); assert.deepEqual(await tegels(a.p), ['9292', 'Buienradar', 'NOS', 'Wikipedia']); ok('account maken met passkey en herstelcode; voorbeeldtegels');
  await erbij(a.p, 'https://geheim-voorbeeld.nl/pad', 'Mijn geheim'); await knip(a.p, '3-app'); ok('tegel toevoegen en automatisch opslaan');

  // --- wat staat er op de server? ---
  const k = sql('SELECT * FROM kluizen')[0], alles = JSON.stringify([k, ...sql('SELECT * FROM accounts'), ...sql('SELECT * FROM sleutels'), ...sql('SELECT * FROM passkeys'), ...sql('SELECT * FROM sessies')]);
  assert.equal(k.versie, 2); const ruw = Buffer.from(k.ct, 'base64url').toString('latin1');
  for (const t of ['geheim', 'Mijn', 'buienradar', 'themes', herstelA, herstelA.replace(/-/g, '')]) assert.ok(!alles.includes(t) && !ruw.includes(t), t);
  const cookie = (await a.ctx.cookies()).find(c => c.name === '__Host-lw'); assert.ok(cookie.httpOnly && cookie.secure && cookie.sameSite === 'Strict'); assert.ok(!alles.includes(cookie.value)); ok('server bewaart niets leesbaars, geen herstelcode en geen sessienummer');
  assert.equal(await a.p.evaluate(async () => { const s = await new Promise(o => { const r = indexedDB.open('linkwijzer', 1); r.onsuccess = () => { const q = r.result.transaction('s').objectStore('s').get('sleutel'); q.onsuccess = () => o(q.result); }; }); try { await crypto.subtle.exportKey('raw', s.key); return 'uit te lezen'; } catch { return 'dicht'; } }), 'dicht');
  assert.ok(!(await a.p.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => r.url)))).flat())).some(u => u.includes('/api/'))); ok('sleutel op het apparaat niet uit te lezen; server-antwoorden niet in de cache');

  // --- tweede apparaat, zelfde passkey ---
  const b = await apparaat(true, 1280);
  // De nagebootste passkey kan zijn PRF-geheim niet meenemen, dus dit apparaat is meteen de proef 'passkey zonder bruikbare sleutel'.
  const { credentials } = await a.c.send('WebAuthn.getCredentials', { authenticatorId: a.auth }); await b.c.send('WebAuthn.addCredential', { authenticatorId: b.auth, credential: credentials[0] });
  await b.p.goto(URL_); await tik(b.p, 'Inloggen met passkey'); await titel(b.p, 'Tegels openen'); await b.p.fill('#aZin', 'zomaar iets'); await tik(b.p, 'Openen'); await err(b.p, 'klopt niet');
  await b.p.fill('#aZin', herstelA.toLowerCase().replace(/-/g, ' ')); await tik(b.p, 'Openen'); await binnen(b.p); assert.ok((await tegels(b.p)).includes('Mijn geheim')); await knip(b.p, '4-laptop'); ok('tweede apparaat: passkey zonder sleutel, geopend met herstelcode');
  await erbij(b.p, 'https://van-b.nl', 'Van B'); await a.p.evaluate(() => dispatchEvent(new Event('online'))); await a.p.locator('#grid span', { hasText: 'Van B' }).waitFor(); ok('wijziging komt op het andere apparaat aan');

  // --- tegelijk wijzigen ---
  await a.ctx.setOffline(true); await a.p.locator('#grid [data-slot]').first().click(); await a.p.fill('#tUrl', 'https://offline-a.nl'); await a.p.fill('#tName', 'Offline A'); await a.p.click('#fTile button[type=submit]');
  await erbij(b.p, 'https://tegelijk-b.nl', 'Tegelijk B'); await a.ctx.setOffline(false); await a.p.evaluate(() => dispatchEvent(new Event('online')));
  await a.p.getByRole('button', { name: 'Versie van dit apparaat bewaren' }).waitFor(); await knip(a.p, '5-conflict'); await a.p.getByRole('button', { name: 'Gebruik versie uit je account' }).click(); await binnen(a.p);
  assert.ok((await tegels(a.p)).includes('Tegelijk B') && !(await tegels(a.p)).includes('Offline A')); ok('tegelijk gewijzigd: gebruiker kiest, niets stil overschreven');

  // --- uitnodigen, account zonder PRF met wachtwoordzin ---
  await venster(a.p); await knip(a.p, '6-account'); await tik(a.p, 'Uitnodiging maken'); await a.p.waitForFunction(() => document.querySelector('#uit .code').textContent); const link = await a.p.locator('#uit .code').textContent(); await a.p.locator('#uit .qr svg').waitFor(); assert.equal(await code(a.p), link); await knip(a.p, '7-qr'); await a.p.locator('#dAcc').getByRole('button', { name: 'Sluiten' }).click(); ok('QR-code bevat precies de uitnodigingslink');
  const g = await apparaat(false); await g.p.goto(link); assert.equal(new URL(g.p.url()).hash, ''); await g.p.locator('h3', { hasText: 'Je bent uitgenodigd' }).waitFor(); await knip(g.p, '8-uitgenodigd'); await tik(g.p, 'Ik heb al een account'); await g.p.locator('#in').waitFor(); await g.p.goto('about:blank'); await g.p.goto(link); await tik(g.p, 'Account maken'); await knip(g.p, '9-akkoord'); await g.p.check('#akk'); assert.equal((await g.p.inputValue('#aCode')).length, 19); await tik(g.p, 'Passkey maken');
  await titel(g.p, 'Wachtwoordzin kiezen'); await g.p.fill('#z1', 'kort'); await tik(g.p, 'Verder'); await err(g.p, 'minstens'); for (const z of ['#z1', '#z2']) await g.p.fill(z, 'paard lantaarn soep vlieger'); await tik(g.p, 'Verder');
  await herstelStap(g.p); await titel(g.p, 'Welkom bij'); await knip(g.p, '10-rondleiding');
  for (const [ua, t] of [['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 'Tik in Safari op'], ['Mozilla/5.0 (Linux; Android 16)', 'Open in Chrome het menu'], ['Mozilla/5.0 (Windows NT 10.0)', 'In Chrome en Edge']]) {
    await g.c.send('Emulation.setUserAgentOverride', { userAgent: ua }); await tik(g.p, 'Volgende'); await tik(g.p, 'Volgende'); await g.p.locator('#dAcc p', { hasText: t }).waitFor(); await tik(g.p, 'Vorige'); await tik(g.p, 'Vorige'); }
  for (let i = 0; i < 3; i++) await tik(g.p, 'Volgende'); await tik(g.p, 'Eerste link toevoegen'); await g.p.locator('#dTile[open]').waitFor(); await g.p.locator('#dTile [data-close]').click(); await g.p.reload(); ok('rondleiding: past zich aan het toestel aan, eindigt bij de eerste link en komt niet terug');
  await binnen(g.p); assert.ok(!(await tegels(g.p)).includes('Mijn geheim')); ok('uitnodiging: tweede gebruiker zonder PRF kiest wachtwoordzin, ziet alleen eigen tegels');
  await venster(g.p); assert.equal(await g.p.locator('#nodig').count(), 0); await g.p.locator('#uitl').click(); await tik(g.p, 'Uitloggen'); await titel(g.p, 'Linkwijzer'); assert.deepEqual(await g.p.evaluate(() => Object.keys(localStorage)), []);
  await tik(g.p, 'Inloggen met passkey'); await g.p.fill('#aZin', 'paard lantaarn soep vlieger'); await tik(g.p, 'Openen'); await binnen(g.p); ok('uitloggen wist het apparaat; opnieuw inloggen met passkey en wachtwoordzin');
  const code2 = link.split('=')[1]; assert.equal((await roep('POST', 'registreren/opties', { code: code2 })).status, 403); assert.equal((await roep('POST', 'registreren/opties', { code: START })).status, 403); ok('uitnodiging en startcode werken maar één keer');

  // --- Engels ---
  await a.p.click('#bar [data-gh]'); await tik(a.p, 'Uitnodiging maken'); await a.p.locator('#uit .qr svg').waitFor(); const link2 = await a.p.locator('#uit .code').textContent(); await a.p.locator('#dAcc').getByRole('button', { name: 'Sluiten' }).click();
  const e = await apparaat(true), geenNl = async waar => assert.deepEqual(await nederlands(e.p), [], waar);
  await e.p.goto(link2); await e.p.locator('[data-taal=en]').click(); await e.p.locator('h3', { hasText: 'You have been invited' }).waitFor(); await geenNl('uitnodiging'); await knip(e.p, '11-engels'); assert.equal(await e.p.evaluate(() => document.documentElement.lang), 'en');
  await tik(e.p, 'Create account'); assert.equal((await e.p.inputValue('#aCode')).length, 19); await geenNl('account maken'); await tik(e.p, 'Create passkey'); await err(e.p, 'agree to the terms'); await e.p.check('#akk'); await tik(e.p, 'Create passkey');
  await titel(e.p, 'Save your recovery code'); await geenNl('herstelcode'); await e.p.check('#heb'); await tik(e.p, 'Done');
  for (let i = 0; i < 4; i++) { await e.p.locator('#dAcc .hint', { hasText: `Step ${i + 1} of 4` }).waitFor(); await geenNl('rondleiding ' + i); if (i < 3) await tik(e.p, 'Next'); } await tik(e.p, 'Done');
  await e.p.locator('#status', { hasText: 'Saved automatically' }).waitFor(); assert.ok((await tegels(e.p)).includes('BBC News')); await e.p.click('#editBtn'); await geenNl('bewerken'); await knip(e.p, '12-engels-app');
  await e.p.click('#bar [data-gh]'); await e.p.locator('#erbij').waitFor(); await geenNl('account'); await e.p.locator('#weg').click(); await geenNl('verwijderen'); await tik(e.p, 'Cancel'); await e.p.locator('#erbij').waitFor(); await e.p.locator('#dAcc [data-dicht]').click();
  await e.p.locator('#grid [data-slot]').first().click(); await e.p.locator('#tMore summary').click(); await e.p.locator('#tFast summary').click(); await geenNl('tegel'); await e.p.locator('#dTile [data-close]').click();
  for (const [k, d] of [['[data-newtheme]', '#dTheme'], ['[data-newtab]', '#dTab'], ['[data-backup]', '#dBack']]) { await e.p.click('#bar ' + k); await geenNl(d); await e.p.locator(d + ' [data-close]').click(); }
  assert.equal((await roep('POST', 'registreren/opties', { code: link2.split('=')[1] })).status, 403); ok('Engels gekozen op de uitnodiging: alles van aanmelden tot bewerken is Engels');
  await e.p.click('#helpBtn'); await geenNl('help'); await knip(e.p, '13-help'); await e.p.locator('#dAcc [data-taal=nl]').click(); await binnen(e.p); await e.p.click('#helpBtn'); await titel(e.p, 'Help en taal'); await tik(e.p, 'Rondleiding'); await overslaan(e.p); ok('taal terugzetten naar Nederlands en rondleiding opnieuw via Help');

  // --- gewijzigde voorwaarden ---
  const vw = () => sql("SELECT v FROM meta WHERE k LIKE 'voorwaarden:%' AND v LIKE '2020%'").length; sql("UPDATE meta SET v = '2020-01-01|1' WHERE k LIKE 'voorwaarden:%'"); assert.equal(vw(), 3);
  await e.p.reload(); await titel(e.p, 'De voorwaarden zijn gewijzigd'); await knip(e.p, '14-voorwaarden'); await tik(e.p, 'Later'); await binnen(e.p); assert.equal(vw(), 3); await e.p.reload(); await titel(e.p, 'De voorwaarden zijn gewijzigd'); await tik(e.p, 'Akkoord'); await binnen(e.p); assert.equal(vw(), 2); await e.p.reload(); await binnen(e.p);
  sql("UPDATE meta SET v = (SELECT v FROM meta WHERE k LIKE 'voorwaarden:%' AND v NOT LIKE '2020%') WHERE k LIKE 'voorwaarden:%'"); ok('nieuwe versie van de voorwaarden: app vraagt om akkoord, Later mag');
  await venster(e.p); await e.p.locator('#weg').click(); await tik(e.p, 'Definitief verwijderen'); await titel(e.p, 'Linkwijzer');

  // --- rechtstreekse aanvallen op de server ---
  const cg = (await g.ctx.cookies()).find(c => c.name === '__Host-lw').value, ck = { Cookie: '__Host-lw=' + cg }, ida = k.account;
  assert.equal((await roep('GET', 'kluis')).status, 401); assert.equal((await roep('POST', 'uitnodigingen', {}, ck)).status, 403);
  assert.equal((await roep('POST', 'uitloggen', {}, { ...ck, Origin: 'https://kwaad.example' })).status, 403); assert.equal((await roep('POST', 'uitloggen', {}, { ...ck, 'Content-Type': 'text/plain' })).status, 403);
  assert.equal((await roep('PUT', 'kluis', { account: ida, versie: 1, iv: 'A'.repeat(16), ct: 'A'.repeat(40) }, ck)).status, 400);
  const pa = sql(`SELECT id FROM passkeys WHERE account = '${ida}'`)[0].id; assert.equal((await roep('DELETE', 'passkeys', { id: pa }, ck)).status, 400); assert.equal(sql('SELECT COUNT(*) AS n FROM passkeys')[0].n, 2);
  assert.equal((await roep('PUT', 'sleutels', { sleutel: { soort: 'passkey', ref: pa, zout: '', iv: 'A'.repeat(16), ct: 'A'.repeat(64) } }, ck)).status, 400);
  assert.equal((await roep('POST', 'herstel', { herstel: 'A'.repeat(43) })).status, 403); assert.equal((await roep('PUT', 'kluis', { ct: 'A'.repeat(800000) }, ck)).status, 413); ok('andermans gegevens, verzoeken van andere sites en te grote invoer geweigerd');
  // een onderschepte inlogpoging nog eens gebruiken
  await venster(g.p); const [req] = await Promise.all([g.p.waitForRequest(r => r.url().endsWith('inloggen/klaar')), tik(g.p, 'Nieuwe herstelcode')]); await titel(g.p, 'Tegels openen');
  assert.equal((await roep('POST', 'inloggen/klaar', req.postDataJSON())).status, 400); const v = req.postDataJSON(); v.response.response.signature = v.response.response.signature.slice(0, -6) + 'AAAAAA'; assert.equal((await roep('POST', 'inloggen/klaar', v)).status, 400); ok('inlogpoging herhalen of vervalsen lukt niet');
  await g.p.fill('#aZin', 'paard lantaarn soep vlieger'); await tik(g.p, 'Openen'); await titel(g.p, 'Bewaar je herstelcode'); await tik(g.p, 'Terug'); await g.p.locator('#erbij').waitFor(); ok('nieuwe herstelcode afbreken laat alles zoals het was');
  // oude sessie: gevoelige acties geweigerd
  sql(`UPDATE sessies SET vers = 1 WHERE account <> '${ida}'`); assert.equal((await roep('DELETE', 'account', {}, { Cookie: '__Host-lw=' + (await g.ctx.cookies()).find(c => c.name === '__Host-lw').value })).status, 403); ok('gevoelige acties vragen opnieuw inloggen');

  // --- herstel na verlies van de passkey ---
  const h = await apparaat(true); await h.p.goto(URL_); await tik(h.p, 'Herstelcode gebruiken'); await h.p.fill('#hCode', 'ABCD'.repeat(8)); await tik(h.p, 'Openen'); await err(h.p, 'klopt niet');
  await h.p.fill('#hCode', herstelA); await tik(h.p, 'Openen'); await titel(h.p, 'Nieuwe passkey maken'); await tik(h.p, 'Passkey maken'); await binnen(h.p); assert.ok((await tegels(h.p)).includes('Mijn geheim')); ok('passkey kwijt: herstelcode geeft toegang en een nieuwe passkey');
  await venster(h.p); await h.p.locator('#uitl').click(); await tik(h.p, 'Uitloggen'); await titel(h.p, 'Linkwijzer'); await tik(h.p, 'Inloggen met passkey'); await binnen(h.p); ok('nieuwe passkey opent de tegels zonder wachtwoordzin');
  await venster(h.p); await h.p.locator(`[data-pk="${pa}"]`).click(); await tik(h.p, 'Verwijderen'); await err(h.p, 'Passkey verwijderd'); assert.equal(await h.p.locator('.pk .btn:visible').count(), 0);
  await a.p.evaluate(() => dispatchEvent(new Event('online'))); await a.p.locator('#status', { hasText: 'Je bent uitgelogd' }).waitFor(); await a.p.locator('#sBtns [data-gh]').click(); await titel(a.p, 'Je bent uitgelogd'); await tik(a.p, 'Inloggen met passkey'); await err(a.p, 'hoort niet bij een account'); ok('oude passkey verwijderd: dat apparaat is uitgelogd en kan niet meer inloggen');
  await tik(h.p, 'Nieuwe herstelcode'); const nieuw = await herstelStap(h.p); await err(h.p, 'nieuwe herstelcode werkt'); assert.notEqual(nieuw, herstelA); await h.p.locator('#dAcc').getByRole('button', { name: 'Sluiten' }).click();
  const o = await apparaat(true); await o.p.goto(URL_); await tik(o.p, 'Herstelcode gebruiken'); await o.p.fill('#hCode', herstelA); await tik(o.p, 'Openen'); await err(o.p, 'klopt niet'); await o.p.fill('#hCode', nieuw); await tik(o.p, 'Openen'); await titel(o.p, 'Nieuwe passkey maken'); ok('nieuwe herstelcode werkt, oude niet meer');

  // --- herladen zonder verbinding ---
  await h.p.waitForFunction(() => navigator.serviceWorker.controller); await h.p.reload(); await binnen(h.p); await h.ctx.setOffline(true); await h.p.reload(); await h.p.locator('#status', { hasText: 'Geen verbinding' }).waitFor(); assert.ok((await tegels(h.p)).includes('Mijn geheim')); await h.ctx.setOffline(false); ok('werkt zonder verbinding');

  // --- sleutel op het apparaat gewist, sessie nog geldig ---
  await h.p.evaluate(() => new Promise(o => { const r = indexedDB.open('linkwijzer', 1); r.onsuccess = () => { const t = r.result.transaction('s', 'readwrite'); t.objectStore('s').clear(); t.oncomplete = () => { r.result.close(); o(); }; }; }));
  await h.p.reload(); await h.p.locator('#status', { hasText: 'Je bent uitgelogd' }).waitFor(); await h.p.locator('#sBtns [data-gh]').click(); await titel(h.p, 'Je bent uitgelogd'); await tik(h.p, 'Inloggen met passkey'); await binnen(h.p); ok('sleutel op het apparaat gewist: opnieuw inloggen herstelt dat');

  // --- demo (gewone Linkwijzer): schrijft nooit naar GitHub, laat oude tegels en de oude sleutel niet meespelen ---
  const bron = join(process.cwd(), '..'), web = createServer((q, r) => { try { const f = decodeURIComponent(q.url.split('?')[0]), t = { html: 'text/html', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', js: 'text/javascript' }; const d = readFileSync(join(bron, f === '/' ? 'index.html' : f)); r.setHeader('Content-Type', t[(f === '/' ? 'html' : f.split('.').pop())] || 'application/octet-stream'); r.end(d); } catch { r.statusCode = 404; r.end(); } }).listen(8798);
  const demo = JSON.parse(readFileSync(join(bron, 'links.json'))), nDemo = demo.themes.filter(t => t.tab === demo.tabs[0].id).flatMap(t => t.tiles).length;
  const oud = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), buiten = []; await oud.route(u => u.hostname !== 'localhost', r => { buiten.push(r.request().url()); r.abort(); });
  const op = await oud.newPage(); op.on('pageerror', e => fouten.push('demo: ' + e.message)); await op.goto('http://localhost:8798/thema.json');
  await op.evaluate(() => { const t = (id, name) => ({ v: 1, tabs: [{ id: 'privé', name: 'Privé' }], themes: [{ id: 'g', name: 'Groep', tab: 'privé', tiles: [{ id, name, url: `https://${id}.example/`, color: '#374151' }] }] }); localStorage.setItem('startpagina-state', JSON.stringify(t('oud1', 'Oude tegel'))); localStorage.setItem('startpagina-local', JSON.stringify(t('lok1', 'Lokaal geheim'))); localStorage.setItem('startpagina-dirty', '1'); localStorage.setItem('startpagina-gh', 'github_pat_test'); });
  await op.goto('http://localhost:8798/'); await op.locator('#status', { hasText: 'Voorbeeldlinks' }).waitFor(); assert.equal((await tegels(op)).length, nDemo); assert.ok(!(await tegels(op)).includes('Oude tegel')); assert.equal(await op.evaluate(() => localStorage.getItem('startpagina-gh')), null);
  await op.locator('#grid [data-slot]').first().click(); await op.fill('#tUrl', 'proef.example'); await op.fill('#tName', 'Proef'); await op.click('#fTile button[type=submit]'); await op.locator('#status', { hasText: 'alleen in deze browser' }).waitFor(); await op.waitForTimeout(2000); await op.reload(); await op.locator('#status', { hasText: 'alleen in deze browser' }).waitFor(); assert.ok((await tegels(op)).includes('Proef'));
  assert.deepEqual(buiten.filter(u => !/^https:\/\/proef\.example\//.test(u)), []); await op.click('#editBtn'); assert.equal(await op.locator('#bar [data-gh]').count(), 0); await op.click('#editBtn'); await op.click('#sBtns [data-adopt]'); assert.equal((await tegels(op)).length, nDemo); ok('demo: wijziging blijft in de browser, niets naar GitHub, oude sleutel gewist, voorbeeld terug te zetten');
  await op.click('#oud [data-k]'); await op.locator('#oud', { hasText: 'Gekopieerd' }).waitFor(); const oudTekst = JSON.parse(await op.evaluate(() => navigator.clipboard.readText())); assert.deepEqual(oudTekst.themes.flatMap(t => t.tiles.map(x => x.name)), ['Oude tegel', 'Lokaal geheim']);
  await op.click('#oud [data-w]'); assert.ok(await op.evaluate(() => localStorage.getItem('startpagina-state'))); await op.click('#oud [data-w]'); assert.deepEqual(await op.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('startpagina-'))), []); await op.reload(); await op.locator('#status', { hasText: 'Voorbeeldlinks' }).waitFor(); assert.ok(!await op.locator('#oud').isVisible()); await oud.close(); web.close(); ok('oude tegels op het apparaat: te kopiëren, en pas na bevestiging gewist');

  // --- bewaarde tekst van 'Kopiëren voor mijn account' (tot 1.24.0) blijft terug te zetten, met logo's ---
  const icoon = p => `data:image/${p.endsWith('svg') ? 'svg+xml' : 'webp'};base64,` + readFileSync(join(bron, p)).toString('base64'), met = demo.themes.flatMap(t => t.tiles), logos = Object.fromEntries(met.map(x => [x.icon, icoon(x.icon)]).filter(([, d]) => d.length < 4e4));
  await h.p.reload(); await binnen(h.p); await h.p.click('#editBtn'); await h.p.click('#bar [data-backup]'); await h.p.fill('#bTxt', JSON.stringify({ overzetten: 1, data: { ...demo, logos } })); await h.p.click('#bLoad'); await h.p.waitForFunction(() => !document.querySelector('dialog[open]')); await binnen(h.p); await h.p.reload(); await binnen(h.p);
  const over = await h.p.evaluate(() => JSON.parse(localStorage.getItem('startpagina-state'))); assert.equal(over.themes.flatMap(t => t.tiles).length, met.length); assert.deepEqual(over.tabs, demo.tabs); assert.deepEqual(Object.keys(over.logos).sort(), Object.keys(logos).sort()); assert.ok(Object.keys(logos).length > 15);
  await h.p.waitForFunction(() => [...document.querySelectorAll('#grid a.tile')].every(a => (a.querySelector('b.lg img')?.src || '').startsWith('data:'))); await knip(h.p, '16-overgezet');
  assert.ok(!sql(`SELECT ct FROM kluizen WHERE account = '${ida}'`)[0].ct.includes('data:image')); ok('bewaarde overzettekst terugzetten: tegels en logo’s versleuteld in het account');

  // --- account verwijderen ---
  await h.p.reload(); await binnen(h.p); await venster(h.p); await h.p.locator('#weg').click(); await tik(h.p, 'Definitief verwijderen'); await titel(h.p, 'Linkwijzer');
  for (const t of ['kluizen', 'passkeys', 'sleutels', 'sessies']) assert.equal(sql(`SELECT COUNT(*) AS n FROM ${t} WHERE account = '${ida}'`)[0].n, 0, t); assert.equal(sql(`SELECT COUNT(*) AS n FROM meta WHERE k = 'voorwaarden:${ida}'`)[0].n, 0); assert.equal(sql('SELECT COUNT(*) AS n FROM accounts')[0].n, 1); ok('account verwijderen wist alles, en alleen van dat account');

  const kop = await fetch(URL_); assert.match(kop.headers.get('content-security-policy'), /script-src 'self' 'sha256-/); assert.equal((await fetch(URL_ + '/links.json')).status, 404); 
  for (const [nl, en] of [['handleiding', 'manual'], ['voorwaarden', 'terms'], ['privacy', 'privacy-en']]) for (const [x, y, t] of [[nl, en, 'nl'], [en, nl, 'en']]) { const r = await fetch(`${URL_}/${x}.html`), h = await r.text(); assert.equal(r.status, 200); assert.ok(h.includes(`<html lang="${t}">`) && h.includes(`href="${y}.html"`) && !h.includes('{{'), x); if (nl !== 'handleiding') assert.ok(h.includes('Michael T. Contact: <a href="mailto:linkwijzer@gmail.com"'), x); }
  ok('handleiding, voorwaarden en privacy staan er in twee talen'); await new Promise(r => setTimeout(r, 200)); assert.deepEqual([...mist], []); ok('geen tekst in beeld geweest zonder Engelse vertaling');
  const fit = await o.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert.ok(fit); assert.deepEqual(fouten, []); ok('beveiligingsregels actief, geen scriptfouten, geen tegels van de eigenaar in deze versie');
  console.log(`\n${n} tests geslaagd`);
} catch (e) { console.error('\nMISLUKT na', n, '\n', e); process.exitCode = 1; if (browser) for (const c of browser.contexts()) for (const p of c.pages()) console.error('scherm:', (await p.locator('#dAcc').innerText({ timeout: 500 }).catch(() => '')).slice(0, 200).replace(/\n+/g, ' | '), '//', await p.locator('#status').innerText({ timeout: 500 }).catch(() => '')); console.error(fouten); }
finally { await browser?.close(); if (server) try { process.kill(-server.pid); } catch { /* al gestopt */ } rmSync('.dev.vars', { force: true }); rmSync(map, { recursive: true, force: true }); }
