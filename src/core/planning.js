// Planningsbestand van de Planningsapp alleen lezen: start en eind gepland per activiteit uit de laatste baseline (ontwerp §7.4).
import { activiteiten } from './model.js';

export class PlanningError extends Error {}

export function leesPlanning(p, planning, { bestandsnaam, datum }) {
  if (!planning || !Array.isArray(planning.activities) || !Array.isArray(planning.baselines)) {
    throw new PlanningError('Dit is geen planningsbestand van de Planningsapp.');
  }
  const baseline = planning.baselines[planning.baselines.length - 1];
  if (!baseline) throw new PlanningError('Het planningsbestand heeft nog geen baseline.');
  const perCode = new Map(activiteiten(p).map((a) => [a.code, a]));
  const datums = {};
  const nietGevonden = [];
  let gekoppeld = 0;
  for (const pa of planning.activities) {
    if (pa.level !== 4 || !pa.wbsCode) continue;
    const e = baseline.entries?.[pa.id];
    const a = perCode.get(pa.wbsCode);
    if (!a) { nietGevonden.push(pa.wbsCode); continue; }
    if (!e) continue;
    datums[a.code] = { start: e.start, eind: e.end };
    p.voortgang[a.id] = { procent: {}, ...p.voortgang[a.id], startGepland: e.start, eindGepland: e.end };
    gekoppeld++;
  }
  p.planningBron = { bestandsnaam, baselineNr: baseline.nr ?? planning.baselines.length, gelezenOp: datum, datums };
  return { gekoppeld, nietGevonden };
}

export function ontkoppelPlanning(p) {
  p.planningBron = null;
}

/** Datums uit de gekoppelde planning voor deze activiteit, of null. */
export function planningDatum(p, activiteit) {
  return p.planningBron?.datums?.[activiteit.code] || null;
}
