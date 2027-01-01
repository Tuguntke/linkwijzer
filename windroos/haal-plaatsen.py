#!/usr/bin/env python3
"""Maakt plaatsen.json uit GeoNames (CC BY 4.0): Nederland, Griekse kust en eilanden, en de Alpen in Italie en Oostenrijk,
met eilanden, meren, havens, bergen en passen.
Plaatsnamen veranderen zelden: een bestand jonger dan 180 dagen blijft staan, tenzij dit script een nieuwere versie heeft."""
import datetime, io, json, pathlib, re, sys, unicodedata, urllib.request, zipfile

VERSIE = 3
DOEL = pathlib.Path(__file__).with_name('plaatsen.json')
BASIS = 'https://download.geonames.org/export/dump/'
PROV = {'North Holland': 'Noord-Holland', 'South Holland': 'Zuid-Holland', 'North Brabant': 'Noord-Brabant'}


def haal(pad):
    with urllib.request.urlopen(urllib.request.Request(BASIS + pad, headers={'User-Agent': 'windroos-app (github.com/Tuguntke/linkwijzer)'}), timeout=120) as f:
        return f.read()


def kaal(s):
    return re.sub('[^a-z]', '', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode())


def main():
    if DOEL.exists():
        oud = json.loads(DOEL.read_text('utf-8'))
        if oud.get('v') == VERSIE and (datetime.date.today() - datetime.date.fromisoformat(oud['op'])).days < 180:
            print('plaatsen.json is recent genoeg')
            return
    regio = {}
    for r in haal('admin1CodesASCII.txt').decode().splitlines():
        c = r.split('\t')
        if c[0].startswith('NL.'):
            regio[c[0][3:]] = PROV.get(c[2], c[2])
    uit = []
    for land in ('NL', 'GR', 'IT', 'AT'):
        begin = len(uit)
        for r in zipfile.ZipFile(io.BytesIO(haal(land + '.zip'))).read(land + '.txt').decode().splitlines():
            c = r.split('\t')
            naam, la, lo, klasse, code, pop, dem = c[1], float(c[4]), float(c[5]), c[6], c[7], int(c[14] or 0), int(c[16] or -9999)
            # Ook eilanden, meren en havens (zeilen) en bekende bergen en passen (skien).
            anders = len([a for a in c[3].split(',') if a])
            eiland = (land in ('NL', 'GR') and code in ('ISL', 'ISLS') or land == 'NL' and code in ('LK', 'LKS') or land == 'GR' and code in ('HBR', 'PRT', 'MARN')
                      or land in ('IT', 'AT') and la > 44 and dem >= 1200 and (code == 'PASS' or code in ('MT', 'MTS', 'PK') and anders >= 2))
            if not eiland and (klasse != 'P' or code in ('PPLH', 'PPLQ', 'PPLW', 'PPLCH')):
                continue
            if land == 'GR' and not eiland and dem > 80 and pop < 1000:
                continue
            if land == 'IT' and not (la > 44 and dem >= 900) and pop < 20000:
                continue
            if land == 'AT' and dem < 700 and pop < 10000:
                continue
            gezien, ander = {kaal(naam)}, []
            for a in c[3].split(','):
                k = kaal(a)
                if len(k) > 2 and len(k) >= .8 * len(re.sub(r'[\s\W\d]', '', a)) and k not in gezien and len(ander) < 8 and not a.isupper():
                    gezien.add(k)
                    ander.append(a)
            # Zonder inwonertal: zo gaat een gelijknamige plaats voor.
            uit.append([naam, round(la, 4), round(lo, 4), land, regio.get(c[10], '') if land == 'NL' else '', 0 if eiland else pop, ander])
        print(land, len(uit) - begin)
        if len(uit) - begin < 500:
            sys.exit(f'::error::{land}: te weinig plaatsen, oud bestand blijft staan')
    DOEL.write_text(json.dumps({'v': VERSIE, 'op': datetime.date.today().isoformat(), 'p': uit}, ensure_ascii=False, separators=(',', ':')), 'utf-8')
    print('totaal', len(uit), DOEL.stat().st_size // 1024, 'kB')


if __name__ == '__main__':
    main()
