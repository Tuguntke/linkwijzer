# Wijzigingen

## 1.24.2 – 2027-01-01

### Toegevoegd
- Voorbeeldtegel **Windroos** in de groep Vrije tijd, met een eigen logo (`icons/windroos.svg`): een stuurwiel als windroos met een zeilboot.

## 1.24.1 – 2027-01-01

### Toegevoegd
- `icons/memomax.png`: het logo van MemoMax, te gebruiken als *Logo-adres*. MemoMax zit achter een login, dus Linkwijzer kan het logo daar niet zelf ophalen.

## 1.24.0 – 2026-12-30

### Gewijzigd
- **De pagina op GitHub Pages is nu een demo** met 21 voorbeeldlinks in drie tabbladen. Alles is uit te proberen; wijzigingen blijven in de browser van de bezoeker. *Voorbeeld terugzetten* haalt de voorbeelden terug.
- Tegels uit de oude Linkwijzer die nog op een apparaat staan, komen niet in de demo. De pagina meldt ze en biedt aan ze te kopiëren of te wissen. Een oude GitHub-sleutel wordt uit de browser gewist.

### Verwijderd
- De persoonlijke tegels en hun logo's.
- Opslaan op GitHub (met sleutel of via kopiëren en plakken), lokale tegels en *Kopiëren voor mijn account*. Een bewaarde tekst van die knop kun je in je account nog steeds terugzetten bij *Back-up*.
- De workflows *Linkcontrole* en *Logo's zoeken*.

De versie met accounts werkt zoals voorheen.

## 1.23.1 – 2026-12-30

### Hersteld (versie met accounts)
- De handleiding, het venster *Account* en `accounts/README.md` wekten de indruk dat een wachtwoordzin helpt als je je passkey kwijt bent. Dat klopt niet: dan kom je alleen met de herstelcode weer binnen. De werking van de app is niet veranderd.
- Dezelfde aanvulling staat in de algemene voorwaarden (versie 2026-12-31). Wie al een account heeft, krijgt daarom één keer opnieuw de vraag om akkoord.

## 1.23.0 – 2026-12-30

### Toegevoegd
- **Overstappen naar een eigen account**: *Bewerken → Back-up → Kopiëren voor mijn account* kopieert alle tegels met hun logo's en met de lokale tegels. Plakken bij *Back-up* in de versie met accounts zet ze daar neer. De logo's worden daar samen met de tegels versleuteld; andere gebruikers zien ze niet.

## 1.22.1 – 2026-12-30

### Gewijzigd (versie met accounts)
- De naam van de beheerder en het contactadres linkwijzer@gmail.com staan in de algemene voorwaarden en de privacyverklaring.

## 1.22.0 – 2026-12-30

### Toegevoegd (versie met accounts)
- **Nederlands en Engels.** Nederlands is standaard. Engels kies je op het welkomstscherm of onder het vraagteken naast de zoekbalk; de keuze geldt per apparaat.
- **Uitnodigen met een QR-code** via *Bewerken → Account → Uitnodiging maken*. De code wordt op het apparaat zelf getekend. Uitnodigen kan nog steeds alleen de beheerder.
- **Welkom voor nieuwe gebruikers**: uitleg bij de uitnodiging, en na het aanmelden een rondleiding in vier stappen die eindigt bij de eerste eigen link.
- **Handleiding** en **algemene voorwaarden**, in beide talen. Akkoord gaan is verplicht bij het aanmelden. Bij een nieuwe versie vraagt de app opnieuw om akkoord.

De gewone Linkwijzer blijft Nederlands en werkt zoals voorheen.

## 1.21.1 – 2026-12-30

### Gewijzigd
- Proefversie met accounts: gekoppeld aan de D1-database `linkwijzer`, en Node-versie vastgelegd voor het bouwen bij Cloudflare. In de app zelf verandert niets.

## 1.21.0 – 2026-12-30

### Toegevoegd
- **Proefversie met accounts** (map `accounts/`, nog niet online): anderen kunnen op uitnodiging een eigen account maken met een passkey. Tegels worden op het apparaat versleuteld en tussen apparaten gesynchroniseerd. Met wachtwoordzin, herstelcode, uitnodigingen en *Account verwijderen*. De gewone Linkwijzer op GitHub Pages werkt zoals voorheen.

### Opgelost
- De melding onderaan met *Ongedaan maken* past nu op een smal scherm.

### Verwijderd
- De tijdelijke testpagina `passkey-test.html`.

De versies vóór 1.21.0 waren de eigen startpagina van de eigenaar en staan hier niet meer.
