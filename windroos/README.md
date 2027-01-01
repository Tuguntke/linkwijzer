# Windroos
Wind, neerslag en temperatuur op je huidige locatie, nu en 3, 12 of 24 uur vooruit, met standen voor zeilen en skiën.

- **Installeren (Android):** open de app in Chrome, menu, Toevoegen aan startscherm. **iPhone:** Safari, deelknop, Zet op beginscherm.
- **Locatie:** de browser vraagt eenmalig toestemming. De locatie gaat, afgerond op 2 decimalen, naar Open-Meteo (weer; als reserve MET Norway) en BigDataCloud (plaatsnaam); bij zeilen ook naar Open-Meteo Marine. OpenStreetMap levert de kaart en ziet welk gebied wordt opgehaald.
- **Kaart:** in- en uitzoombaar (standaard circa 5 km breed), jouw plek als blauwe stip in het midden. De lichte cirkel is de onzekerheid van de locatiebepaling. De precieze plek blijft op je toestel.
- **Geen locatie:** dan verschijnt een zoekveld voor een plaats (Open-Meteo).
- **Vernieuwen:** bij openen, bij terugkeren na 5 minuten of via de knop. Zonder internet toont de app de laatst opgehaalde gegevens, met tijdstip.
- **Plekken:** zoek een plaats en tik op de ster om die te bewaren. Bewaarde plekken staan alleen op je toestel.
- **Zonder internet:** de laatst opgehaalde verwachting (2 dagen) blijft werken voor je locatie en voor bewaarde plekken die je eerder opende.
- **Golven:** Open-Meteo Marine, zeemodel van 5 tot 8 km. Een indicatie, niet voor navigatie.
- **Bruggen en sluizen:** Friesland, IJsselmeer, Markermeer en randmeren. Hoogtes boven het normale waterpeil, zonder schrikhoogte. Geen stremmingen, storingen of actuele waterstand. Staat het peil niet vast, dan geeft de app geen oordeel.
- **Gegevensbestand:** `haal-vaarwegen.py` maakt elke maandag `vaarwegen.json` via `.github/workflows/windroos-vaarwegen.yml`. Niet met de hand wijzigen. Bij onvolledige gegevens blijft het oude bestand staan.
- **Lawinegevaar:** alleen het niveau uit het officiële bericht (avalanche.report), voor Italië en Oostenrijk waar beschikbaar. Regiogrenzen: EAWS.
- **Beperking:** modelgegevens, geen meting ter plaatse. In Nederland is wind per 15 minuten geinterpoleerd uit uurdata.
- **Techniek:** een HTML-bestand, geen server, geen API-sleutel. Zie CHANGELOG.md.
