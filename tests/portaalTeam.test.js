// Staf koppelen aan het team uit Projectorganisatie (portaal.structuur.team): op portaal-id, éénmalig op naam;
// naam, rol en bedrijf uit het portaal, functiegroep, vakgebied, specialisme en inzet lokaal; nooit verwijderen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseProject } from '../src/core/storage.js';
import { koppelTeam } from '../src/core/portaalProject.js';
import { nieuwStaflid, stafVoorNaam } from '../src/core/staf.js';
import { capaciteit } from '../src/core/capaciteit.js';
import { urenPerFunctie } from '../src/core/analyse.js';
import { ontwerpbudgetBesteed } from '../src/core/besteed.js';

const TEKST = readFileSync(new URL('../voorbeelden/vbg-gemalen.begroting.json', import.meta.url), 'utf8');
const vbg = () => parseProject(TEKST);
const leeg = (staf = []) => ({ staf });
const lid = (velden) => nieuwStaflid({ functieId: 'Functie 03', vakgebied: 'X', specialisme: 'Y', inzet: { 1: 0.5 }, ...velden });

test('koppelen op naam (hoofdletterongevoelig, getrimd): portaalId bewaard, naam/rol/bedrijf bijgewerkt, lokale velden blijven', () => {
  const p = leeg([lid({ naam: 'anna de vries', rol: 'oud', bedrijf: 'Oud bv' })]);
  const r = koppelTeam(p, [{ id: 't1', naam: '  Anna de Vries ', rol: 'Projectleider', organisatie: 'Van Boekel', soort: 'persoon' }]);
  assert.equal(p.staf.length, 1);
  const s = p.staf[0];
  assert.equal(s.portaalId, 't1');
  assert.equal(s.naam, 'Anna de Vries');
  assert.equal(s.rol, 'Projectleider');
  assert.equal(s.bedrijf, 'Van Boekel');
  assert.equal(s.functieId, 'Functie 03');
  assert.equal(s.vakgebied, 'X');
  assert.equal(s.specialisme, 'Y');
  assert.deepEqual(s.inzet, { 1: 0.5 });
  assert.equal(r.bijgewerkt, 1);
  assert.equal(r.toegevoegd, 0);
});

test('koppelen op portaalId gaat voor naam; naam alleen voor wie nog niet gekoppeld is', () => {
  const a = lid({ naam: 'Piet', portaalId: 't2' });
  const b = lid({ naam: 'Klaas' });
  const p = leeg([a, b]);
  koppelTeam(p, [{ id: 't2', naam: 'Klaas', rol: 'Constructeur', organisatie: 'X' }]);
  assert.equal(p.staf.length, 2);
  assert.equal(a.naam, 'Klaas');
  assert.equal(a.rol, 'Constructeur');
  assert.equal(b.portaalId, undefined, 'Klaas (lokaal) niet aan t2 gekoppeld');
});

test('een staflid dat al aan een ander portaallid hangt, wordt niet op naam gekoppeld', () => {
  const a = lid({ naam: 'Jan', portaalId: 'ander' });
  const p = leeg([a]);
  const r = koppelTeam(p, [{ id: 'ander', naam: 'Jan' }, { id: 't9', naam: 'Jan', rol: 'Tweede Jan' }]);
  assert.equal(p.staf.length, 2);
  assert.equal(r.toegevoegd, 1);
  assert.equal(p.staf[1].portaalId, 't9');
});

test('nieuw persoon (of zonder soort) wordt staflid met lege functiegroep; organisatie en nieuw-inactief niet', () => {
  const p = leeg();
  const r = koppelTeam(p, [
    { id: 'a', naam: 'Anna', rol: 'Projectleider', organisatie: 'Van Boekel', soort: 'persoon' },
    { id: 'b', naam: 'Bert', rol: 'Tekenaar', organisatie: 'Nobleo' },
    { id: 'c', naam: 'Waterschap', rol: 'Opdrachtgever', soort: 'organisatie' },
    { id: 'd', naam: 'Dirk', actief: false },
    { id: 'e', naam: '   ' },
  ]);
  assert.deepEqual(p.staf.map((s) => s.naam), ['Anna', 'Bert']);
  assert.equal(r.toegevoegd, 2);
  for (const s of p.staf) {
    assert.equal(s.functieId, '');
    assert.equal(s.vakgebied, '');
    assert.equal(s.specialisme, '');
    assert.deepEqual(s.inzet, {});
    assert.ok(s.id);
  }
  assert.deepEqual(p.staf.map((s) => [s.portaalId, s.rol, s.bedrijf]), [['a', 'Projectleider', 'Van Boekel'], ['b', 'Tekenaar', 'Nobleo']]);
});

test('een organisatie met dezelfde naam als een staflid koppelt niet', () => {
  const s = lid({ naam: 'Nobleo' });
  const p = leeg([s]);
  koppelTeam(p, [{ id: 'o', naam: 'Nobleo', soort: 'organisatie', rol: 'Opdrachtgever' }]);
  assert.equal(s.portaalId, undefined);
  assert.equal(s.rol, '');
  assert.equal(p.staf.length, 1);
});

test('inactief of verdwenen: nooit verwijderd, niet bijgewerkt, wel geteld', () => {
  const a = lid({ naam: 'Anna', portaalId: 'a', rol: 'R' });
  const b = lid({ naam: 'Bert', portaalId: 'b', rol: 'R' });
  const c = lid({ naam: 'Cor', rol: 'R' });
  const p = leeg([a, b, c]);
  const r = koppelTeam(p, [{ id: 'a', naam: 'Anna X', rol: 'Nieuw', actief: false }, { id: 'z', naam: 'Zus' }]);
  assert.deepEqual(p.staf.map((s) => s.naam), ['Anna', 'Bert', 'Cor', 'Zus']);
  assert.equal(a.rol, 'R');
  assert.equal(b.portaalId, 'b');
  assert.equal(r.nietActief, 2, 'Anna (actief: false) en Bert (verdwenen)');
});

test('een inactief portaallid koppelt wel op naam (portaalId), zonder bijwerken', () => {
  const a = lid({ naam: 'Anna', rol: 'R' });
  const p = leeg([a]);
  koppelTeam(p, [{ id: 'a', naam: 'anna', rol: 'Nieuw', actief: false }]);
  assert.equal(a.portaalId, 'a');
  assert.equal(a.naam, 'Anna');
  assert.equal(a.rol, 'R');
});

test('leeg of ontbrekend team verandert niets', () => {
  for (const team of [undefined, null, [], [null, 'x']]) {
    const p = leeg([lid({ naam: 'Anna', portaalId: 'a' })]);
    const voor = structuredClone(p);
    const r = koppelTeam(p, team);
    assert.deepEqual(p, voor);
    assert.deepEqual(r, { toegevoegd: 0, bijgewerkt: 0, nietActief: 0 });
  }
});

test('tweede keer koppelen met hetzelfde team verandert niets', () => {
  const p = leeg([lid({ naam: 'Anna' })]);
  const team = [{ id: 'a', naam: 'Anna', rol: 'PL', organisatie: 'VB' }, { id: 'b', naam: 'Bert' }];
  koppelTeam(p, team);
  const voor = structuredClone(p);
  const r = koppelTeam(p, team);
  assert.deepEqual(p, voor);
  assert.deepEqual(r, { toegevoegd: 0, bijgewerkt: 0, nietActief: 0 });
});

test('AFAS: naamswijziging uit het portaal bewaart de oude naam als afasNaam; uren blijven op het staflid', () => {
  const p = vbg();
  const s = p.staf.find((x) => x.naam === 'Davy Bijleveld');
  const urenVoor = p.uren.regels.filter((r) => r.naam === 'Davy Bijleveld').length;
  assert.ok(urenVoor > 0, 'voorbeeld heeft uren voor Davy');
  const cap = capaciteit(p), func = urenPerFunctie(p), besteed = ontwerpbudgetBesteed(p, p.meta.peilperiode);
  koppelTeam(p, [{ id: 'd', naam: 'Davy Bijleveld' }]); // eerst gekoppeld op naam
  koppelTeam(p, [{ id: 'd', naam: 'D. Bijleveld-Jansen', rol: 'Ontwerpleider' }]);
  assert.equal(s.naam, 'D. Bijleveld-Jansen');
  assert.equal(s.afasNaam, 'Davy Bijleveld');
  assert.equal(stafVoorNaam(p, 'davy  bijleveld'), s);
  assert.equal(stafVoorNaam(p, 'D. Bijleveld-Jansen'), s);
  assert.deepEqual(urenPerFunctie(p), func);
  assert.deepEqual(ontwerpbudgetBesteed(p, p.meta.peilperiode), besteed);
  const capNa = capaciteit(p);
  assert.equal(capNa.medewerkers.length, cap.medewerkers.length, 'geen extra rij "buiten staf"');
  assert.deepEqual(capNa.medewerkers.map((m) => m.totaalWerkelijk), cap.medewerkers.map((m) => m.totaalWerkelijk));
  // Nog een naamswijziging: de AFAS-naam blijft de eerste (de naam in AFAS)
  koppelTeam(p, [{ id: 'd', naam: 'Davy Jansen' }]);
  assert.equal(s.afasNaam, 'Davy Bijleveld');
});

test('AFAS: alleen hoofdletters/spaties anders → geen afasNaam nodig', () => {
  const s = lid({ naam: 'anna  de vries' });
  const p = leeg([s]);
  koppelTeam(p, [{ id: 'a', naam: 'Anna de Vries' }]);
  assert.equal(s.afasNaam, undefined);
});

test('stafVoorNaam: AFAS-naam gaat voor de naam van een ander staflid', () => {
  const a = lid({ naam: 'Nieuwe Naam', afasNaam: 'Piet' });
  const b = lid({ naam: 'Piet' });
  const p = leeg([b, a]);
  assert.equal(stafVoorNaam(p, 'piet'), a);
  assert.equal(stafVoorNaam(p, 'Nieuwe naam'), a);
  assert.equal(stafVoorNaam(p, 'onbekend'), null);
});

test('éénmalig koppelen op naam kijkt ook naar de AFAS-naam (getrimd, hoofdletterongevoelig): geen lege dubbele', () => {
  const s = lid({ naam: 'D. Bijleveld', afasNaam: 'Davy Bijleveld' });
  const p = leeg([s]);
  const r = koppelTeam(p, [{ id: 'd', naam: '  davy bijleveld ', rol: 'OL', organisatie: 'Nobleo' }]);
  assert.equal(p.staf.length, 1);
  assert.equal(r.toegevoegd, 0);
  assert.equal(s.portaalId, 'd');
  assert.equal(s.naam, 'davy bijleveld');
  assert.equal(s.functieId, 'Functie 03');
  assert.equal(stafVoorNaam(p, 'Davy Bijleveld'), s);
});

test('inactief of verdwenen gekoppeld lid krijgt nietInPortaal; weer actief haalt het weg', () => {
  const a = lid({ naam: 'Anna', portaalId: 'a' });
  const b = lid({ naam: 'Bert', portaalId: 'b' });
  const c = lid({ naam: 'Cor', portaalId: 'c' });
  const p = leeg([a, b, c]);
  koppelTeam(p, [{ id: 'a', naam: 'Anna', actief: false }, { id: 'c', naam: 'Cor' }]);
  assert.equal(a.nietInPortaal, true);
  assert.equal(b.nietInPortaal, true);
  assert.equal(c.nietInPortaal, undefined);
  const voor = structuredClone(p);
  koppelTeam(p, [{ id: 'a', naam: 'Anna', actief: false }, { id: 'c', naam: 'Cor' }]);
  assert.deepEqual(p, voor, 'idempotent');
  koppelTeam(p, [{ id: 'a', naam: 'Anna' }, { id: 'b', naam: 'Bert' }, { id: 'c', naam: 'Cor' }]);
  for (const s of [a, b, c]) assert.equal(s.nietInPortaal, undefined, s.naam);
});
