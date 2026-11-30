// Eenmalige import van het werkboek VBG-Kostenvoortgang v2.2 naar een nieuw project (ontwerp §10.1).
// De gelezen waarden zijn de in het werkboek opgeslagen (berekende) waarden; formules worden niet nagerekend.
import { createProject, newId, functieId } from '../core/model.js';
import { serialToIso, parseNlDatum } from '../core/dates.js';
import { FASE_HISTORIE, AANTAL_FUNCTIES } from '../core/lijsten.js';

export class WerkboekError extends Error {}

const BLADEN = ['Begrotingsversies', 'Begroting - Producten', 'Begroting - Staf', '0.Projectinformatie', '1.Begroting - Activiteit', 'Voortgang - Invoer', 'Voortgang - Registratie', 'Facturatie', 'Wijzigingen'];

function lezer(XLSX, ws) {
  const val = (r, c) => {
    const cell = ws[XLSX.utils.encode_cell({ r: r - 1, c })];
    return cell && cell.v !== '' ? cell.v : null;
  };
  return {
    val,
    tekst: (r, c) => { const v = val(r, c); return v == null ? '' : String(v).trim(); },
    getal: (r, c) => { const v = val(r, c); return typeof v === 'number' ? v : (v == null ? 0 : Number(String(v).replace(',', '.')) || 0); },
    datum: (r, c) => {
      const v = val(r, c);
      if (typeof v === 'number') return v > 0 ? serialToIso(v) : null;
      return v == null ? null : parseNlDatum(v);
    },
  };
}

const fase = (f) => FASE_HISTORIE[f] || f || '';

export function importWerkboek(XLSX, data, { projectnummer }) {
  if (!projectnummer) throw new WerkboekError('Geef het projectnummer op.');
  const wb = XLSX.read(data instanceof ArrayBuffer ? new Uint8Array(data) : data, { type: 'array' });
  for (const b of BLADEN) {
    if (!wb.Sheets[b]) throw new WerkboekError(`Blad "${b}" niet gevonden. Is dit het werkboek VBG-Kostenvoortgang v2.2?`);
  }
  const rapport = { waarschuwingen: [] };
  const nr = String(projectnummer);
  const omzetten = (code) => (typeof code === 'string' && /^C(\.|$)/.test(code) ? nr + code.slice(1) : code || '');

  // 0.Projectinformatie
  const pi = lezer(XLSX, wb.Sheets['0.Projectinformatie']);
  const p = createProject({
    projectnummer: nr, naam: pi.tekst(5, 1), omschrijving: pi.tekst(6, 1), versie: pi.tekst(7, 1),
    versiedatum: pi.datum(8, 1), startdatum: pi.datum(9, 1), einddatum: pi.datum(10, 1), periodelengte: pi.getal(13, 1) || 4,
    peilperiode: pi.getal(14, 1) || 1,
  });
  if (!p.meta.startdatum) throw new WerkboekError('De startdatum van het project (0.Projectinformatie, B9) ontbreekt.');
  for (let r = 21; r <= 27; r++) {
    const f = p.fasen.find((x) => x.code === fase(pi.tekst(r, 0)));
    if (f) Object.assign(f, { start: pi.datum(r, 2), eind: pi.datum(r, 3) });
  }
  for (let i = 0; i < AANTAL_FUNCTIES; i++) {
    p.functies[i] = { id: functieId(i + 1), naam: pi.tekst(32 + i, 1), tarief: pi.getal(32 + i, 2) };
  }

  // 1.Begroting - Activiteit: Lv.1–Lv.4 worden niveau 2–5; het project is niveau 1.
  const bg = lezer(XLSX, wb.Sheets['1.Begroting - Activiteit']);
  const root = p.elementen[0];
  const stapel = { 1: root };
  for (let r = 9; r <= 600; r++) {
    const lv = /^Lv\.(\d)$/.exec(bg.tekst(r, 1));
    if (!lv) continue;
    const niveau = +lv[1] + 1;
    const code = omzetten(bg.tekst(r, 0));
    const ouder = stapel[niveau - 1];
    if (!ouder) { rapport.waarschuwingen.push(`Rij ${r}: geen bovenliggende regel, overgeslagen.`); continue; }
    const teller = +code.split('.').pop();
    p.meta.tellers[ouder.id] = Math.max(p.meta.tellers[ouder.id] || 0, teller);
    if (niveau <= 4) {
      const el = { id: newId(), niveau, code, naam: bg.tekst(r, 2), ouderId: ouder.id, teller };
      if (niveau === 4) Object.assign(el, { fase: fase(bg.tekst(r, 3)), afasActiviteit: bg.tekst(r, 6) });
      p.elementen.push(el);
      stapel[niveau] = el;
      for (let n = niveau + 1; n <= 4; n++) delete stapel[n];
    } else {
      const fracties = {};
      for (let i = 0; i < AANTAL_FUNCTIES; i++) {
        const v = bg.getal(r, 8 + i);
        if (v) fracties[functieId(i + 1)] = v;
      }
      p.begrotingsregels.push({
        id: newId(), activiteitId: ouder.id, code, teller, naam: bg.tekst(r, 2), fase: fase(bg.tekst(r, 3)),
        vakgebied: bg.tekst(r, 4), specialisme: bg.tekst(r, 5), uren: bg.getal(r, 7), fracties,
        specifiekBudget: bg.getal(r, 23), toelichting: bg.tekst(r, 27),
      });
    }
  }
  const idVan = new Map(p.elementen.map((e) => [e.code, e.id]));

  // Voortgang - Invoer
  const vi = lezer(XLSX, wb.Sheets['Voortgang - Invoer']);
  for (let r = 7; r <= 200; r++) {
    const code = omzetten(vi.tekst(r, 0));
    if (!code) continue;
    const id = idVan.get(code);
    if (!id) { rapport.waarschuwingen.push(`Voortgang - Invoer rij ${r}: onbekende code ${code}.`); continue; }
    const procent = {};
    for (let n = 1; n <= 26; n++) {
      const v = vi.val(r, 6 + n);
      if (typeof v === 'number') procent[n] = v;
    }
    p.voortgang[id] = {
      procent, startGepland: vi.datum(r, 3), eindGepland: vi.datum(r, 4), startWerkelijk: vi.datum(r, 5),
      eindVerwacht: vi.datum(r, 6), bevinding: vi.tekst(r, 33), maatregel: vi.tekst(r, 34),
      toelichting: vi.tekst(r, 35), eigenaar: vi.tekst(r, 36),
    };
  }

  // Voortgang - Registratie (kolommen A–P)
  const rg = lezer(XLSX, wb.Sheets['Voortgang - Registratie']);
  const regels = [];
  for (let r = 5; r <= 3000; r++) {
    if (rg.val(r, 0) == null) continue;
    regels.push({
      datum: rg.datum(r, 0), week: rg.getal(r, 1), naam: rg.tekst(r, 2), fase: rg.tekst(r, 3),
      werkpakket: rg.tekst(r, 4), code: rg.tekst(r, 5), omschrijving: rg.tekst(r, 6), srt: rg.tekst(r, 7),
      urensoort: rg.tekst(r, 8), uren: rg.getal(r, 9), verkoopprijs: rg.getal(r, 10), verkoopBV: rg.getal(r, 11),
      geacc: rg.getal(r, 12), gereed: rg.getal(r, 13), soortUren: rg.tekst(r, 14), toelichting: rg.tekst(r, 15),
    });
  }
  p.uren = { bestandsnaam: 'VBG-Kostenvoortgang v2.2 (Voortgang - Registratie)', geimporteerdOp: null, regels };

  // Begroting - Staf: rij 14–53; week 1 = kolom K (index 10)
  const sf = lezer(XLSX, wb.Sheets['Begroting - Staf']);
  const functieOpNaam = new Map(p.functies.filter((f) => f.naam).map((f) => [f.naam.trim().toLowerCase(), f.id]));
  for (let r = 14; r <= 53; r++) {
    const naam = sf.tekst(r, 1);
    if (!naam) continue;
    const functie = sf.tekst(r, 3);
    const inzet = {};
    for (let c = 10; c < 10 + 78; c++) { const v = sf.val(r, c); if (typeof v === 'number' && v) inzet[c - 9] = v; }
    if (functie && !functieOpNaam.has(functie.toLowerCase())) rapport.waarschuwingen.push(`Staf rij ${r}: functie "${functie}" niet gevonden.`);
    p.staf.push({ id: newId(), naam, rol: sf.tekst(r, 2), functieId: functieOpNaam.get(functie.toLowerCase()) || '', bedrijf: sf.tekst(r, 4),
      vakgebied: sf.tekst(r, 5), specialisme: sf.tekst(r, 6), inzet });
  }

  // Begroting - Producten: rij 9–200
  const pd = lezer(XLSX, wb.Sheets['Begroting - Producten']);
  const actOpNaam = new Map(p.elementen.filter((e) => e.niveau === 4).flatMap((e) => [[e.naam.trim().toLowerCase(), e.id], [e.code, e.id]]));
  const fid = (naam) => (naam ? functieOpNaam.get(naam.toLowerCase()) || '' : '');
  for (let r = 9; r <= 200; r++) {
    const titel = pd.tekst(r, 2);
    if (!titel && !pd.tekst(r, 1)) continue;
    const act = pd.tekst(r, 6);
    p.producten.push({
      id: newId(), documentnummer: pd.tekst(r, 1), titel, vakgebied: pd.tekst(r, 3), specialisme: pd.tekst(r, 4), fase: fase(pd.tekst(r, 5)),
      activiteitId: act ? actOpNaam.get(omzetten(act)) || actOpNaam.get(act.toLowerCase()) || null : null,
      aantal: pd.getal(r, 7), inzet: pd.getal(r, 8), opsteller: { functieId: fid(pd.tekst(r, 9)), fte: pd.getal(r, 10) },
      controleur: { functieId: fid(pd.tekst(r, 14)), fte: pd.getal(r, 15) }, factorRedo: pd.getal(r, 20),
    });
  }

  // Begrotingsversies: versie 1 (kolom D; datum uit de kop "Versie 1 (dd-mm-jjjj)")
  const bv = lezer(XLSX, wb.Sheets.Begrotingsversies);
  const v1 = { nr: 1, datum: parseNlDatum((/\(([^)]+)\)/.exec(bv.tekst(5, 3)) || [])[1]) || p.meta.versiedatum, door: 'overgenomen uit werkboek',
    omschrijving: 'Versie 1 uit het werkboek', activiteiten: {}, totaal: 0 };
  for (let r = 6; r <= 200; r++) {
    const code = bv.tekst(r, 0);
    if (!/^C\./.test(code)) continue;
    const el = p.elementen.find((e) => e.code === omzetten(code));
    if (!el) { rapport.waarschuwingen.push(`Begrotingsversies rij ${r}: onbekende code ${code}.`); continue; }
    v1.activiteiten[el.id] = { code: el.code, naam: bv.tekst(r, 2) || el.naam, budget: bv.getal(r, 3) };
    v1.totaal += bv.getal(r, 3);
  }
  if (Object.keys(v1.activiteiten).length) p.begrotingsversies.push(v1);

  // Facturatie
  const fz = lezer(XLSX, wb.Sheets.Facturatie);
  for (let r = 5; r <= 304; r++) {
    if (fz.val(r, 0) == null && fz.val(r, 4) == null && fz.val(r, 5) == null) continue;
    const opmerking = fz.tekst(r, 8);
    p.facturen.push({
      id: newId(), ontvangstbon: fz.tekst(r, 0), werkorder: fz.tekst(r, 1), factuurdatum: fz.datum(r, 2),
      omschrijving: fz.tekst(r, 3), activiteitCode: omzetten(fz.tekst(r, 4)), gefactureerd: fz.getal(r, 5),
      afasBedrag: fz.getal(r, 6), afboekingAlsCorrectie: /^ja$/i.test(fz.tekst(r, 7)), opmerking,
      teControleren: /^Controleren:/i.test(opmerking),
    });
  }

  // Wijzigingen
  const wz = lezer(XLSX, wb.Sheets.Wijzigingen);
  for (let r = 5; r <= 304; r++) {
    if (wz.val(r, 0) == null && wz.val(r, 7) == null) continue;
    p.wijzigingen.push({
      id: newId(), nr: wz.tekst(r, 0), datum: wz.datum(r, 1), activiteitCode: omzetten(wz.tekst(r, 2)),
      omschrijving: wz.tekst(r, 4), soort: wz.tekst(r, 5).toLowerCase(), status: wz.tekst(r, 6),
      bedrag: wz.getal(r, 7), opmerking: wz.tekst(r, 8),
    });
  }
  return { project: p, rapport };
}
