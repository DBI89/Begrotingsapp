// Budgetbesteding: naast het ontwerpbudget de bestede uren en kosten regulier, en het aandeel issues en wijzigingen (%).
// Fase, werkpakket en activiteit volgen de activiteit van de urenregel; vakgebied en specialisme volgen de medewerker
// in de staflijst (zoals werkboek Voortgang - Registratie kolom V/W). Onbekende medewerkers: "Overig (niet in staflijst)".
import { activiteiten, elementById, korteCode } from './model.js';
import { gekoppeldeUren } from './uren.js';
import { ontwerpbudget, begrotingPerElement } from './begroting.js';
import { stafVoorNaam } from './staf.js';
import { SOORTEN_MET_ONBEKEND } from './lijsten.js';

export const OVERIG = 'Overig (niet in staflijst)';
const leeg = () => Object.fromEntries(SOORTEN_MET_ONBEKEND.map((s) => [s, 0]));
const leegB = () => ({ uren: leeg(), kosten: leeg() });

function meetellend(p, nr) {
  return gekoppeldeUren(p).filter((r) => r.teltMee && r.activiteitId && r.periode !== null && r.periode <= nr);
}

function tel(b, r) {
  b.uren[r.soort] += r.uren;
  b.kosten[r.soort] += r.verkoopBV;
}

/** Per activiteit de meetellende uren en kosten per soort uren t/m periode nr. */
export function besteedPerActiviteit(p, nr) {
  const uit = Object.fromEntries(activiteiten(p).map((a) => [a.id, leegB()]));
  for (const r of meetellend(p, nr)) if (uit[r.activiteitId]) tel(uit[r.activiteitId], r);
  return uit;
}

function rij(basis, b) {
  const totaal = SOORTEN_MET_ONBEKEND.reduce((s, x) => s + b.kosten[x], 0);
  const wijz = b.kosten['Wijziging intern'] + b.kosten['Wijziging extern'];
  return {
    ...basis, urenRegulier: b.uren.Regulier, kostenRegulier: b.kosten.Regulier, kostenIssue: b.kosten.Issue, kostenWijziging: wijz,
    kostenTotaal: totaal, pctIssue: totaal ? b.kosten.Issue / totaal : null, pctWijziging: totaal ? wijz / totaal : null,
  };
}

function optel(doel, bron) {
  for (const k of ['uren', 'kosten']) for (const s of SOORTEN_MET_ONBEKEND) doel[k][s] += bron[k][s];
}

export function ontwerpbudgetBesteed(p, nr) {
  const ob = ontwerpbudget(p);
  const perEl = begrotingPerElement(p);
  const per = besteedPerActiviteit(p, nr);
  const acts = activiteiten(p);

  const perFase = new Map(ob.fase.map((r) => [r.code, leegB()]));
  for (const a of acts) if (perFase.has(a.fase)) optel(perFase.get(a.fase), per[a.id]);

  const wps = p.elementen.filter((e) => e.niveau === 3);
  const perWp = new Map(wps.map((e) => [e.id, leegB()]));
  for (const a of acts) { const wp = elementById(p, a.ouderId); if (wp && perWp.has(wp.id)) optel(perWp.get(wp.id), per[a.id]); }
  const elRij = (e) => ({ code: e.code, kort: korteCode(p, e.code), naam: e.naam, budget: perEl.get(e.id).budget, nettoUren: perEl.get(e.id).nettoUren, aandeel: null });

  // Vakgebied en specialisme via de medewerker.
  const viaStaf = (veld, lijst) => {
    const m = new Map(lijst.map((r) => [r.naam, leegB()]));
    const overig = leegB();
    let heeftOverig = false;
    for (const r of meetellend(p, nr)) {
      const lid = stafVoorNaam(p, r.naam);
      const doel = lid && m.get(lid[veld]);
      if (doel) tel(doel, r); else { tel(overig, r); heeftOverig = true; }
    }
    const rijen = lijst.map((x) => rij(x, m.get(x.naam)));
    if (heeftOverig) rijen.push(rij({ code: '', naam: OVERIG, budget: 0, nettoUren: 0, aandeel: null }, overig));
    return rijen;
  };

  return {
    fase: ob.fase.map((r) => rij(r, perFase.get(r.code))),
    werkpakket: wps.map((e) => rij(elRij(e), perWp.get(e.id))),
    vakgebied: viaStaf('vakgebied', ob.vakgebied),
    specialisme: viaStaf('specialisme', ob.specialisme),
    activiteit: acts.map((a) => rij(elRij(a), per[a.id])),
  };
}
