# Werkafspraken voor Claude in deze repo

- Taal: Nederlands, kort en feitelijk. Verzin niets; meld wat niet getest is.
- Eén `index.html` zonder bouwstap en zonder externe scripts of lettertypen (privacy).
- Bij elke wijziging: `APP_VERSION` in `index.html` en `CACHE` in `sw.js` ophogen, `CHANGELOG.md` bijwerken, en README.md als gedrag of beheer verandert.
- Test in Chromium via een lokale webserver (`python3 -m http.server`), want `fetch('links.json')` werkt niet via `file://`.
- De gewone Linkwijzer (GitHub Pages) is een openbare **demo**. `links.json` bevat alleen algemene voorbeeldlinks met een logo uit `icons/`. De opbouw (`{v:1,tabs?:[{id,name}],themes:[{id,name,tab?,tiles:[{id,name,url,color,label?,icon?,desc?}]}]}`) moet blijven werken met bestaande back-ups, ook zonder `tabs`.
- De repo is openbaar. Zet er nooit persoonlijke links van de gebruiker in, ook niet in tests, changelog, issues of PR-teksten; die staan in het account op linkwijzer.pages.dev (besluit december 2026). De demo schrijft nooit naar GitHub: geen sleutels, geen GitHub-API.
- `thema.json` wordt door MemoMax geschreven (huisstijl, zie README): niet met de hand of ongevraagd wijzigen. Linkwijzer moet ook zonder dit bestand werken (dan het standaardthema MemoMax).
- `accounts/` is de versie met accounts (Cloudflare Pages + D1, zie `accounts/README.md`). `accounts/bouw.mjs` maakt die uit dezelfde `index.html`; de aansluiting is `ACC` (`window.LW_ACCOUNT`). Draai na elke wijziging in `index.html`, `sw.js` of `accounts/` ook `cd accounts && npm ci && npm test`. De regel zonder bouwstap geldt voor de gewone Linkwijzer. De accountsversie is tweetalig: nieuwe zichtbare tekst in `index.html` of `account.js` gaat via `T('…')` (vaste HTML vanzelf) en krijgt een vertaling in `accounts/app/taal.js`. Geheimen (zoals `START_CODE`) nooit in de repo.
