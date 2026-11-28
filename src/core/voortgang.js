// Voortgang per activiteit (niveau 4) en gewogen subtotalen per werkpakket, werkdomein en project (ontwerp §7.3).
// Elke periode n kan berekend worden: peildatum = einde van periode n, met de gegevens zoals ze nu zijn.
import { activiteiten, peildatum, periodeVan, elementById, MAX_NIVEAU_ELEMENT } from './model.js';
import { begrotingPerElement } from './begroting.js';
import { gekoppeldeUren } from './uren.js';
import { toMs } from './dates.js';
import { SOORTEN_MET_ONBEKEND } from './lijsten.js';

const DAG = 86400000;
const deel = (a, b) => (b ? a / b : null);
const leegSoort = () => Object.fromEntries(SOORTEN_MET_ONBEKEND.map((s) => [s, 0]));

/** Laatst ingevulde % gereed t/m periode nr (doorvullen); null als er nog nooit iets is ingevuld. */
export function procentTot(p, activiteitId, nr) {
  const pct = p.voortgang[activiteitId]?.procent || {};
  let laatste = null;
  for (let n = 1; n <= nr; n++) if (typeof pct[n] === 'number') laatste = pct[n];
  return laatste;
}

/** Geplande waarde: BAC × verstreken deel van de geplande looptijd in kalenderdagen; 0 zonder geldige planning. */
function geplandeWaarde(bac, start, eind, d) {
  if (!start || !eind || eind < start) return 0;
  const tot = (toMs(eind) - toMs(start)) / DAG + 1;
  const tm = (Math.min(toMs(eind), toMs(d)) - toMs(start)) / DAG + 1;
  return bac * Math.max(0, Math.min(1, tm / tot));
}

/** KPI's en afgeleide bedragen uit de (opgetelde) basisgrootheden. */
function kpis(g) {
  g.etc = g.bac - g.ev;
  g.eac2 = g.ac + g.etc;
  g.pew = g.eac2 + g.correctie;
  g.deltaEinde = g.bac - g.pew;
  // Gecorrigeerd budget = oorspronkelijk budget + alle wijzigingen behalve afgewezen (goedgekeurd zit al in BAC).
  g.gecorrigeerd = g.bacOorspronkelijk + g.wijzigingen;
  g.deltaGecorrigeerd = g.gecorrigeerd - g.pew;
  g.deltaFacturatie = g.gefactureerd - g.ac;
  g.acDeze = g.ac - g.acVorige;
  g.cpi = deel(g.ev, g.ac);
  g.spi = deel(g.ev, g.pv);
  g.tcpi = g.bac - g.ac > 0 ? (g.bac - g.ev) / (g.bac - g.ac) : null;
  g.eac1 = g.cpi ? g.bac / g.cpi : null;
  g.eac3 = g.cpi && g.spi ? g.ac + (g.bac - g.ev) / (g.cpi * g.spi) : null;
  g.procentGepland = deel(g.pv, g.bac);
  return g;
}

const OPTELBAAR = ['bac', 'bacOorspronkelijk', 'wijzigingenGoedgekeurd', 'ac', 'acVorige', 'pv', 'ev', 'correctie', 'wijzigingen', 'gefactureerd'];

/** Gewogen optelling van grootheden: bedragen optellen, KPI's en percentages daarna uit de totalen. */
export function optellen(lijst) {
  const g = Object.fromEntries(OPTELBAAR.map((k) => [k, 0]));
  g.soort = leegSoort();
  let vorigeGewogen = 0;
  for (const x of lijst) {
    for (const k of OPTELBAAR) g[k] += x[k];
    for (const s of SOORTEN_MET_ONBEKEND) g.soort[s] += x.soort[s];
    vorigeGewogen += x.bac * (x.procentVorige || 0);
  }
  kpis(g);
  g.procent = deel(g.ev, g.bac);
  g.procentVorige = deel(vorigeGewogen, g.bac);
  return g;
}

export function berekenStand(p, nr = p.meta.peilperiode) {
  const d = peildatum(p, nr);
  const budget = begrotingPerElement(p);
  const uren = gekoppeldeUren(p).filter((r) => r.teltMee && r.activiteitId && r.periode !== null && r.periode <= nr);
  const urenPer = new Map();
  for (const r of uren) {
    if (!urenPer.has(r.activiteitId)) urenPer.set(r.activiteitId, []);
    urenPer.get(r.activiteitId).push(r);
  }
  const acts = activiteiten(p);
  const result = { nr, peildatum: d, activiteiten: {}, elementen: {} };

  for (const a of acts) {
    const v = p.voortgang[a.id] || {};
    // Werkbudget (BAC) = begroting + goedgekeurde wijzigingen; pijplijn telt alleen in het gecorrigeerde budget.
    const bacOorspronkelijk = budget.get(a.id).budget;
    const eigenWijz = p.wijzigingen.filter((w) => w.activiteitCode === a.code && w.status !== 'Afgewezen');
    const wijzigingenGoedgekeurd = eigenWijz.filter((w) => w.status === 'Goedgekeurd').reduce((s, w) => s + (Number(w.bedrag) || 0), 0);
    const bac = bacOorspronkelijk + wijzigingenGoedgekeurd;
    const procent = procentTot(p, a.id, nr);
    const procentVorige = nr > 1 ? procentTot(p, a.id, nr - 1) : null;
    const eigenUren = urenPer.get(a.id) || [];
    const soort = leegSoort();
    let ac = 0, acVorige = 0;
    for (const r of eigenUren) {
      ac += r.verkoopBV;
      if (r.periode <= nr - 1) acVorige += r.verkoopBV;
      soort[r.soort] += r.verkoopBV;
    }
    const facturen = p.facturen.filter((f) => f.activiteitCode === a.code);
    const g = {
      bac, bacOorspronkelijk, wijzigingenGoedgekeurd, procent, procentVorige, ac, acVorige, soort,
      pv: geplandeWaarde(bac, v.startGepland, v.eindGepland, d),
      ev: bac * (procent || 0),
      correctie: facturen.filter((f) => f.afboekingAlsCorrectie).reduce((s, f) => s + f.gefactureerd - f.afasBedrag, 0),
      wijzigingen: eigenWijz.reduce((s, w) => s + (Number(w.bedrag) || 0), 0),
      gefactureerd: facturen.filter((f) => { const n = periodeVan(p, f.factuurdatum); return n !== null && n <= nr; })
        .reduce((s, f) => s + f.gefactureerd, 0),
    };
    kpis(g);
    g.status = (procent || 0) >= 1 ? 'Afgerond' : (procent || 0) > 0 || ac > 0 ? 'In productie' : 'Niet gestart';
    result.activiteiten[a.id] = g;
  }

  // Subtotalen per element op niveau 1–3: optellen over de activiteiten eronder.
  const onder = new Map(p.elementen.filter((e) => e.niveau < MAX_NIVEAU_ELEMENT).map((e) => [e.id, []]));
  for (const a of acts) {
    for (let e = elementById(p, a.ouderId); e; e = elementById(p, e.ouderId)) onder.get(e.id).push(result.activiteiten[a.id]);
  }
  for (const [id, lijst] of onder) result.elementen[id] = optellen(lijst);
  return result;
}
