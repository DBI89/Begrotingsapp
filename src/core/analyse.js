// Inzichten › Analyse: planning per activiteit (gepland, gereed en verwachte uitloop), resultaat per activiteit
// (budget + pijplijn − prognose einde werk) en uren per functie (begroot naast geschreven).
import { activiteiten, korteCode, elementById, peildatum } from './model.js';
import { standVoor } from './periodes.js';
import { gekoppeldeUren } from './uren.js';
import { stafVoorNaam } from './staf.js';
import { addDays, toMs } from './dates.js';

const DAG = 86400000;
export const NIET_IN_STAF = 'Niet in stafbegroting';
export const ZONDER_FUNCTIE = 'Staf zonder functie';

/** Korte functienaam: het deel voor de eerste "|" (bijv. "Jr. Adviseur | Jr. Constructeur | …" → "Jr. Adviseur"). */
export const korteFunctie = (naam) => String(naam || '').split('|')[0].trim();

/**
 * Planning per activiteit bij de peilperiode. Verwachte einddatum (alleen als de activiteit loopt en achterloopt):
 * start + geplande duur ÷ SPI, de gangbare EVM-schatting (IEAC(t) = geplande duur / SPI).
 */
export function planningPerActiviteit(p, nr = p.meta.peilperiode) {
  const { stand } = standVoor(p, nr);
  const peil = peildatum(p, nr);
  return activiteiten(p).map((a) => {
    const v = p.voortgang[a.id] || {};
    const g = stand.activiteiten[a.id];
    const start = v.startGepland || null, eind = v.eindGepland || null;
    const geldig = !!(start && eind && eind >= start);
    const procent = g?.procent ?? null;
    const spi = g?.spi ?? null;
    let verwachtEind = null;
    if (geldig && procent != null && procent > 0 && procent < 1 && spi != null && spi > 0 && spi < 1) {
      const duur = (toMs(eind) - toMs(start)) / DAG + 1;
      const kandidaat = addDays(start, Math.ceil(duur / spi) - 1);
      if (kandidaat > eind) verwachtEind = kandidaat;
    }
    const ouder = elementById(p, a.ouderId);
    return {
      id: a.id, code: korteCode(p, a.code), naam: a.naam, werkpakket: ouder ? ouder.naam : '',
      start, eind, geldig, procent, spi, verwachtEind,
      teLaat: geldig && eind < peil && (procent ?? 0) < 1,
    };
  });
}

/** Resultaat per activiteit = budget + pijplijn (alles behalve afgewezen) − prognose einde werk. Alleen met kosten of afwijking. */
export function resultaatPerActiviteit(p, nr = p.meta.peilperiode) {
  const { stand } = standVoor(p, nr);
  return activiteiten(p)
    .map((a) => ({ a, g: stand.activiteiten[a.id] }))
    .filter(({ g }) => g && (g.ac > 0.5 || Math.abs(g.deltaGecorrigeerd) > 0.5))
    .map(({ a, g }) => ({ id: a.id, code: korteCode(p, a.code), naam: a.naam, resultaat: g.deltaGecorrigeerd, gecorrigeerd: g.gecorrigeerd, pew: g.pew }))
    .sort((x, y) => x.resultaat - y.resultaat);
}

/**
 * Uren per functie. Begroot = uren × FTE-mix van elke begrotingsregel (hele project). Geschreven = meetellende urenregels
 * t/m de peilperiode; de functie volgt de medewerker in de staflijst.
 */
export function urenPerFunctie(p, nr = p.meta.peilperiode) {
  const uit = new Map(p.functies.map((f) => [f.id, { id: f.id, naam: korteFunctie(f.naam) || f.id, volledig: f.naam || f.id, begroot: 0, geschreven: 0 }]));
  const extra = (id, naam) => { if (!uit.has(id)) uit.set(id, { id, naam, volledig: naam, begroot: 0, geschreven: 0 }); return uit.get(id); };
  for (const r of p.begrotingsregels) {
    for (const [fid, fte] of Object.entries(r.fracties || {})) {
      const x = uit.get(fid);
      if (x) x.begroot += (Number(r.uren) || 0) * (Number(fte) || 0);
    }
  }
  for (const r of gekoppeldeUren(p)) {
    if (!r.teltMee || r.periode == null || r.periode > nr) continue;
    const lid = stafVoorNaam(p, r.naam);
    const x = !lid ? extra(NIET_IN_STAF, NIET_IN_STAF) : uit.get(lid.functieId) || extra(ZONDER_FUNCTIE, ZONDER_FUNCTIE);
    x.geschreven += Number(r.uren) || 0;
  }
  return [...uit.values()].filter((x) => x.begroot > 0.005 || x.geschreven > 0.005);
}

/**
 * Signaal op AC% − EV% (procentpunten van het budget): alleen meer kosten dan verdiend telt.
 * T/m 5 groen, t/m 8 oranje, daarboven rood; meer verdiend dan uitgegeven is groen.
 */
export function mutatieSignaal(verschil) {
  if (verschil == null) return null;
  const v = Math.round(verschil * 1e6) / 1e6; // afronden: 5,0% telt als 5%, ook na rekenen met kommagetallen
  return v <= 0.05 ? 'groen' : v <= 0.08 ? 'oranje' : 'rood';
}

/** Afgesloten periodes (oplopend): alleen die geven een betrouwbaar beeld van de toename t.o.v. de vorige periode. */
export function afgeslotenPeriodes(p) {
  return p.periodestanden.map((s) => s.nr).sort((a, b) => a - b);
}

/**
 * Toename van EV en AC per activiteit tussen de vorige periode en de peilperiode, in euro en als percentage van het budget
 * (BAC) van de activiteit. Verschil = AC% − EV%: positief betekent in deze periode meer uitgegeven dan verdiend.
 * Afgesloten periodes gebruiken de bevroren stand (zoals Historie).
 */
export function periodeMutaties(p, nr = p.meta.peilperiode) {
  const nu = standVoor(p, nr).stand;
  const vorig = nr > 1 ? standVoor(p, nr - 1).stand : null;
  const rij = (id, code, naam, g, v) => {
    const dEv = g.ev - (v?.ev ?? 0), dAc = g.ac - (v?.ac ?? 0);
    const pEv = g.bac ? dEv / g.bac : null, pAc = g.bac ? dAc / g.bac : null;
    const verschil = pEv == null ? null : pAc - pEv;
    return { id, code, naam, bac: g.bac, dEv, dAc, pEv, pAc, verschil, signaal: mutatieSignaal(verschil) };
  };
  const rijen = activiteiten(p)
    .filter((a) => nu.activiteiten[a.id])
    .map((a) => rij(a.id, korteCode(p, a.code), a.naam, nu.activiteiten[a.id], vorig?.activiteiten[a.id]))
    .filter((r) => Math.abs(r.dEv) > 0.5 || Math.abs(r.dAc) > 0.5);
  const root = p.elementen[0].id;
  return { nr, vorige: nr - 1, rijen, totaal: rij(root, '', 'Totaal project', nu.elementen[root], vorig?.elementen[root]) };
}
