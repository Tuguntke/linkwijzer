#!/usr/bin/env python3
"""Haalt bruggen, sluizen en bedientijden op bij Vaarweginformatie (Rijkswaterstaat, CC0)
en zet ze compact in vaarwegen.json. Draait wekelijks via .github/workflows/windroos-vaarwegen.yml.
Schrijft niets weg als de gegevens onvolledig lijken."""
import datetime, json, pathlib, re, sys, time, urllib.request

BASIS = 'https://www.vaarweginformatie.nl/wfswms/dataservice/1.4/'
DOEL = pathlib.Path(__file__).with_name('vaarwegen.json')
WEST, ZUID, OOST, NOORD = 4.70, 52.30, 6.35, 53.52  # Friesland, IJsselmeer, Markermeer en randmeren


def haal(pad):
    for poging in range(4):
        try:
            r = urllib.request.Request(BASIS + pad, headers={'User-Agent': 'windroos-app (github.com/Tuguntke/linkwijzer)', 'Accept': 'application/json'})
            with urllib.request.urlopen(r, timeout=90) as f:
                return json.load(f)
        except Exception as e:
            if poging == 3:
                raise RuntimeError(f'{pad}: {e}')
            time.sleep(5 * (poging + 1))


def alles(gen, soort):
    rijen, totaal = [], None
    while totaal is None or len(rijen) < totaal:
        d = haal(f'{gen}/{soort}?offset={len(rijen)}&count=500')
        totaal = d['TotalCount']
        if not d['Result']:
            break
        rijen += d['Result']
    if len(rijen) != totaal:
        raise RuntimeError(f'{soort}: {len(rijen)} van {totaal} ontvangen')
    return rijen


def punt(wkt):
    """Midden van een WKT-geometrie; voor een punt is dat het punt zelf."""
    g = [float(x) for x in re.findall(r'-?\d+\.?\d*(?:[eE]-?\d+)?', wkt or '')]
    if len(g) < 2:
        return None
    x, y = g[0::2], g[1::2]
    return round((min(x) + max(x)) / 2, 5), round((min(y) + max(y)) / 2, 5)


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
    openingen = {}
    for o in alles(g, 'opening'):
        openingen.setdefault((o.get('ParentGeoType'), o.get('ParentId')), []).append(kaal({
            's': o.get('Type'), 'b': o.get('Width'), 'h': o.get('ClearanceHeightClosed'), 'nap': o.get('HeightClosed'),
            'ho': o.get('ClearanceHeightOpened'), 'n': o.get('Note'), 'min': o.get('PassageDurationM')}))
    bruggen = []
    for b in alles(g, 'bridge'):
        p = punt(b.get('Geometry'))
        if binnen(p) and b.get('Condition') in (None, 'CONSTRUCTED'):
            bruggen.append(kaal({'id': b['Id'], 'naam': b.get('Name'), 'x': p[0], 'y': p[1], 'plaats': b.get('City'), 'kan': 1 if b.get('CanOpen') else None,
                                 'tijd': b.get('OperatingTimesId'), 'tel': b.get('PhoneNumber'), 'peil': b.get('Referencelevel'), 'mhw': b.get('MhwReferenceLevel'),
                                 'n': b.get('Note'), 'vak': b.get('FairwaySectionId'), 'op': openingen.get(('bridge', b['Id']))}))
    kolken = {}
    for c in alles(g, 'chamber'):
        kolken.setdefault(c.get('ParentId'), []).append(c)
    sluizen, ruw = [], []
    for s in alles(g, 'lock'):
        p = punt(s.get('Geometry'))
        if binnen(p) and s.get('Condition') in (None, 'CONSTRUCTED'):
            k = kolken.get(s['Id'], [])
            if len(ruw) < 2:
                ruw.append({'sluis': {a: v for a, v in s.items() if a != 'Geometry'}, 'kolk': [{a: v for a, v in c.items() if a != 'Geometry'} for c in k[:1]]})
            sluizen.append(kaal({'id': s['Id'], 'naam': s.get('Name'), 'x': p[0], 'y': p[1], 'plaats': s.get('City'), 'tijd': s.get('OperatingTimesId'), 'tel': s.get('PhoneNumber'),
                                 'n': s.get('Note'), 'vak': s.get('FairwaySectionId'), 'kolk': [kaal({'l': c.get('Length'), 'b': c.get('Width')}) for c in k]}))
    nodig = {o['tijd'] for o in bruggen + sluizen if 'tijd' in o}
    tijden = {}
    for t in alles(g, 'operatingtimes'):
        if t['Id'] in nodig:
            tijden[t['Id']] = {**kaal({'n': t.get('Note'), 'aanmelden': t.get('SignInPeriod')}), 'week': [dagen(s) for s in t.get('NormalSchedules') or []],
                               'feest': [kaal({'dag': h.get('Holiday'), 'plus': h.get('OffsetDays'), 'u': [kaal({'v': q.get('FromTime'), 't': q.get('ToTime'), 'a': q.get('Recommendation'), 'n': q.get('Note')}) for q in h.get('OperatingTimes') or []]}) for h in t.get('HolidaySchedules') or []],
                               **kaal({'uitz': t.get('ExceptionSchedules')})}
    nieuw = {'v': 1, 'opgehaald': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'bron': gen.get('PublicationDate'),
             'gebied': [WEST, ZUID, OOST, NOORD], 'bruggen': bruggen, 'sluizen': sluizen, 'tijden': tijden, 'voorbeeld': ruw}
    oud = json.loads(DOEL.read_text('utf-8')) if DOEL.exists() else {}
    for k, minimum in (('bruggen', 500), ('sluizen', 10), ('tijden', 100)):
        n = len(nieuw[k])
        print(k, n)
        if n < minimum or n < .8 * len(oud.get(k, [])):
            sys.exit(f'{k}: {n} is te weinig, oude gegevens blijven staan')
    DOEL.write_text(json.dumps(nieuw, ensure_ascii=False, separators=(',', ':')), 'utf-8')


if __name__ == '__main__':
    main()
