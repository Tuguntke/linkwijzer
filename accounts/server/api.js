// Server van Linkwijzer met accounts (Cloudflare Pages Functions + D1).
// Hij controleert passkeys en bewaart versleutelde gegevens. De sleutel om ze te lezen komt hier nooit.
import { verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';

const MIN = 60e3, DAG = 864e5;
const SESSIE = 90 * DAG;      // zo lang blijf je ingelogd
const VERS = 10 * MIN;        // gevoelige acties: alleen kort na echt inloggen
const MAX_KLUIS = 700_000;    // tekens base64, ongeveer 500 kB aan tegels
const MAX_PASSKEYS = 10;
const COOKIE = '__Host-lw';
const VOORWAARDEN = '2026-12-31'; // versie van de algemene voorwaarden; gelijk aan die in app/account.js (bouw.mjs controleert dat)

const enc = new TextEncoder();
const b64u = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const vanB64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rnd = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));

class Fout extends Error { constructor(status, tekst, extra) { super(tekst); this.status = status; this.extra = extra; } }
const json = (data, status = 200, kop = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...kop } });
const isB64 = (v, min, max) => typeof v === 'string' && v.length >= min && v.length <= max && /^[A-Za-z0-9_-]+$/.test(v);
const eis = (ok, tekst = 'Ongeldig verzoek.') => { if (!ok) throw new Fout(400, tekst); };

/* ---------- vragen (challenges): ondertekend, dus zonder opslag; na gebruik wel onthouden ---------- */
let hmacSleutel;
async function hmac(db) {
  if (hmacSleutel) return hmacSleutel;
  await db.prepare('INSERT OR IGNORE INTO meta (k, v) VALUES (?, ?)').bind('hmac', rnd(32)).run();
  const { v } = await db.prepare('SELECT v FROM meta WHERE k = ?').bind('hmac').first();
  return hmacSleutel = await crypto.subtle.importKey('raw', vanB64u(v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function maakVraag(db, soort, account, duur) {
  const t = [soort, Date.now() + duur, account, rnd(16)].join('.');
  return b64u(enc.encode(t + '.' + b64u(await crypto.subtle.sign('HMAC', await hmac(db), enc.encode(t)))));
}
async function leesVraag(db, soort, vraag) {
  let d; try { d = new TextDecoder().decode(vanB64u(vraag)).split('.'); } catch { return null; }
  if (d.length !== 5) return null;
  const t = d.slice(0, 4).join('.');
  let ok = false; try { ok = await crypto.subtle.verify('HMAC', await hmac(db), vanB64u(d[4]), enc.encode(t)); } catch { /* ongeldig */ }
  return ok && d[0] === soort && +d[1] > Date.now() ? { account: d[2], id: d[3], verloopt: +d[1] } : null;
}
/* elke vraag werkt één keer */
async function verbruikVraag(db, v) {
  const r = await db.prepare('INSERT OR IGNORE INTO gebruikte_vragen (id, verloopt) VALUES (?, ?)').bind(v.id, v.verloopt).run();
  if (!r.meta.changes) throw new Fout(400, 'Deze poging is al gebruikt. Probeer het opnieuw.');
}

/* ---------- sessies ---------- */
async function maakSessie(db, account) {
  const t = rnd(32), nu = Date.now();
  await db.batch([
    db.prepare('INSERT INTO sessies (hash, account, vers, verloopt) VALUES (?, ?, ?, ?)').bind(await sha(t), account, nu, nu + SESSIE),
    db.prepare('DELETE FROM sessies WHERE verloopt < ?').bind(nu),
    db.prepare('DELETE FROM gebruikte_vragen WHERE verloopt < ?').bind(nu),
    db.prepare('DELETE FROM uitnodigingen WHERE verloopt < ?').bind(nu),
  ]);
  return { 'Set-Cookie': `${COOKIE}=${t}; Path=/; Max-Age=${SESSIE / 1000}; HttpOnly; Secure; SameSite=Strict` };
}
const wisCookie = { 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` };
async function sessie(c) {
  const t = (c.req.headers.get('Cookie') || '').split(/;\s*/).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const s = t && await c.db.prepare('SELECT s.hash, s.account, s.vers, a.beheer FROM sessies s JOIN accounts a ON a.id = s.account WHERE s.hash = ? AND s.verloopt > ?').bind(await sha(t), Date.now()).first();
  if (!s) throw new Fout(401, 'Je bent niet ingelogd.');
  return s;
}
async function verseSessie(c) {
  const s = await sessie(c);
  if (s.vers < Date.now() - VERS) throw new Fout(403, 'Log eerst opnieuw in om dit te doen.', { opnieuw: true });
  return s;
}

/* ---------- controle van invoer ---------- */
function leesSleutel(x) {
  eis(x && typeof x === 'object' && ['passkey', 'zin', 'herstel'].includes(x.soort));
  const ref = x.soort === 'passkey' ? x.ref : '';
  eis(ref === '' ? x.soort !== 'passkey' : isB64(ref, 10, 1400));
  eis(typeof x.zout === 'string' && x.zout.length <= 80 && /^[\w:-]*$/.test(x.zout) && isB64(x.iv, 16, 16) && isB64(x.ct, 64, 64));
  return { soort: x.soort, ref, zout: x.zout, iv: x.iv, ct: x.ct };
}
function leesKluis(k) { eis(k && isB64(k.iv, 16, 16) && typeof k.ct === 'string'); if (k.ct.length > MAX_KLUIS) throw new Fout(413, 'Je hebt te veel tegels om op te slaan.'); eis(isB64(k.ct, 22, MAX_KLUIS)); return k; }
const zetSleutel = (db, account, s) => db.prepare('INSERT OR REPLACE INTO sleutels (account, soort, ref, zout, iv, ct) VALUES (?, ?, ?, ?, ?, ?)').bind(account, s.soort, s.ref, s.zout, s.iv, s.ct);

async function controleerNieuw(c, soort, response) {
  let vraag;
  let r;
  try {
    r = await verifyRegistrationResponse({ response, expectedChallenge: async v => !!(vraag = await leesVraag(c.db, soort, v)), expectedOrigin: c.origin, expectedRPID: c.rp, requireUserVerification: true, supportedAlgorithmIDs: [-7, -257] });
  } catch { throw new Fout(400, 'De passkey kon niet worden gecontroleerd. Probeer het opnieuw.'); }
  eis(r.verified && vraag, 'De passkey kon niet worden gecontroleerd.');
  const k = r.registrationInfo.credential;
  return { vraag, id: k.id, publiek: b64u(k.publicKey), teller: k.counter };
}
const zetPasskey = (db, account, p) => { const nu = Date.now(); return db.prepare('INSERT INTO passkeys (id, account, publiek, teller, gemaakt, gebruikt) VALUES (?, ?, ?, ?, ?, ?)').bind(p.id, account, p.publiek, p.teller, nu, nu); };
const opties = (c, vraag, account) => ({ vraag, rp: c.rp, account });

async function gegevens(db, account) {
  const [a, s, k] = await db.batch([
    db.prepare('SELECT beheer FROM accounts WHERE id = ?').bind(account),
    db.prepare('SELECT soort, ref, zout, iv, ct FROM sleutels WHERE account = ?').bind(account),
    db.prepare('SELECT versie, iv, ct FROM kluizen WHERE account = ?').bind(account),
  ]);
  return { account, beheer: !!a.results[0].beheer, sleutels: s.results, kluis: k.results[0] };
}

/* ---------- uitnodigingen ---------- */
const normCode = v => typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').slice(0, 64) : '';
/* geeft 'start' (eerste account, wordt beheerder) of de hash van een geldige uitnodiging */
async function leesCode(c, ruw) {
  const code = normCode(ruw), { n } = await c.db.prepare('SELECT COUNT(*) AS n FROM accounts').first();
  if (!n) { const start = normCode(c.env.START_CODE); if (start.length >= 16 && await sha(code) === await sha(start)) return 'start'; }
  if (n >= (+c.env.MAX_ACCOUNTS || 50)) throw new Fout(403, 'Er is geen plek meer voor nieuwe accounts.');
  const hash = await sha(code);
  const u = await c.db.prepare('SELECT hash FROM uitnodigingen WHERE hash = ? AND gebruikt IS NULL AND verloopt > ?').bind(hash, Date.now()).first();
  if (!u) throw new Fout(403, 'Deze uitnodigingscode klopt niet, is al gebruikt of is verlopen.');
  return hash;
}
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ0123456789'; // 32 tekens
const nieuweCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => LETTERS[x & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');

/* ---------- algemene voorwaarden: welke versie een account heeft aanvaard, en wanneer (in meta, als 'versie|tijd') ---------- */
const zetVoorwaarden = (db, account) => db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').bind('voorwaarden:' + account, VOORWAARDEN + '|' + Date.now());
const eisVoorwaarden = v => { if (v !== VOORWAARDEN) throw new Fout(409, 'De voorwaarden zijn intussen gewijzigd. Laad de pagina opnieuw.'); };

/* ---------- routes ---------- */
const routes = {
  'POST registreren/opties': async c => {
    await leesCode(c, c.body.code); eisVoorwaarden(c.body.voorwaarden);
    const account = rnd(16);
    return json(opties(c, await maakVraag(c.db, 'reg', account, 30 * MIN), account));
  },
  'POST registreren/klaar': async c => {
    const b = c.body, kluis = leesKluis(b.kluis);
    eisVoorwaarden(b.voorwaarden);
    eis(isB64(b.herstel, 43, 43) && Array.isArray(b.sleutels) && b.sleutels.length >= 2 && b.sleutels.length <= 3);
    const sl = b.sleutels.map(leesSleutel);
    eis(sl.some(s => s.soort === 'herstel') && sl.some(s => s.soort !== 'herstel'));
    const code = await leesCode(c, b.code), p = await controleerNieuw(c, 'reg', b.response), id = p.vraag.account, nu = Date.now();
    eis(sl.every(s => s.soort !== 'passkey' || s.ref === p.id));
    await verbruikVraag(c.db, p.vraag);
    if (code !== 'start') {
      const r = await c.db.prepare('UPDATE uitnodigingen SET gebruikt = ? WHERE hash = ? AND gebruikt IS NULL').bind(nu, code).run();
      if (!r.meta.changes) throw new Fout(403, 'Deze uitnodigingscode is al gebruikt.');
    }
    try {
      await c.db.batch([
        // Bij de startcode alleen als er echt nog geen account is; anders mislukt de hele groep opdrachten.
        code === 'start'
          ? c.db.prepare('INSERT INTO accounts (id, beheer, gemaakt, herstel_hash) SELECT ?, 1, ?, ? WHERE NOT EXISTS (SELECT 1 FROM accounts)').bind(id, nu, await sha(b.herstel))
          : c.db.prepare('INSERT INTO accounts (id, beheer, gemaakt, herstel_hash) VALUES (?, 0, ?, ?)').bind(id, nu, await sha(b.herstel)),
        zetPasskey(c.db, id, p),
        zetVoorwaarden(c.db, id),
        ...sl.map(s => zetSleutel(c.db, id, s)),
        c.db.prepare('INSERT INTO kluizen (account, versie, iv, ct, gewijzigd) VALUES (?, 1, ?, ?, ?)').bind(id, kluis.iv, kluis.ct, nu),
      ]);
    } catch (e) {
      if (code !== 'start') await c.db.prepare('UPDATE uitnodigingen SET gebruikt = NULL WHERE hash = ?').bind(code).run();
      throw e;
    }
    return json(await gegevens(c.db, id), 200, await maakSessie(c.db, id));
  },
  'POST inloggen/opties': async c => json(opties(c, await maakVraag(c.db, 'in', '-', 5 * MIN))),
  'POST inloggen/klaar': async c => {
    const response = c.body.response;
    eis(isB64(response?.id, 10, 1400));
    const p = await c.db.prepare('SELECT * FROM passkeys WHERE id = ?').bind(response.id).first();
    if (!p) throw new Fout(404, 'Deze passkey hoort niet bij een account.', { onbekend: true });
    let r, vraag;
    try {
      r = await verifyAuthenticationResponse({ response, expectedChallenge: async v => !!(vraag = await leesVraag(c.db, 'in', v)), expectedOrigin: c.origin, expectedRPID: c.rp, requireUserVerification: true, credential: { id: p.id, publicKey: vanB64u(p.publiek), counter: p.teller } });
    } catch { throw new Fout(400, 'Inloggen is niet gelukt. Probeer het opnieuw.'); }
    eis(r.verified && vraag, 'Inloggen is niet gelukt.');
    await verbruikVraag(c.db, vraag);
    await c.db.prepare('UPDATE passkeys SET teller = ?, gebruikt = ? WHERE id = ?').bind(r.authenticationInfo.newCounter, Date.now(), p.id).run();
    return json(await gegevens(c.db, p.account), 200, await maakSessie(c.db, p.account));
  },
  'POST herstel': async c => {
    eis(isB64(c.body.herstel, 43, 43));
    const a = await c.db.prepare('SELECT id FROM accounts WHERE herstel_hash = ?').bind(await sha(c.body.herstel)).first();
    if (!a) throw new Fout(403, 'Deze herstelcode klopt niet.');
    return json(await gegevens(c.db, a.id), 200, await maakSessie(c.db, a.id));
  },
  'GET kluis': async c => {
    const s = await sessie(c);
    const [k, v] = await c.db.batch([
      c.db.prepare('SELECT versie, iv, ct FROM kluizen WHERE account = ?').bind(s.account),
      c.db.prepare('SELECT v FROM meta WHERE k = ?').bind('voorwaarden:' + s.account),
    ]);
    return json({ account: s.account, ...k.results[0], voorwaarden: v.results[0]?.v.split('|')[0] || '' });
  },
  'POST voorwaarden': async c => { const s = await sessie(c); eisVoorwaarden(c.body.versie); await zetVoorwaarden(c.db, s.account).run(); return json({ ok: true }); },
  'PUT kluis': async c => {
    const s = await sessie(c), k = leesKluis(c.body);
    eis(Number.isInteger(c.body.versie) && c.body.account === s.account);
    // Alleen opslaan als niemand anders eerder was; anders krijgt de app 409 en vraagt welke versie je wilt.
    const r = await c.db.prepare('UPDATE kluizen SET versie = versie + 1, iv = ?, ct = ?, gewijzigd = ? WHERE account = ? AND versie = ?').bind(k.iv, k.ct, Date.now(), s.account, c.body.versie).run();
    if (!r.meta.changes) throw new Fout(409, 'Er staat een nieuwere versie in je account.');
    return json({ versie: c.body.versie + 1 });
  },
  'GET account': async c => {
    const s = await sessie(c);
    const [p, z] = await c.db.batch([
      c.db.prepare('SELECT id, gemaakt, gebruikt FROM passkeys WHERE account = ? ORDER BY gemaakt').bind(s.account),
      c.db.prepare("SELECT COUNT(*) AS n FROM sleutels WHERE account = ? AND soort = 'zin'").bind(s.account),
    ]);
    return json({ account: s.account, beheer: !!s.beheer, passkeys: p.results, zin: !!z.results[0].n });
  },
  'POST passkeys/opties': async c => { const s = await verseSessie(c); return json(opties(c, await maakVraag(c.db, 'erbij', s.account, 10 * MIN), s.account)); },
  'POST passkeys/klaar': async c => {
    const s = await verseSessie(c), p = await controleerNieuw(c, 'erbij', c.body.response);
    eis(p.vraag.account === s.account);
    const sl = c.body.sleutel ? leesSleutel(c.body.sleutel) : null;
    eis(!sl || sl.soort === 'passkey' && sl.ref === p.id);
    const { n } = await c.db.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE account = ?').bind(s.account).first();
    if (n >= MAX_PASSKEYS) throw new Fout(400, `Je kunt hooguit ${MAX_PASSKEYS} passkeys hebben. Verwijder er eerst een.`);
    await verbruikVraag(c.db, p.vraag);
    await c.db.batch([zetPasskey(c.db, s.account, p), ...(sl ? [zetSleutel(c.db, s.account, sl)] : [])]);
    return json({ ok: true });
  },
  'DELETE passkeys': async c => {
    const s = await verseSessie(c), id = c.body.id;
    eis(isB64(id, 10, 1400));
    // De laatste passkey blijft staan: de voorwaarde zit in de opdracht zelf, zodat twee tegelijk ook goed gaat.
    const r = await c.db.prepare('DELETE FROM passkeys WHERE id = ?1 AND account = ?2 AND (SELECT COUNT(*) FROM passkeys WHERE account = ?2) > 1').bind(id, s.account).run();
    if (!r.meta.changes) throw new Fout(400, 'Je laatste passkey kan niet weg.');
    await c.db.batch([
      c.db.prepare("DELETE FROM sleutels WHERE account = ? AND soort = 'passkey' AND ref = ?").bind(s.account, id),
      c.db.prepare('DELETE FROM sessies WHERE account = ? AND hash <> ?').bind(s.account, s.hash),
    ]);
    return json({ ok: true });
  },
  'PUT sleutels': async c => {
    const s = await verseSessie(c), sl = leesSleutel(c.body.sleutel), op = [zetSleutel(c.db, s.account, sl)];
    if (sl.soort === 'passkey') eis(await c.db.prepare('SELECT 1 AS x FROM passkeys WHERE id = ? AND account = ?').bind(sl.ref, s.account).first());
    if (sl.soort === 'herstel') { eis(isB64(c.body.herstel, 43, 43)); op.push(c.db.prepare('UPDATE accounts SET herstel_hash = ? WHERE id = ?').bind(await sha(c.body.herstel), s.account)); }
    await c.db.batch(op);
    return json({ ok: true });
  },
  'POST uitnodigingen': async c => {
    const s = await sessie(c);
    if (!s.beheer) throw new Fout(403, 'Alleen de beheerder kan uitnodigen.');
    const code = nieuweCode(), nu = Date.now();
    await c.db.prepare('INSERT INTO uitnodigingen (hash, gemaakt, verloopt) VALUES (?, ?, ?)').bind(await sha(normCode(code)), nu, nu + 14 * DAG).run();
    return json({ code, verloopt: nu + 14 * DAG });
  },
  'POST uitloggen': async c => {
    const s = await sessie(c);
    await (c.body.overal ? c.db.prepare('DELETE FROM sessies WHERE account = ?').bind(s.account) : c.db.prepare('DELETE FROM sessies WHERE hash = ?').bind(s.hash)).run();
    return json({ ok: true }, 200, wisCookie);
  },
  'DELETE account': async c => {
    const s = await verseSessie(c);
    await c.db.batch([...['sessies', 'sleutels', 'kluizen', 'passkeys'].map(t => c.db.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(s.account)), c.db.prepare('DELETE FROM meta WHERE k = ?').bind('voorwaarden:' + s.account), c.db.prepare('DELETE FROM accounts WHERE id = ?').bind(s.account)]);
    return json({ ok: true }, 200, wisCookie);
  },
};

export async function behandel(req, env) {
  try {
    const url = new URL(req.url), origin = env.ORIGIN || url.origin;
    if (url.origin !== origin) throw new Fout(421, 'Gebruik Linkwijzer op het gewone adres: {0}', { v: [origin] });
    const route = routes[req.method + ' ' + url.pathname.replace(/^\/api\//, '')];
    if (!route) throw new Fout(404, 'Onbekend adres.');
    const c = { req, env, db: env.DB, origin, rp: url.hostname, body: {} };
    if (req.method !== 'GET') {
      // Verzoeken van andere sites weigeren (naast SameSite=Strict op de cookie)
      if (req.headers.get('Origin') !== origin || !/^application\/json/.test(req.headers.get('Content-Type') || '')) throw new Fout(403, 'Verzoek geweigerd.');
      if (+(req.headers.get('Content-Length') || 0) > MAX_KLUIS + 50_000) throw new Fout(413, 'Je hebt te veel tegels om op te slaan.');
      const t = await req.text(); if (t.length > MAX_KLUIS + 50_000) throw new Fout(413, 'Je hebt te veel tegels om op te slaan.');
      try { c.body = JSON.parse(t); } catch { eis(false); }
      eis(c.body && typeof c.body === 'object');
    }
    return await route(c);
  } catch (e) {
    if (e instanceof Fout) return json({ fout: e.message, ...e.extra }, e.status);
    console.error(e && e.message);
    return json({ fout: 'Er ging iets mis op de server. Probeer het later opnieuw.' }, 500);
  }
}
