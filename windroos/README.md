# Windroos
Wind, neerslag en temperatuur op je huidige locatie, nu en de komende 3 uur in stappen van 15 minuten.

- **Installeren (Android):** open de app in Chrome, menu, Toevoegen aan startscherm. **iPhone:** Safari, deelknop, Zet op beginscherm.
- **Locatie:** de browser vraagt eenmalig toestemming. De locatie gaat, afgerond op 2 decimalen, naar Open-Meteo (weer; als reserve MET Norway) en BigDataCloud (plaatsnaam). OpenStreetMap levert de kaart en ziet welk gebied wordt opgehaald.
- **Kaart:** in- en uitzoombaar (standaard circa 5 km breed), jouw plek als blauwe stip in het midden. De lichte cirkel is de onzekerheid van de locatiebepaling. De precieze plek blijft op je toestel.
- **Geen locatie:** dan verschijnt een zoekveld voor een plaats (Open-Meteo).
- **Vernieuwen:** bij openen, bij terugkeren na 5 minuten of via de knop. Zonder internet toont de app de laatst opgehaalde gegevens, met tijdstip.
- **Beperking:** modelgegevens, geen meting ter plaatse. In Nederland is wind per 15 minuten geinterpoleerd uit uurdata.
- **Techniek:** een HTML-bestand, geen server, geen API-sleutel. Zie CHANGELOG.md.
