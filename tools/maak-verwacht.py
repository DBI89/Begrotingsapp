"""Leest de berekende waarden uit het VBG-werkboek en schrijft ze als verwachte uitkomsten
voor de acceptatietest: tests/fixtures/vbg-verwacht.json.

Gebruik:  python3 -I tools/maak-verwacht.py tests/fixtures/VBG-Kostenvoortgang_v2.2.xlsx 000996
"""
import json
import sys
from collections import Counter

import openpyxl

pad, projectnummer = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(pad, data_only=True)


def code(c):
    return projectnummer + c[1:] if isinstance(c, str) and c.startswith('C.') else c


def num(v):
    return None if v in (None, '', '#N/A') else v


KOL = {  # 3.Voortgang: kolomnummer -> sleutel in de app
    10: 'procentVorige', 11: 'procent', 12: 'procentGepland', 13: 'bac', 14: 'acVorige', 15: 'ac', 16: 'acDeze',
    17: 'pv', 18: 'ev', 19: 'etc', 20: 'eac2', 21: 'correctie', 22: 'pew', 23: 'deltaEinde', 24: 'wijzigingen',
    25: 'gecorrigeerd', 26: 'deltaGecorrigeerd', 27: 'gefactureerd', 28: 'deltaFacturatie', 29: 'cpi', 30: 'spi',
    31: 'tcpi', 32: 'Regulier', 33: 'Issue', 34: 'Wijziging intern', 35: 'Wijziging extern',
}
v = wb['3.Voortgang']
activiteiten = {}
for r in range(9, 69):
    if v.cell(r, 2).value != 'Lv.3':
        continue
    rec = {k: num(v.cell(r, c).value) for c, k in KOL.items()}
    rec['status'] = v.cell(r, 5).value
    rec['meldingen'] = [m for m in (v.cell(r, 39).value or '').split('; ') if m]
    activiteiten[code(v.cell(r, 1).value)] = rec
totaal = {k: num(v.cell(7, c).value) for c, k in KOL.items()}

h = wb['Historie']
historie = []
for r in range(5, 31):
    if h.cell(r, 1).value is None:
        continue
    historie.append({'nr': h.cell(r, 1).value, 'pv': num(h.cell(r, 3).value), 'ev': num(h.cell(r, 4).value),
                     'ac': num(h.cell(r, 5).value), 'gefactureerd': num(h.cell(r, 6).value)})

c = wb['Controles']
controles = {str(c.cell(r, 1).value): c.cell(r, 3).value for r in range(5, 21)}

o = wb['2.Ontwerpbudget']
def blok(r0, r1, sleutel):
    return {(code(o.cell(r, 1).value) if sleutel == 'code' else o.cell(r, 2).value): o.cell(r, 3).value
            for r in range(r0, r1 + 1)}
ontwerpbudget = {'fase': blok(6, 12, 'code'), 'werkdomein': blok(17, 19, 'code'),
                 'vakgebied': blok(24, 39, 'naam'), 'specialisme': blok(44, 59, 'naam')}

reg = wb['Voortgang - Registratie']
bon = {'regels': 0, 'uren': 0.0, 'kosten': 0.0}
for r in range(5, 3001):
    if reg.cell(r, 1).value is None:
        continue
    if reg.cell(r, 24).value == 11 and reg.cell(r, 25).value == 1 and reg.cell(r, 18).value:
        bon['regels'] += 1
        bon['uren'] += reg.cell(r, 10).value or 0
        bon['kosten'] += reg.cell(r, 12).value or 0

b = wb['1.Begroting - Activiteit']
fasen = Counter(b.cell(r, 4).value for r in range(9, 601) if b.cell(r, 2).value in ('Lv.3', 'Lv.4'))

json.dump({'projectnummer': projectnummer, 'peilperiode': wb['0.Projectinformatie']['B14'].value,
           'totaal': totaal, 'activiteiten': activiteiten, 'historie': historie, 'controles': controles,
           'ontwerpbudget': ontwerpbudget, 'bonverzoekP11': bon, 'fasenRegels': dict(fasen)},
          open('tests/fixtures/vbg-verwacht.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('tests/fixtures/vbg-verwacht.json', len(activiteiten), 'activiteiten', bon, dict(fasen))
