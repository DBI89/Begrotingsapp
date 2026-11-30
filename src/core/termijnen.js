// Termijnoverzichten (niveau 2): per activiteit (of werkpakket/werkdomein) en per periode de geplande waarde (termijnschema),
// actuele kosten (termijnstaat), verdiende waarde (termijnstand) en het gefactureerde bedrag (termijnfacturen),
// cumulatief of per periode. Zoals werkboekbladen Termijnschema/-staat/-stand/-facturen en Termijnen per periode.
// Afgesloten periodes gebruiken de bevroren stand (zoals Historie); na de peilperiode alleen de geplande waarde.
import { periodes, korteCode } from './model.js';
import { berekenStand } from './voortgang.js';
import { standVoor } from './periodes.js';

export const GROOTHEDEN = [
  { key: 'pv', label: 'Geplande waarde (PV)', blad: 'Termijnschema' },
  { key: 'ac', label: 'Actuele kosten (AC)', blad: 'Termijnstaat' },
  { key: 'ev', label: 'Verdiende waarde (EV)', blad: 'Termijnstand' },
  { key: 'gefactureerd', label: 'Gefactureerd', blad: 'Termijnfacturen' },
];
export const NIVEAUS = [
  { niveau: 4, label: 'Activiteit' },
  { niveau: 3, label: 'Werkpakket' },
  { niveau: 2, label: 'Werkdomein' },
];

const EPS = 0.005;

/**
 * @param {object} p project
 * @param {{grootheid?:'pv'|'ac'|'ev'|'gefactureerd', niveau?:2|3|4, cumulatief?:boolean}} o
 * @returns {{perioden:{nr:number,einde:string,bevroren:boolean,toekomst:boolean}[], rijen:object[], totaal:object}}
 *   Elke rij: {id, code, naam, budget, waarden:(number|null)[], eerste, laatste, totaal}. null = (nog) geen gegevens.
 */
export function termijnen(p, { grootheid = 'pv', niveau = 4, cumulatief = false } = {}) {
  const peil = p.meta.peilperiode;
  const elementen = p.elementen.filter((e) => e.niveau === niveau);
  const projectId = p.elementen[0].id;
  const standen = periodes(p).map(({ nr, einde }) => {
    const toekomst = nr > peil;
    const { stand, bevroren } = toekomst ? { stand: berekenStand(p, nr), bevroren: false } : standVoor(p, nr);
    return { nr, einde, toekomst, bevroren, stand };
  });
  const huidig = standen[Math.min(peil, standen.length) - 1]?.stand || berekenStand(p, peil);
  const waarde = (s, id) => {
    if (s.toekomst && grootheid !== 'pv') return null;
    const g = s.stand.activiteiten[id] || s.stand.elementen[id];
    return g ? g[grootheid] : null;
  };
  const maakRij = (basis, cum) => {
    const waarden = cumulatief ? cum : cum.map((v, i) => (v == null ? null : v - (i ? cum[i - 1] ?? 0 : 0)));
    // Eerste periode met een bedrag; laatste periode = waarin het cumulatieve maximum bereikt wordt.
    const bekend = cum.map((v, i) => [v, i]).filter(([v]) => v != null);
    const max = Math.max(0, ...bekend.map(([v]) => v));
    const eerste = max > EPS ? bekend.find(([v]) => v > EPS)[1] + 1 : null;
    const laatste = max > EPS ? bekend.find(([v]) => v >= max - EPS)[1] + 1 : null;
    const laatsteBekend = bekend.length ? bekend[bekend.length - 1][0] : null;
    return { ...basis, waarden, eerste, laatste, totaal: laatsteBekend };
  };
  const rijen = elementen.map((e) => {
    const g = huidig.activiteiten[e.id] || huidig.elementen[e.id];
    return maakRij({ id: e.id, code: korteCode(p, e.code), naam: e.naam, budget: g ? g.bac : 0 }, standen.map((s) => waarde(s, e.id)));
  });
  const totaal = maakRij({ id: projectId, code: '', naam: 'Totaal', budget: huidig.elementen[projectId]?.bac ?? 0 }, standen.map((s) => waarde(s, projectId)));
  return {
    perioden: standen.map(({ nr, einde, bevroren, toekomst }) => ({ nr, einde, bevroren, toekomst })),
    rijen, totaal,
  };
}
