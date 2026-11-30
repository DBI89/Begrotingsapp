// Begrotingsversies (niveau 2): de activiteitbegroting vastzetten en versies vergelijken met de actuele begroting.
// De oorspronkelijke begroting (versie 1) blijft bewaard; wijzigingen worden niet in de begroting opgeteld.
import { activiteiten, elementById } from './model.js';
import { begrotingPerElement } from './begroting.js';

export class VersieError extends Error {}

export function legVersieVast(p, { datum, door, omschrijving }) {
  if (!String(omschrijving ?? '').trim()) throw new VersieError('Geef een omschrijving op voor de versie (bijv. "Na herziening DO").');
  const per = begrotingPerElement(p);
  const acts = {};
  for (const a of activiteiten(p)) acts[a.id] = { code: a.code, naam: a.naam, budget: per.get(a.id).budget };
  const v = {
    nr: Math.max(0, ...(p.begrotingsversies || []).map((x) => x.nr)) + 1, datum, door, omschrijving: omschrijving.trim(),
    activiteiten: acts, totaal: per.get(p.elementen[0].id).budget,
  };
  p.begrotingsversies = [...(p.begrotingsversies || []), v];
  return v;
}

/** Per activiteit de bedragen per versie, de actuele begroting, het verschil met versie 1 en de wijzigingen. */
export function vergelijkVersies(p) {
  const versies = [...(p.begrotingsversies || [])].sort((a, b) => a.nr - b.nr);
  const per = begrotingPerElement(p);
  const eerste = versies[0];
  const wijz = (code, status) => p.wijzigingen.filter((w) => w.activiteitCode === code && w.status === status).reduce((s, w) => s + (Number(w.bedrag) || 0), 0);
  const rij = (id, code, naam, actueel) => {
    const inV1 = eerste?.activiteiten[id];
    const opm = [];
    if (eerste && !inV1 && actueel != null) opm.push('nieuw sinds versie 1');
    if (actueel == null) opm.push('niet meer in de begroting');
    else if (inV1 && inV1.naam !== naam) opm.push(`naam gewijzigd (was "${inV1.naam}")`);
    return {
      id, code, naam, naamBijVersie1: inV1?.naam ?? null, versies: versies.map((v) => v.activiteiten[id]?.budget ?? null), actueel,
      verschilV1: actueel != null && inV1 ? actueel - inV1.budget : null,
      goedgekeurd: wijz(code, 'Goedgekeurd'), pijplijn: wijz(code, 'Pijplijn'), opmerking: opm.join('; '),
    };
  };
  const rijen = activiteiten(p).map((a) => rij(a.id, a.code, a.naam, per.get(a.id).budget));
  const bekend = new Set(rijen.map((r) => r.id));
  const weg = new Map();
  for (const v of versies) for (const [id, a] of Object.entries(v.activiteiten)) if (!bekend.has(id) && !elementById(p, id) && !weg.has(id)) weg.set(id, a);
  for (const [id, a] of [...weg].sort((x, y) => (x[1].code < y[1].code ? -1 : 1))) rijen.push(rij(id, a.code, a.naam, null));
  return {
    versies, rijen,
    totaal: { versies: versies.map((v) => v.totaal), actueel: per.get(p.elementen[0].id).budget },
  };
}
