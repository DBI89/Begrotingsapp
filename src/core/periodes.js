// Periodes afsluiten (stand bevriezen), heropenen, historie en afwijkingen (ontwerp §7.5).
import { berekenStand } from './voortgang.js';
import { periodes } from './model.js';

export class PeriodeError extends Error {}

const VELDEN_AFWIJKING = ['bac', 'ac', 'ev', 'pv', 'gefactureerd', 'pew'];
const bevrorenStand = (p, nr) => p.periodestanden.find((s) => s.nr === nr) || null;

function maakStand(p, nr, extra) {
  const s = berekenStand(p, nr);
  const stand = { nr, peildatum: s.peildatum, activiteiten: s.activiteiten, elementen: s.elementen, ...extra };
  p.periodestanden.push(stand);
  p.periodestanden.sort((a, b) => a.nr - b.nr);
  return stand;
}

export function sluitPeriode(p, { door, datum }) {
  const nr = p.meta.peilperiode;
  if (bevrorenStand(p, nr)) throw new PeriodeError(`Periode ${nr} is al afgesloten.`);
  const open = [];
  for (let n = 1; n < nr; n++) if (!bevrorenStand(p, n)) open.push(n);
  if (open.length) {
    throw new PeriodeError(`Sluit eerst periode ${open[0]}${open.length > 1 ? ` t/m ${open[open.length - 1]}` : ''} af.`);
  }
  return maakStand(p, nr, { afgeslotenOp: datum, door, bron: 'app' });
}

/** Na de import van een werkboek: periode 1 t/m peilperiode−1 in één keer afsluiten. */
export function sluitImportPeriodes(p, { datum }) {
  for (let n = 1; n < p.meta.peilperiode; n++) {
    if (!bevrorenStand(p, n)) maakStand(p, n, { afgeslotenOp: datum, door: 'overgenomen uit werkboek', bron: 'import' });
  }
}

export function heropenPeriode(p, { door, datum, reden }) {
  if (!String(reden ?? '').trim()) throw new PeriodeError('Geef een reden op voor het heropenen.');
  const laatste = p.periodestanden[p.periodestanden.length - 1];
  if (!laatste) throw new PeriodeError('Er is nog geen afgesloten periode.');
  p.periodestanden.pop();
  p.meta.heropeningen.push({ nr: laatste.nr, op: datum, door, reden: reden.trim() });
  return laatste.nr;
}

/** De bevroren stand van een afgesloten periode, anders de herberekening. */
export function standVoor(p, nr) {
  const b = bevrorenStand(p, nr);
  return b ? { stand: b, bevroren: true } : { stand: berekenStand(p, nr), bevroren: false };
}

/** Totalen per periode voor S-curve en CPI/SPI-verloop. Na de peilperiode alleen de geplande waarde. */
export function historie(p, elementId = p.elementen[0].id) {
  return periodes(p).map(({ nr, einde }) => {
    if (nr > p.meta.peilperiode) {
      const st = berekenStand(p, nr);
      const pv = (st.elementen[elementId] || st.activiteiten[elementId])?.pv ?? null;
      return { nr, peildatum: einde, pv, ev: null, ac: null, gefactureerd: null, cpi: null, spi: null, bevroren: false };
    }
    const { stand, bevroren } = standVoor(p, nr);
    const t = stand.elementen[elementId] || stand.activiteiten[elementId];
    // Element dat in deze (bevroren) stand nog niet bestond: geen gegevens.
    if (!t) return { nr, peildatum: einde, pv: null, ev: null, ac: null, gefactureerd: null, cpi: null, spi: null, bevroren };
    return { nr, peildatum: einde, pv: t.pv, ev: t.ev, ac: t.ac, gefactureerd: t.gefactureerd, cpi: t.cpi, spi: t.spi, bevroren };
  });
}

/** Verschillen tussen bevroren standen en de herberekening met de huidige gegevens. */
export function afwijkingen(p) {
  const uit = [];
  for (const b of p.periodestanden) {
    const nu = berekenStand(p, b.nr);
    for (const [id, g] of Object.entries(nu.activiteiten)) {
      const oud = b.activiteiten[id];
      for (const veld of VELDEN_AFWIJKING) {
        const was = oud ? oud[veld] : 0;
        if (Math.abs(g[veld] - was) >= 0.005) uit.push({ nr: b.nr, activiteitId: id, veld, bevroren: was, actueel: g[veld] });
      }
    }
  }
  return uit;
}
