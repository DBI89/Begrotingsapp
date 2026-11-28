// Bestede uren en kosten naast het ontwerpbudget: regulier in uren en euro's, issues en wijzigingen als aandeel (%).
import { activiteiten, elementById } from './model.js';
import { gekoppeldeUren } from './uren.js';
import { ontwerpbudget, regelBudget } from './begroting.js';
import { SOORTEN_MET_ONBEKEND } from './lijsten.js';

const leeg = () => Object.fromEntries(SOORTEN_MET_ONBEKEND.map((s) => [s, 0]));

/** Per activiteit de meetellende uren en kosten per soort uren t/m periode nr. */
export function besteedPerActiviteit(p, nr) {
  const uit = Object.fromEntries(activiteiten(p).map((a) => [a.id, { uren: leeg(), kosten: leeg() }]));
  for (const r of gekoppeldeUren(p)) {
    if (!r.teltMee || !r.activiteitId || r.periode === null || r.periode > nr || !uit[r.activiteitId]) continue;
    uit[r.activiteitId].uren[r.soort] += r.uren;
    uit[r.activiteitId].kosten[r.soort] += r.verkoopBV;
  }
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

function optel(doel, bron, factor = 1) {
  for (const k of ['uren', 'kosten']) for (const s of SOORTEN_MET_ONBEKEND) doel[k][s] += bron[k][s] * factor;
}

/**
 * Ontwerpbudget met besteding. Fase en werkdomein volgen de activiteit. Vakgebied en specialisme staan op de begrotingsregels:
 * de besteding van een activiteit wordt daarover verdeeld naar het budgetaandeel van haar regels.
 */
export function ontwerpbudgetBesteed(p, nr) {
  const ob = ontwerpbudget(p);
  const per = besteedPerActiviteit(p, nr);
  const acts = activiteiten(p);
  const leegB = () => ({ uren: leeg(), kosten: leeg() });

  const perFase = new Map(ob.fase.map((r) => [r.code, leegB()]));
  for (const a of acts) if (perFase.has(a.fase)) optel(perFase.get(a.fase), per[a.id]);

  const perWd = new Map(ob.werkdomein.map((r) => [r.code, leegB()]));
  for (const a of acts) {
    let e = a;
    while (e && e.niveau > 2) e = elementById(p, e.ouderId);
    if (e && perWd.has(e.code)) optel(perWd.get(e.code), per[a.id]);
  }

  const verdeel = (veld, lijst) => {
    const m = new Map(lijst.map((r) => [r.naam, leegB()]));
    for (const a of acts) {
      const regels = p.begrotingsregels.filter((r) => r.activiteitId === a.id);
      const totaal = regels.reduce((s, r) => s + regelBudget(p, r), 0);
      if (!totaal) continue;
      for (const r of regels) if (m.has(r[veld])) optel(m.get(r[veld]), per[a.id], regelBudget(p, r) / totaal);
    }
    return m;
  };
  const perVak = verdeel('vakgebied', ob.vakgebied);
  const perSpec = verdeel('specialisme', ob.specialisme);

  return {
    fase: ob.fase.map((r) => rij(r, perFase.get(r.code))),
    werkdomein: ob.werkdomein.map((r) => rij(r, perWd.get(r.code))),
    vakgebied: ob.vakgebied.map((r) => rij(r, perVak.get(r.naam))),
    specialisme: ob.specialisme.map((r) => rij(r, perSpec.get(r.naam))),
  };
}
