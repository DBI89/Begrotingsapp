// Samenvatting voor het Projectportaal, formaat "kosten" (docs/samenvattingen.md van het portaal):
// per activiteit (niveau 4) budget, kosten en verdiende waarde op de peilperiode, en de wijzigingen.
import { berekenStand } from './voortgang.js';
import { MAX_NIVEAU_ELEMENT } from './model.js';
import { serializeProject } from './storage.js';

const getal = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const tekst = (v) => (v == null ? '' : String(v));

/**
 * @param {object} p project  @param {object|null} _structuur projectstructuur van het portaal (voor de vorm van de aanroep)
 * @returns {object|null} null als de stand niet te berekenen is: dan geen samenvatting (nooit nullen over goede cijfers heen)
 */
export function maakSamenvatting(p, _structuur, { nu = new Date() } = {}) {
  const peilperiode = p.meta.peilperiode;
  let stand;
  try { stand = berekenStand(p, peilperiode); } catch { return null; }
  const perWbs = p.elementen.filter((e) => e.niveau === MAX_NIVEAU_ELEMENT).map((e) => {
    const g = stand.activiteiten[e.id];
    return { wbsCode: tekst(e.code), bac: getal(g?.bac), ac: getal(g?.ac), ev: getal(g?.ev) };
  });
  const wijzigingen = p.wijzigingen.map((w) => ({
    nr: tekst(w.nr), wbsCode: w.activiteitCode ? tekst(w.activiteitCode) : null, status: tekst(w.status), bedrag: getal(w.bedrag),
  }));
  return { app: 'kosten', bijgewerkt: nu.toISOString(), peilperiode, perWbs, wijzigingen };
}

/** Bewaren in het portaal: altijd de appstaat; de samenvatting alleen als die te berekenen is. Geeft true als die geschreven is. */
export async function bewaarInPortaal(portaal, p, { nu = new Date() } = {}) {
  await portaal.bewaarAppStaat(serializeProject(p));
  const sam = maakSamenvatting(p, portaal.structuur ?? null, { nu });
  if (!sam) return false;
  await portaal.bewaarSamenvatting(sam);
  return true;
}
