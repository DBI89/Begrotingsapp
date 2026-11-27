// Bonverzoek per periode: uren en kosten per activiteit en soort uren, met specificatie (ontwerp §7.6).
import { activiteiten, periodes } from './model.js';
import { gekoppeldeUren } from './uren.js';
import { SOORTEN_MET_ONBEKEND } from './lijsten.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

export function bonverzoek(p, nr, afasActiviteit = null) {
  const per = periodes(p)[nr - 1];
  const acts = activiteiten(p).filter((a) => !afasActiviteit || norm(a.afasActiviteit) === norm(afasActiviteit));
  const actById = new Map(acts.map((a) => [a.id, a]));
  const specificatie = gekoppeldeUren(p)
    .filter((r) => r.teltMee && r.periode === nr && actById.has(r.activiteitId))
    .map((r) => ({ ...r, activiteitCode: actById.get(r.activiteitId).code }))
    .sort((a, b) => (a.activiteitCode < b.activiteitCode ? -1 : a.activiteitCode > b.activiteitCode ? 1 : 0)
      || SOORTEN_MET_ONBEKEND.indexOf(a.soort) - SOORTEN_MET_ONBEKEND.indexOf(b.soort)
      || (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
  const leeg = () => Object.fromEntries(SOORTEN_MET_ONBEKEND.map((s) => [s, 0]));
  const rijen = acts.map((a) => ({ activiteitId: a.id, code: a.code, naam: a.naam, afasActiviteit: a.afasActiviteit, uren: leeg(), kosten: leeg(), totaalUren: 0, totaalKosten: 0 }));
  const rijVan = new Map(rijen.map((r) => [r.activiteitId, r]));
  for (const r of specificatie) {
    const x = rijVan.get(r.activiteitId);
    x.uren[r.soort] += r.uren;
    x.kosten[r.soort] += r.verkoopBV;
    x.totaalUren += r.uren;
    x.totaalKosten += r.verkoopBV;
  }
  return {
    kop: { project: p.meta.naam, projectnummer: p.meta.projectnummer, opdrachtgever: p.meta.opdrachtgever, periode: nr, start: per.start, einde: per.einde, afasActiviteit },
    activiteiten: rijen, specificatie,
  };
}
