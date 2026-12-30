# Linkwijzer met accounts (proefversie)

Dezelfde app als de demo op GitHub Pages, maar met een eigen account per gebruiker. Staat online op `https://linkwijzer.pages.dev`.

## Hoe het werkt

- **Account maken** kan alleen met een uitnodigingscode (één keer te gebruiken, 14 dagen geldig). Er is geen wachtwoord en we vragen geen naam of e-mailadres.
- **Inloggen** gaat met een passkey. De tegels worden op het apparaat versleuteld (AES-256-GCM). De sleutel daarvoor is willekeurig en staat alleen versleuteld op de server.
- Die sleutel gaat open met de **passkey** (PRF), een **wachtwoordzin** (als de passkey geen sleutel kan geven) of de **herstelcode**.
- **Inloggen** kan alleen met een passkey of de herstelcode. De wachtwoordzin opent alleen de tegels als je al bent ingelogd.
- **Passkey én herstelcode kwijt?** Dan zijn de tegels echt weg, ook als je de wachtwoordzin nog hebt. Ook de beheerder kan er niet bij.
- Wijzigen twee apparaten tegelijk, dan kiest de gebruiker welke versie blijft.
- Het eerste account wordt beheerder en kan uitnodigen via **Bewerken → Account**. De uitnodiging verschijnt als QR-code en als link.
- **Taal**: Nederlands, of Engels als keuze per apparaat (welkomstscherm, of het vraagteken naast de zoekbalk).
- **Nieuwe gebruikers** gaan akkoord met de algemene voorwaarden, maken een passkey, bewaren een herstelcode en krijgen een korte rondleiding.

## Teksten beheren

- **Naam en e-mailadres van de beheerder** staan in `app/beheerder.json` en komen in de voorwaarden en de privacyverklaring. Is de naam leeg, dan staat er "de persoon van wie je de uitnodiging kreeg"; het e-mailadres staat er los daarvan. De repo is openbaar, dus dit is voor iedereen zichtbaar.
- **Voorwaarden wijzigen**: pas `app/paginas/voorwaarden.nl.html` en `voorwaarden.en.html` aan en zet de datum bij `VOORWAARDEN` in `server/api.js` én `app/account.js` op de nieuwe versie. Elke gebruiker krijgt dan de vraag om akkoord te gaan. De server bewaart per account de aanvaarde versie en het tijdstip (tabel `meta`; er is geen databasewijziging nodig).
- **Vertaling**: de Nederlandse tekst is de sleutel, de Engelse staat in `app/taal.js`. `node test/taal.mjs` laat zien wat er ontbreekt.

## Wat het niet doet

- Het beschermt niet tegen iemand die de app zelf kan wijzigen (toegang tot deze repo of tot het Cloudflare-account). Die kan een versie plaatsen die de sleutel doorstuurt.
- Op een ingelogd apparaat staan de tegels leesbaar in de browser. *Uitloggen op alle apparaten* wist ze daar niet; dat gebeurt pas bij uitloggen op dat apparaat zelf.
- Een passkey of herstelcode intrekken stopt het inloggen, maar de geheime sleutel zelf blijft dezelfde.
- Een kwaadwillende server kan een oudere versie van de tegels teruggeven zonder dat de app dat merkt.
- Een account van iemand anders afsluiten kan niet in de app, alleen rechtstreeks in de database bij Cloudflare.
- Er is geen eigen rem op het aantal verzoeken. Bij misbruik loopt het gratis pakket van Cloudflare tegen zijn daglimiet aan en ligt de app stil tot de volgende dag.
- Een account past ongeveer 500 kB aan tegels en meegenomen logo's (`MAX_KLUIS`).
- De huisstijl uit MemoMax zit niet in deze versie.

## Testen

```
cd accounts
npm ci
npm test
```

Dit bouwt `dist/`, start een lokale server met een lege database en doorloopt alles in Chromium met een nagebootste passkey. Playwright moet al geïnstalleerd zijn.

## Online zetten (eenmalig)

De namen van de knoppen bij Cloudflare kunnen afwijken.

1. Maak bij Cloudflare een gratis account. Zet daar inloggen in twee stappen aan.
2. Maak een D1-database met de naam `linkwijzer`. Voer in de console van de database de inhoud van `migrations/0001_start.sql` uit.
3. Zet het id van de database in `wrangler.toml` bij `database_id` (gedaan op 30-12-2026). Dat id is geen geheim.
4. Maak een Pages-project met de naam `linkwijzer`, gekoppeld aan deze repo. Rootmap: `accounts`. Bouwopdracht: `npm ci && node bouw.mjs`. Uitvoermap: `dist`. Zet automatische preview-uitrol uit: previews gebruiken dezelfde database.
5. Is het adres niet `linkwijzer.pages.dev`, pas dan `ORIGIN` in `wrangler.toml` aan. Doe dit **voordat** iemand een account maakt: passkeys horen bij het adres.
6. Voeg bij het project een geheim (secret) `START_CODE` toe: minstens 16 willekeurige letters en cijfers. Zet hem nergens anders neer. Rol het project daarna opnieuw uit.
7. Open het adres, kies **Account maken** en gebruik de startcode. Daarna werkt die code niet meer zolang er accounts zijn. Verwijder het geheim voor de zekerheid.

Na stap 4 zet elke samengevoegde wijziging op `main` ook deze versie live.

`MAX_ACCOUNTS` in `wrangler.toml` begrenst het aantal accounts (nu 50).

## Bestanden

| Pad | Inhoud |
|---|---|
| `bouw.mjs` | maakt `dist/` uit `../index.html` en `app/`, met de beveiligingsregels (CSP) |
| `app/account.js` | inloggen, versleutelen en het venster Account |
| `app/taal.js` | taalkeuze en Engelse vertaling |
| `app/paginas/` | handleiding, voorwaarden en privacyverklaring, per taal |
| `app/beheerder.json` | naam en e-mailadres van de beheerder |
| `server/api.js` | de server, aangeroepen vanuit `functions/api/` |
| `migrations/` | opbouw van de database |
| `test/alles.mjs`, `test/taal.mjs` | alle tests, en de controle op vertalingen |
