# Linkwijzer

Linkwijzer is een persoonlijke startpagina met tegels in groepen, vergelijkbaar met Symbaloo, maar zonder reclame en zonder trackers.

- **Demo**: `https://tuguntke.github.io/linkwijzer/`. Dit is een proefpagina met voorbeeldlinks. Je kunt alles uitproberen; wat je wijzigt, blijft in je eigen browser. Er is geen account of sleutel nodig.
- **Echte versie**: `https://linkwijzer.pages.dev`, met een eigen account en versleutelde opslag. Alleen op uitnodiging, zie [`accounts/`](accounts/README.md).
- **Broncode**: deze repo. Beide versies komen uit dezelfde `index.html`.

*English: a personal start page with tiles in groups. The demo on GitHub Pages contains sample links only; your changes stay in your browser.*

## Wat het doet

1. Tegels staan in **tabbladen** (in de demo Home, Werk en AI) en binnen een tabblad in groepen met een kopje, op alfabet. Kleine groepen staan naast elkaar. De pagina onthoudt welk tabblad je het laatst open had. De tabbladen staan op één regel; passen ze niet, dan schuif je de regel opzij (een vervaagde rand laat zien dat er meer is). Wisselen kan door op een tabblad te tikken, door over de tegels te **vegen** (naar links = volgend tabblad, naar rechts = vorig) of met de pijltjestoetsen als een tabblad de focus heeft.
2. **Eén raster, zoals in Symbaloo**: alle groepen staan onder elkaar in hetzelfde raster, dus alle vakjes staan in dezelfde kolommen. Hoeveel kolommen dat zijn, hangt af van de breedte van je scherm; de tegels worden net zo groot gemaakt dat de kolommen de hele breedte vullen (op een gewone telefoon vijf naast elkaar). Elke groep eindigt met precies **één leeg vakje**. **Klik op dat lege vakje** (ook buiten Bewerken) om een link toe te voegen (zie *Link toevoegen*). Een nieuwe tegel komt op zijn **alfabetische plek** in de groep. Heb je de groep zelf geordend, dan komt hij vóór de eerste tegel die alfabetisch na hem komt en schuiven de tegels daarna één vakje op. Tegels staan standaard op alfabet. **Slepen** kan altijd, ook buiten Bewerken: klik, houd vast en laat los op een andere tegel (die twee ruilen van plek) of op het lege vakje (de tegel gaat achteraan). Die volgorde blijft dan vast. Een verwijderde tegel laat geen gat achter. *Op alfabet zetten* bij een groep (Bewerken → Wijzigen) zet hem weer op alfabet.
3. De tegels zijn zo groot mogelijk zolang alles op het scherm past, maximaal 104 pixels. Ze worden niet kleiner dan 84 pixels (op een telefoon 64), zodat de namen leesbaar blijven. Past het dan nog niet, dan scrol je.
4. Elke tegel is een wit vlak met een groot logo en een korte naam eronder (Symbaloo-stijl). De beschrijving staat in de tooltip en telt mee bij het zoeken. Een klik opent de site in een nieuw tabblad.
5. **Rechtsklik** op een tegel (op een telefoon: lang indrukken) opent direct het venster om de naam, de link, de beschrijving of het logo te wijzigen, ook buiten Bewerken.
6. Het zoekveld zoekt in alle tegels van alle tabbladen. Met `/` spring je naar het zoekveld, Enter opent het eerste resultaat.
7. Onder **Bewerken** (het potlood naast de zoekbalk; tijdens bewerken een vinkje om te stoppen) voeg je tegels, groepen en tabbladen toe (een groep verplaats je naar een ander tabblad via **Wijzigen** bij het kopje), wijzig je ze of verwijder je ze. Je kiest een kleur (gebruikt voor de letters als er geen logo is), een korte beschrijving, eventueel een eigen logo-adres, sleept een tegel naar een ander vakje (ook een leeg vakje of een vakje in een andere groep; op een bezet vakje ruilen de tegels), en kunt een verwijdering ongedaan maken.

In `links.json` heten groepen nog `themes`, zodat bestaande bestanden blijven werken. Tabbladen staan in `tabs` en elke groep heeft een `tab`. Een bestand zonder `tabs` werkt nog steeds; dan zijn er geen tabbladen. Een tegel kan `pos` hebben: zijn plaats in de volgorde van de groep. Zonder `pos` staan tegels op alfabet. `cols` en `rows` bij een groep (uit versie 1.11–1.13) worden genegeerd en bij de eerstvolgende wijziging weggelaten.

Een link mag ook met `http://` beginnen (voor een router of een oude site zonder https). Typ je geen `http://`, dan wordt het `https://`.

### Link toevoegen

1. Klik op het lege vakje van een groep.
2. Typ een **adres** (bijvoorbeeld `buienradar.nl`) of een **zoekwoord** (bijvoorbeeld `buienradar`). Bij een zoekwoord opent **Zoeken** (of Enter) Google in een nieuw tabblad; op Android in de Chrome-app. Heb je het adres al gekopieerd, kies dan **Plakken**.
3. Linkwijzer vult de naam in (uit het adres, of uit de paginatitel) en laat zien welk logo het vindt.
4. Controleer naam en korte beschrijving en kies **Opslaan**.

**Vanaf de pagina zelf** gaat het sneller, en dan komen naam en beschrijving van de pagina:
- **Android** (Linkwijzer als app geïnstalleerd): open de pagina in Chrome → **Delen** → **Linkwijzer**. Heb je net in Linkwijzer op *Zoeken* gedrukt, dan komt de tegel in die groep (een uur lang onthouden); anders in de groep die open stond.
- **Computer**: sleep in het toevoegvenster onder *Sneller toevoegen vanaf een website* de knop **+ Linkwijzer** naar je bladwijzerbalk. Klik erop als je op een pagina bent die je wilt toevoegen. De titel en de omschrijving (`<meta name="description">`) van de pagina gaan mee.

Linkwijzer zelf kan de inhoud van andere sites niet lezen: browsers blokkeren dat (CORS), en een zoek- of metadatadienst zou je links te zien krijgen of een sleutel vragen.

### Logo's

De logo's van de voorbeeldtegels staan als bestanden in de map `icons/` (merklogo's uit de open pakketten simple-icons en LobeHub Icons, en een paar van de sites zelf). Die laden zonder verzoek naar andere sites. In `links.json` staat dan bijvoorbeeld `"icon": "icons/t1.svg"`.

Voor een tegel zonder eigen logo haalt de pagina het logo rechtstreeks bij de site op: eerst `/apple-touch-icon.png`, daarna `/favicon.ico`. Veel sites blokkeren dat of hebben die bestanden niet. Dan verschijnen letters. Er zit geen externe logodienst tussen, zoals die van Google of DuckDuckGo: zo'n dienst zou de lijst van al je sites te zien krijgen. Per site onthoudt de browser wat werkte. Werkte niets, dan probeert hij het na een dag opnieuw. Je kunt bij een tegel zelf een **Logo-adres** invullen: een https-adres van een afbeelding. Dat is ook nodig voor een site achter een login (zoals Cloudflare Access): die stuurt elk verzoek om een logo door naar de inlogpagina. Voor MemoMax staat het logo daarom in `icons/memomax.png`.

## Waar de tegels staan

- **Demo**: de voorbeelden staan in `links.json`. Een wijziging staat alleen in de browser van de bezoeker (`localStorage`). **Voorbeeld terugzetten**, onderaan de pagina, haalt de voorbeelden terug. De demo schrijft nooit naar GitHub en kent geen GitHub-sleutel.
- **Versie met accounts**: versleuteld in het eigen account.
- **Back-up** (onder Bewerken) geeft alle tegels als tekst om te kopiëren of terug te zetten.

Tot versie 1.24.0 was de pagina op GitHub Pages de startpagina van de eigenaar zelf. Staan er in een browser nog tegels uit die tijd, dan biedt de demo aan ze te kopiëren of te wissen. Een oude GitHub-sleutel wordt meteen uit de browser gewist; intrekken doe je op GitHub.

**Privacy**: de demo stuurt niets naar een server en laadt geen lettertypen of scripts van andere sites. Voor een zelf toegevoegde tegel zonder logo vraagt de browser bij die site één afbeelding op, zonder te vermelden waar het verzoek vandaan komt (no-referrer). Die site ziet dan wel je IP-adres. Ook bij het openen van een tegel geeft de pagina niet mee dat je van Linkwijzer komt.

## GitHub Pages aanzetten (eenmalig)

1. Ga naar `https://github.com/Tuguntke/linkwijzer` → **Settings** → **Pages**.
2. Kies bij *Build and deployment* → *Source*: **Deploy from a branch**, branch **main**, map **/ (root)** en klik op **Save**.
3. Na een à twee minuten staat de pagina op `https://tuguntke.github.io/linkwijzer/`.

De repo is openbaar, want GitHub Pages werkt bij een gratis GitHub-account alleen voor openbare repo's.

## Instellen als startpagina in Chrome

**Instellingen** → **Bij opstarten** → **Specifieke pagina of reeks pagina's openen** → **Een nieuwe pagina toevoegen** → `https://linkwijzer.pages.dev`.
Naar een tabblad of groep springen kan met de naam achter een `#`, bijvoorbeeld `…/#werk` of `…/#assistenten`.

## Op je telefoon installeren

- **Android (Chrome)**: open de pagina → menu (⋮) → **Toevoegen aan startscherm** of **App installeren**. Als app opent een tegel de site in de gewone Chrome-app, niet in het venster van Linkwijzer (behalve adressen met een `#` erin). En Linkwijzer staat dan in het menu **Delen** van Chrome, om een pagina als tegel toe te voegen.
- **iPhone (Safari)**: open de pagina → deelknop → **Zet op beginscherm**.

## Beperkingen

- Niet elke site heeft een logo op de standaardplek. Dan staan er letters, of je vult zelf een logo-adres in.
- Logo's worden niet offline bewaard door de pagina, alleen door de gewone browsercache.
- Na een commit duurt het een paar minuten voordat GitHub Pages de nieuwe versie toont.

## Techniek

Eén `index.html` met inline CSS en JavaScript, zonder bouwstap of externe bibliotheken. Verder `manifest.json` en `sw.js` (PWA; netwerk eerst, offline de laatst bewaarde versie), `links.json` (de voorbeeldtegels) en iconen. In `tekst-plaatje/` staat een los hulpmiddel, de Tekst-Plaatje Maker. In `windroos/` staat een losse app, [Windroos](windroos/README.md): wind en neerslag op je huidige locatie, met een eigen versie en changelog. Wijzigingen per versie staan in [CHANGELOG.md](CHANGELOG.md).

## Huisstijl

De demo volgt de huisstijl die de eigenaar in **MemoMax** kiest (Instellingen → Vormgeving): kleuren, letters, hoeken, schaduw, het matglas en het achtergrondmotief van een eigen huisstijl. Kies je in MemoMax een andere huisstijl, dan verandert de demo mee.

Zo werkt het: MemoMax schrijft de gekozen huisstijl in `thema.json` in deze repo (met de GitHub-sleutel van MemoMax, die daarvoor ook toegang tot deze repo moet hebben: *Contents* lezen en schrijven). De demo leest `thema.json` bij het openen via GitHub Pages (na een wijziging duurt dat een paar minuten). De versie met accounts gebruikt altijd het standaardthema. De laatst bekende huisstijl blijft op het apparaat bewaard, zodat de pagina direct goed verschijnt en ook zonder verbinding werkt. Zonder `thema.json` geldt het standaardthema MemoMax: pastelverloop roze naar teal, diep teal (`#1F4E57`), terracotta (`#B4573A`) als actiekleur, Nunito, pilvormige knoppen en hoeken van 18 px.

Veiligheid: alleen bekende CSS-variabelen komen over, en waarden met `url(`, accolades, puntkomma's of `@` worden genegeerd. Het motief gaat door hetzelfde strenge filter als in MemoMax (alleen vormen, geen scripts, links of tekst) en wordt alleen als achtergrondafbeelding getoond. `thema.json` staat in een openbare repo; er staat alleen vormgeving in.

Bij een donkere huisstijl (bijv. HvA) staan logo's op een wit vlakje, anders vallen donkere logo's weg. Met *minder transparantie* in het besturingssysteem vervalt het glas. Op een scherm smaller dan 700 px staat de kop niet vast bovenaan.

Het logo is een eigen ontwerp: een wegwijzer boven golvend water (`signpost.svg`, met PNG's in 180, 192 en 512 px en een *maskable* variant voor Android); het is niet aangepast aan MemoMax. Na een nieuw logo: geef de bestanden een nieuwe naam, anders kan een browser of een geïnstalleerde app het oude logo uit de cache blijven tonen. Een al geïnstalleerde app pakt een nieuw icoon soms pas op na verwijderen en opnieuw installeren.

Lettertypen: dezelfde als in MemoMax (Nunito, Open Sans, Work Sans, Jost, Fraunces, Playfair Display, Lora; latin en latin-ext, variabel). Ze staan zelf in de map `fonts/`, onder de SIL Open Font License 1.1 (zie `fonts/OFL-*.txt`); de browser laadt alleen de letters die de huisstijl gebruikt. Er wordt niets van Google Fonts geladen. De iconen (potlood, vinkje) komen uit Google Material Symbols Outlined: een deelbestand van een paar honderd bytes met alleen de gebruikte tekens (`fonts/material-symbols-outlined-sub.woff2`, Apache 2.0, zie `fonts/Apache-MaterialSymbols.txt`). Een nieuw icoon vraagt een nieuw deelbestand (tekens via hun codepunt, bijvoorbeeld `&#xe3c9;` voor edit).

## Versie met accounts

De map [`accounts/`](accounts/README.md) bevat de versie voor gebruikers: elke gebruiker een eigen account met een passkey, versleutelde opslag en synchronisatie. Hij gebruikt dezelfde `index.html` en draait op `https://linkwijzer.pages.dev` (Cloudflare).
