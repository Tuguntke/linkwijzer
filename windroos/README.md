# Windroos
Wind, neerslag en temperatuur op je huidige locatie, nu en 3, 12 of 24 uur vooruit, met standen voor zeilen en skiën.

- **Installeren (Android):** open de app in Chrome, menu, Toevoegen aan startscherm. **iPhone:** Safari, deelknop, Zet op beginscherm.
- **Locatie:** de browser vraagt eenmalig toestemming. De locatie gaat, afgerond op 2 decimalen, naar Open-Meteo (weer; als reserve MET Norway) en BigDataCloud (plaatsnaam); bij zeilen ook naar Open-Meteo Marine. OpenStreetMap levert de kaart en ziet welk gebied wordt opgehaald.
- **Kaart:** in- en uitzoombaar (standaard circa 5 km breed), jouw plek als blauwe stip in het midden. De lichte cirkel is de onzekerheid van de locatiebepaling. De precieze plek blijft op je toestel.
- **Geen locatie:** dan verschijnt een zoekveld voor een plaats.
- **Plaatsen zoeken:** op spelling, klank en context in `plaatsen.json` (GeoNames, CC BY 4.0: Nederland, Griekse kust en eilanden, Alpen in Italië en Oostenrijk). Zonder vrijwel zekere treffer vraagt de app ook Open-Meteo. Met een streek erachter zoek je gericht, bijvoorbeeld "Hoorn, Friesland". `haal-plaatsen.py` vernieuwt het bestand ongeveer twee keer per jaar in dezelfde taak als de vaarwegen.
- **Vernieuwen:** bij openen, bij terugkeren na 5 minuten of via de knop. Zonder internet toont de app de laatst opgehaalde gegevens, met tijdstip.
- **Plekken:** zoek een plaats en tik op de ster om die te bewaren. Bewaarde plekken staan alleen op je toestel.
- **Zonder internet:** de laatst opgehaalde verwachting (2 dagen) blijft werken voor je locatie en voor bewaarde plekken die je eerder opende.
- **Golven:** Open-Meteo Marine, zeemodel van 5 tot 8 km. Een indicatie, niet voor navigatie.
- **Bruggen en sluizen:** Friesland, IJsselmeer, Markermeer en randmeren. Hoogtes boven het normale waterpeil, zonder schrikhoogte. Geen stremmingen, storingen of actuele waterstand. Staat het peil niet vast, dan geeft de app geen oordeel.
- **Vaarplan:** rekent op het toestel over de vaarwegvakken uit `vaarwegen.json` (vroegste aankomst, Dijkstra). Plaatsnaam: aanlegpunten binnen 2 km tellen mee; jachthaven of eigen plek: het dichtstbijzijnde water. Aannames: 10 minuten per brug en 20 per sluis als de bron niets noemt, 0,2 m water onder de kiel, 0,5 m aftrek bij dieptes ten opzichte van NAP. Niet meegerekend: stremmingen, drukte, stroming en getij.
- **Snelheid in het vaarplan:** eerst een route zonder wind, dan wind per uur op hoogstens 10 punten langs die route, dan opnieuw rekenen. Onder zeil geldt een deel van de opgegeven zeilsnelheid (tabellen `HOEK` en `KRACHT`, vuistregels); onder 45 graden laveren. Is zeilen minder dan half zo snel als de motor (of, bij "Motor als dat sneller is", langzamer dan de motor), of is het water smal en de wind tegen, dan telt de motor. Ruim water is afgeleid uit peil en naam (`RUIM`, `SMAL`), bebouwing uit inwonertallen (`maakStad`). Mast strijken: elk knooppunt bestaat met staande en gestreken mast, wisselen kost de helft van de opgegeven tijd.
- **Rechte lijnen:** Recht: rechte lijn zonder controle op land of ondieptes, met alleen een grove waarschuwing bij de Houtribdijk, West-Friesland, de Afsluitdijk en Friesland.
- **Gegevensbestand:** `haal-vaarwegen.py` maakt elke maandag `vaarwegen.json` via `.github/workflows/windroos-vaarwegen.yml`. De dienst weigert na enkele tientallen verzoeken kort na elkaar; het script haalt daarom grote porties op met pauzes. Niet met de hand wijzigen. Bij onvolledige gegevens blijft het oude bestand staan.
- **Lawinegevaar:** alleen het niveau uit het officiële bericht (avalanche.report), voor Italië en Oostenrijk waar beschikbaar. Regiogrenzen: EAWS.
- **Beperking:** modelgegevens, geen meting ter plaatse. In Nederland is wind per 15 minuten geinterpoleerd uit uurdata.
- **Techniek:** een HTML-bestand, geen server, geen API-sleutel. Zie CHANGELOG.md.
