// Dashboard: grootheden voor een selectie (project, werkdomein, werkpakket, activiteit), top-overschrijdingen en normkleuren.
import { elementById, kinderen, activiteiten, MAX_NIVEAU_ELEMENT } from './model.js';

export function selectieStand(p, stand, elementId) {
  return stand.elementen[elementId] || stand.activiteiten[elementId] || null;
}

function activiteitenOnder(p, elementId) {
  const el = elementById(p, elementId);
  if (!el) return [];
  if (el.niveau === MAX_NIVEAU_ELEMENT) return [el];
  const ids = new Set([elementId]);
  for (const e of p.elementen) if (ids.has(e.ouderId)) ids.add(e.id);
  return activiteiten(p).filter((a) => ids.has(a.id));
}

/** Activiteiten onder het element met een overschrijding (delta einde werk < 0), grootste eerst. */
export function topOverschrijdingen(p, stand, elementId, n = 5) {
  return activiteitenOnder(p, elementId)
    .map((a) => ({ activiteitId: a.id, code: a.code, naam: a.naam, deltaEinde: stand.activiteiten[a.id]?.deltaEinde ?? 0 }))
    .filter((x) => x.deltaEinde < -0.005)
    .sort((a, b) => a.deltaEinde - b.deltaEinde)
    .slice(0, n);
}

/** Bij het project: alle werkpakketten; anders de directe kinderen (werkpakketten of activiteiten). */
export function onderdelen(p, stand, elementId) {
  const el = elementById(p, elementId);
  if (!el) return [];
  const lijst = el.niveau === 1 ? p.elementen.filter((e) => e.niveau === 3) : kinderen(p, elementId);
  // Elementen die in een bevroren stand nog niet bestonden, worden overgeslagen.
  return lijst.map((e) => ({ id: e.id, code: e.code, naam: e.naam, g: selectieStand(p, stand, e.id) })).filter((x) => x.g);
}

/** Normkleur: CPI/SPI rood < 0,90, oranje 0,90–0,95, groen ≥ 0,95; TCPI > 1,10 niet haalbaar (rood). */
export function normKleur(waarde, soort) {
  if (waarde == null || Number.isNaN(waarde)) return null;
  if (soort === 'tcpi') return waarde > 1.1 ? 'rood' : 'groen';
  return waarde < 0.9 ? 'rood' : waarde < 0.95 ? 'oranje' : 'groen';
}
