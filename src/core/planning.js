// Planningsbestand van de Planningsapp alleen lezen: start en eind gepland per activiteit uit de laatste baseline (ontwerp §7.4).
import { activiteiten, peildatum } from './model.js';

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
  p.planningBron = { bestandsnaam, baselineNr: baseline.nr ?? planning.baselines.length, gelezenOp: datum, datums, rondes: rondesPerCode(planning, baseline) };
  return { gekoppeld, nietGevonden };
}

/**
 * Per voortgangsronde per hoofdactiviteit (code) het gewogen gemiddelde % gereed (0–1) van de onderste taken eronder.
 * Gewicht = duur in de laatste baseline (anders de duur van de taak); mijlpalen tellen niet mee (ontwerp §7.4a).
 */
function rondesPerCode(planning, baseline) {
  const acts = planning.activities;
  const taken = new Map(); // code → [{id, gewicht}]
  acts.forEach((a, i) => {
    if (a.level !== 4 || !a.wbsCode) return;
    const lijst = [];
    for (let j = i + 1; j < acts.length && acts[j].level > 4; j++) {
      const t = acts[j];
      const heeftKind = j + 1 < acts.length && acts[j + 1].level > t.level;
      if (heeftKind || t.kind === 'milestone') continue;
      lijst.push({ id: t.id, gewicht: Number(baseline.entries?.[t.id]?.duration ?? t.duration) || 0 });
    }
    if (lijst.length) taken.set(a.wbsCode, lijst);
  });
  return (planning.rounds || []).filter((r) => r && r.date).map((r) => {
    const perCode = {};
    for (const [code, lijst] of taken) {
      const totaal = lijst.reduce((s, t) => s + t.gewicht, 0);
      if (!totaal) continue;
      const som = lijst.reduce((s, t) => s + t.gewicht * (Number(r.entries?.[t.id]?.pct) || 0), 0);
      perCode[code] = som / totaal / 100;
    }
    return { datum: r.date, perCode };
  }).sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
}

/** Voorspelde voortgang uit de planning op de peildatum van periode nr, of null. */
export function voorspeldeVoortgang(p, activiteit, nr) {
  const rondes = p.planningBron?.rondes;
  if (!rondes?.length) return null;
  const d = peildatum(p, nr);
  const ronde = [...rondes].reverse().find((r) => r.datum <= d);
  const w = ronde?.perCode[activiteit.code];
  return w == null ? null : w;
}

export function ontkoppelPlanning(p) {
  p.planningBron = null;
}

/** Datums uit de gekoppelde planning voor deze activiteit, of null. */
export function planningDatum(p, activiteit) {
  return p.planningBron?.datums?.[activiteit.code] || null;
}
