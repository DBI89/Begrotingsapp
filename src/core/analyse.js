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
