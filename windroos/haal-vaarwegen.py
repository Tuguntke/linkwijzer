#!/usr/bin/env python3
"""Haalt bruggen, sluizen en bedientijden op bij Vaarweginformatie (Rijkswaterstaat, CC0)
en zet ze compact in vaarwegen.json. Draait wekelijks via .github/workflows/windroos-vaarwegen.yml.
Schrijft niets weg als de gegevens onvolledig lijken."""
import datetime, http.client, json, math, pathlib, re, sys, time

HOST, BASIS = 'www.vaarweginformatie.nl', '/wfswms/dataservice/1.4/'
DOEL = pathlib.Path(__file__).with_name('vaarwegen.json')
WEST, ZUID, OOST, NOORD = 4.70, 52.30, 6.35, 53.52  # Friesland, IJsselmeer, Markermeer en randmeren


_open = None  # een verbinding voor alles


def haal(pad):
    """De dienst weigert na enkele tientallen verzoeken kort na elkaar nieuwe verbindingen.
    Daarom: weinig en grote verzoeken, een open verbinding, steeds een pauze en bij weigering lang wachten."""
    global _open
    for poging in range(3):
        try:
            time.sleep(2)
            if _open is None:
                _open = http.client.HTTPSConnection(HOST, timeout=120)
            _open.request('GET', BASIS + pad, headers={'User-Agent': 'windroos-app (github.com/Tuguntke/linkwijzer)', 'Accept': 'application/json'})
            r = _open.getresponse()
            tekst = r.read()
            if r.status != 200:
                raise RuntimeError(f'status {r.status} {tekst[:80]!r}')
            return json.loads(tekst)
        except Exception as e:
            if _open:
                _open.close()
            _open = None
            print(pad, e, flush=True)
            if poging == 2:
                raise RuntimeError(f'{pad}: {e}')
            time.sleep(120)


def alles(gen, soort):
    rijen, totaal, begin = [], None, time.time()
    while totaal is None or len(rijen) < totaal:
        d = haal(f'{gen}/{soort}?offset={len(rijen)}&count=2000')
        totaal = d['TotalCount']
        if not d['Result']:
            break
        rijen += d['Result']
    if len(rijen) != totaal:
        raise RuntimeError(f'{soort}: {len(rijen)} van {totaal} ontvangen')
    print(soort, totaal, f'{time.time() - begin:.0f} s', flush=True)
    return rijen


def punt(wkt):
    """Midden van een WKT-geometrie; voor een punt is dat het punt zelf."""
    g = [float(x) for x in re.findall(r'-?\d+\.?\d*(?:[eE]-?\d+)?', wkt or '')]
    if len(g) < 2:
        return None
    x, y = g[0::2], g[1::2]
    return round((min(x) + max(x)) / 2, 5), round((min(y) + max(y)) / 2, 5)


def lijn(wkt):
    """Lijn als [(x, y), ...]; alleen gewone LINESTRINGs hebben een begin en eind."""
    if not (wkt or '').startswith('LINESTRING'):
        return []
    g = [float(x) for x in re.findall(r'-?\d+\.?\d*(?:[eE]-?\d+)?', wkt)]
    return list(zip(g[0::2], g[1::2]))


KX, KY = 111320 * math.cos(math.radians(53)), 111200  # meter per graad


def afstand(p, a, b):
    """Afstand in meters van punt p tot lijnstuk a-b."""
    px, py, bx, by = (p[0] - a[0]) * KX, (p[1] - a[1]) * KY, (b[0] - a[0]) * KX, (b[1] - a[1]) * KY
    q = bx * bx + by * by
    t = max(0, min(1, (px * bx + py * by) / q)) if q else 0
    return math.hypot(px - t * bx, py - t * by)


def dunner(g, marge=4):
    """Minder punten, hoogstens `marge` meter afwijking (Douglas-Peucker)."""
    houd, stapel = {0, len(g) - 1}, [(0, len(g) - 1)]
    while stapel:
        a, b = stapel.pop()
        if b - a < 2:
            continue
        d, i = max((afstand(g[i], g[a], g[b]), i) for i in range(a + 1, b))
        if d > marge:
            houd.add(i)
            stapel += [(a, i), (i, b)]
    return [g[i] for i in sorted(houd)]


def netwerk(g, objecten, vakken_van):
    """Vaarwegvakken met knooppunten, lengte, vorm en diepte; koppelt bruggen en sluizen aan vakken."""
    namen = {w['Id']: w.get('Name') for w in alles(g, 'fairway')}
    diepte, maxdiep, snel = {}, {}, {}
    for d in alles(g, 'fairwaydepth'):
        w = d.get('MinimalDepthUpperLimit')
        if w is not None:
            diepte.setdefault(d.get('RouteId'), []).append((d['RouteKmBegin'], d['RouteKmEnd'], round(-w, 2), d.get('ReferenceLevel')))
    for d in alles(g, 'maximumdimensions'):
        if d.get('GeneralDepth'):
            maxdiep.setdefault(d.get('RouteId'), []).append((d['RouteKmBegin'], d['RouteKmEnd'], d['GeneralDepth']))
    try:
        for d in alles(g, 'maximumspeed'):
            snel.setdefault(d.get('RouteId'), []).append((d.get('RouteKmBegin'), d.get('RouteKmEnd'), [d.get('Speed'), d.get('ShipType')]))
    except Exception as e:
        print('snelheid niet beschikbaar:', e)

    def raakt(lijst, a, b):
        return [x for x in lijst if x[0] is not None and x[1] is not None and min(x[1], b) - max(x[0], a) > .005]

    knoop, punten, vakken = {}, [], []
    for s in alles(g, 'section'):
        l = lijn(s.get('Geometry'))
        if len(l) < 2 or not any(binnen(p) for p in l) or not s.get('StartJunctionId') or not s.get('EndJunctionId'):
            continue
        for j, p in ((s['StartJunctionId'], l[0]), (s['EndJunctionId'], l[-1])):
            if j not in knoop:
                knoop[j] = len(punten)
                punten.append([round(p[0], 5), round(p[1], 5)])
        a, b = sorted((s.get('RouteKmBegin') or 0, s.get('RouteKmEnd') or 0))
        d, m = raakt(diepte.get(s.get('RouteId'), []), a, b), raakt(maxdiep.get(s.get('RouteId'), []), a, b)
        v = raakt(snel.get(s.get('RouteId'), []), a, b)
        ondiep = min(d, key=lambda x: x[2]) if d else None
        vakken.append(kaal({'id': s['Id'], 'a': knoop[s['StartJunctionId']], 'b': knoop[s['EndJunctionId']], 'km': s.get('Length'), 'naam': namen.get(s.get('FairwayId')),
                            'd': ondiep[2] if ondiep else None, 'dp': ondiep[3] if ondiep else None, 'md': min(x[2] for x in m) if m else None, 'soort': s.get('TypeId'), 'kant': s.get('Direction'),
                            'snel': [x[2] for x in v], 'g': [round(c * 1e5) for p in dunner(l) for c in p]}))
    bekend = {v['id'] for v in vakken}
    los = 0
    for o in objecten:
        ids = sorted(i for i in vakken_van.get(o['id'], ()) if i in bekend)
        if not ids:
            p, beste = (o['x'], o['y']), (40, None)
            for v in vakken:
                q = [(v['g'][i] / 1e5, v['g'][i + 1] / 1e5) for i in range(0, len(v['g']), 2)]
                if min(x[0] for x in q) - .002 <= p[0] <= max(x[0] for x in q) + .002 and min(x[1] for x in q) - .002 <= p[1] <= max(x[1] for x in q) + .002:
                    beste = min(beste, (min(afstand(p, q[i], q[i + 1]) for i in range(len(q) - 1)), v['id']), key=lambda x: x[0])
            ids = [beste[1]] if beste[1] else []
            los += not ids
        o['vak'] = ids
    print('vakken', len(vakken), 'knopen', len(punten), 'objecten zonder vak', los)
    return {'knopen': punten, 'vakken': vakken}


def binnen(p):
    return p and WEST <= p[0] <= OOST and ZUID <= p[1] <= NOORD


def kaal(o):
    """Laat lege velden weg."""
    return {k: v for k, v in o.items() if v not in (None, '', [], {})}


def dagen(schema):
    u = {k: [kaal({'v': t.get('FromTime'), 't': t.get('ToTime'), 'a': t.get('Recommendation'), 'n': t.get('Note')}) for t in schema[k].get('OperatingTimes') or []]
         for k in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Holiday') if isinstance(schema.get(k), dict)}
    return {'van': schema.get('From'), **kaal({'n': schema.get('Note')}), **u}


def main():
    gen = haal('geogeneration')
    g = gen['GeoGeneration']
    openingen, vakken_van = {}, {}
    for o in alles(g, 'opening'):
        if o.get('ParentGeoType') == 'bridge' and o.get('FairwaySectionId'):
            vakken_van.setdefault(o.get('ParentId'), set()).add(o['FairwaySectionId'])
        openingen.setdefault((o.get('ParentGeoType'), o.get('ParentId')), []).append(kaal({
            's': o.get('Type'), 'b': o.get('Width'), 'h': o.get('ClearanceHeightClosed'), 'nap': o.get('HeightClosed'),
            'ho': o.get('ClearanceHeightOpened'), 'n': o.get('Note'), 'min': o.get('PassageDurationM')}))
    bruggen = []
    for b in alles(g, 'bridge'):
        if b.get('FairwaySectionId'):
            vakken_van.setdefault(b['Id'], set()).add(b['FairwaySectionId'])
        p = punt(b.get('Geometry'))
        if binnen(p) and b.get('Condition') in (None, 'CONSTRUCTED'):
            bruggen.append(kaal({'id': b['Id'], 'naam': b.get('Name'), 'x': p[0], 'y': p[1], 'plaats': b.get('City'), 'kan': 1 if b.get('CanOpen') else None,
                                 'tijd': b.get('OperatingTimesId'), 'tel': b.get('PhoneNumber'), 'peil': b.get('Referencelevel'), 'mhw': b.get('MhwReferenceLevel'),
                                 'n': b.get('Note'), 'op': openingen.get(('bridge', b['Id']))}))
    kolken = {}
    for c in alles(g, 'chamber'):
        kolken.setdefault(c.get('ParentId'), []).append(c)
    sluizen = []
    for s in alles(g, 'lock'):
        if s.get('FairwaySectionId'):
            vakken_van.setdefault(s['Id'], set()).add(s['FairwaySectionId'])
        p = punt(s.get('Geometry'))
        if binnen(p) and s.get('Condition') in (None, 'CONSTRUCTED'):
            k = kolken.get(s['Id'], [])
            sluizen.append(kaal({'id': s['Id'], 'naam': s.get('Name'), 'x': p[0], 'y': p[1], 'plaats': s.get('City'), 'tijd': s.get('OperatingTimesId'), 'tel': s.get('PhoneNumber'),
                                 'n': s.get('Note'), 'kolk': [kaal({'l': c.get('Length'), 'b': c.get('Width'), 'p': c.get('GateWidth'), 'min': c.get('PassageDurationM'), 'dr': c.get('SillDepthBeBu'), 'dr2': c.get('SillDepthBoBi')}) for c in k]}))
    net = netwerk(g, bruggen + sluizen, vakken_van)
    havens = []
    for s in alles(g, 'touristharbour'):
        p = punt(s.get('Geometry'))
        if binnen(p) and s.get('Name'):
            havens.append(kaal({'naam': s['Name'], 'x': p[0], 'y': p[1], 'vak': s.get('FairwaySectionId')}))
    nodig = {o['tijd'] for o in bruggen + sluizen if 'tijd' in o}
    tijden = {}
    for t in alles(g, 'operatingtimes'):
        if t['Id'] in nodig:
            tijden[t['Id']] = {**kaal({'n': t.get('Note'), 'aanmelden': t.get('SignInPeriod')}), 'week': [dagen(s) for s in t.get('NormalSchedules') or []],
                               'feest': [kaal({'dag': h.get('Holiday'), 'plus': h.get('OffsetDays'), 'u': [kaal({'v': q.get('FromTime'), 't': q.get('ToTime'), 'a': q.get('Recommendation'), 'n': q.get('Note')}) for q in h.get('OperatingTimes') or []]}) for h in t.get('HolidaySchedules') or []],
                               **kaal({'uitz': t.get('ExceptionSchedules')})}
    nieuw = {'v': 1, 'opgehaald': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'bron': gen.get('PublicationDate'),
             'gebied': [WEST, ZUID, OOST, NOORD], 'bruggen': bruggen, 'sluizen': sluizen, 'tijden': tijden, 'net': net, 'havens': havens}
    oud = json.loads(DOEL.read_text('utf-8')) if DOEL.exists() else {}
    for k, minimum in (('bruggen', 500), ('sluizen', 10), ('tijden', 100), ('havens', 50), ('net', 500)):
        tel = lambda d: len(d.get(k, {}).get('vakken', []) if k == 'net' else d.get(k, []))
        n = tel(nieuw)
        print(k, n)
        if n < minimum or n < .8 * tel(oud):
            sys.exit(f'{k}: {n} is te weinig, oude gegevens blijven staan')
    DOEL.write_text(json.dumps(nieuw, ensure_ascii=False, separators=(',', ':')), 'utf-8')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f'::error::{type(e).__name__}: {e}'.replace('\n', ' '))  # zichtbaar op de pagina van de taak
        raise
