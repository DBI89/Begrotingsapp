// Tabblad Dashboard: kerncijfers, S-curve, CPI/SPI-verloop, meters, top 5, soort uren en onderdelen naast elkaar,
// voor het project, een werkdomein of een werkpakket (ontwerp §8.7). Ook gebruikt door de PDF-rapportage.
import { h, whenVisible } from '../ui.js';
import { korteCode, elementById, periodes, periodeVan } from '../../core/model.js';
import { standVoor, historie } from '../../core/periodes.js';
import { selectieStand, topOverschrijdingen, onderdelen, normKleur } from '../../core/dashboard.js';
import { SOORTEN_MET_ONBEKEND } from '../../core/lijsten.js';
import { fmtEuro, fmtProcent, fmtKpi, fmtGetal } from '../invoer.js';
import { lijnGrafiek, legenda, meter, balken } from '../grafiek.js';

const KLEUR = { pv: 'var(--r-pv)', ev: 'var(--r-ev)', ac: 'var(--r-ac)', fac: 'var(--r-fac)', cpi: 'var(--r-ev)', spi: 'var(--r-fac)' };
const kEuro = (n) => (Math.abs(n) >= 1000 ? `${fmtGetal(n / 1000, 0)}k` : fmtGetal(n, 0));

/** Toelichting onder het budget: begroot + goedgekeurde wijzigingen, en wat nog in de pijplijn zit. */
function budgetSub(g) {
  const goed = g.wijzigingenGoedgekeurd ?? 0;
  const pijp = g.wijzigingen - goed;
  const delen = [goed ? `${fmtEuro(g.bacOorspronkelijk ?? g.bac)} begroot + ${fmtEuro(goed)} goedgekeurd` : 'begroot, geen goedgekeurde wijzigingen'];
  if (pijp > 0.5) delen.push(`${fmtEuro(pijp)} in pijplijn`);
  return delen.join(' · ');
}

function tegel(k, label, waarde, sub, subKlasse = '') {
  return h('div', { class: 'tegel', 'data-kpi': k }, h('span', { class: 'l' }, label), h('span', { class: 'v' }, waarde), h('span', { class: `s ${subKlasse}` }, sub));
}

/** Dashboard-inhoud voor één element. */
export function renderDashboard(p, elementId, { interactief = true, onKies, metOnderdelen = true } = {}) {
  const nr = p.meta.peilperiode;
  const { stand, bevroren } = standVoor(p, nr);
  const el = elementById(p, elementId) || p.elementen[0];
  const g = selectieStand(p, stand, el.id);
  if (!g) {
    return h('div', { class: 'dash' }, h('h2', { id: 'dash-titel' }, `${korteCode(p, el.code)} ${el.naam}`),
      h('p', { class: 'muted' }, `Dit onderdeel bestond nog niet in de afgesloten periode ${nr}. Kies een latere peilperiode om het te bekijken.`));
  }
  const tabel = periodes(p);
  // Grafiek tot en met de periode van de einddatum van het project (of de peilperiode als die later valt).
  const eindNr = Math.max(nr, (p.meta.einddatum && periodeVan(p, p.meta.einddatum)) || tabel.length);
  const hist = historie(p, el.id).filter((r) => r.nr <= eindNr);
  const perioden = tabel.filter((t) => t.nr <= eindNr).map((t) => t.nr);
  const laatsteBevroren = Math.max(0, ...p.periodestanden.map((x) => x.nr).filter((x) => x <= nr));
  const stippel = bevroren ? null : Math.max(0, laatsteBevroren - 1);
  const tot = (k) => hist.map((r) => (r.nr <= nr ? r[k] : null));

  const tegels = h('div', { class: 'tegels' },
    tegel('bac', 'Werkbudget (BAC)', fmtEuro(g.bac), budgetSub(g)),
    tegel('ac', 'Actuele kosten (AC)', fmtEuro(g.ac), g.bac ? `${fmtProcent(g.ac / g.bac)} van budget` : ''),
    tegel('ev', 'Verdiende waarde (EV)', fmtEuro(g.ev), g.procent == null ? '' : `${fmtProcent(g.procent)} gereed`),
    tegel('pew', 'Prognose einde werk', fmtEuro(g.pew), h('span', {},
      h('span', { class: g.deltaEinde < -0.5 ? 'neg' : '', 'data-k': 'resultaat' }, `${fmtEuro(g.deltaEinde)} t.o.v. budget`), h('br'),
      h('span', { class: g.deltaGecorrigeerd < -0.5 ? 'neg' : '', 'data-k': 'resultaat-pijplijn', title: 'Budget inclusief alle niet-afgewezen wijzigingen (ook de pijplijn) min de prognose einde werk' },
        `${fmtEuro(g.deltaGecorrigeerd)} incl. pijplijn`))),
    tegel('fac', 'Gefactureerd', fmtEuro(g.gefactureerd), `${fmtEuro(g.deltaFacturatie)} t.o.v. kosten`, g.deltaFacturatie < -0.5 ? 'neg' : ''));

  const sReeksen = [
    { key: 'pv', label: 'Gepland (PV)', kort: 'PV', kleur: KLEUR.pv, waarden: hist.map((r) => r.pv) },
    { key: 'ev', label: 'Verdiend (EV)', kort: 'EV', kleur: KLEUR.ev, waarden: tot('ev'), stippelVanaf: stippel },
    { key: 'ac', label: 'Kosten (AC)', kort: 'AC', kleur: KLEUR.ac, waarden: tot('ac'), stippelVanaf: stippel },
    { key: 'fac', label: 'Gefactureerd', kort: 'Fact.', kleur: KLEUR.fac, waarden: tot('gefactureerd'), stippelVanaf: stippel },
  ];
  const sCurve = lijnGrafiek({ id: 'scurve', perioden, reeksen: sReeksen, fmtY: fmtEuro, fmtAs: kEuro, referenties: [{ y: g.bac, label: 'Budget', rechts: true }], hover: interactief });
  const kpiPer = perioden.filter((x) => x <= nr);
  const kReeksen = [
    { key: 'cpi', label: 'CPI', kleur: KLEUR.cpi, waarden: hist.filter((r) => r.nr <= nr).map((r) => r.cpi), stippelVanaf: stippel },
    { key: 'spi', label: 'SPI', kleur: KLEUR.spi, waarden: hist.filter((r) => r.nr <= nr).map((r) => r.spi), stippelVanaf: stippel },
  ];
  const kpiMax = Math.min(1.6, Math.max(1.2, 1.2, ...kReeksen.flatMap((r) => r.waarden).filter((v) => v != null)));
  const cpiSpi = lijnGrafiek({ id: 'cpispi', perioden: kpiPer, reeksen: kReeksen.map((r) => ({ ...r, echt: r.waarden, waarden: r.waarden.map((v) => (v == null ? null : Math.min(v, kpiMax))) })),
    fmtY: fmtKpi, fmtAs: (v) => fmtKpi(v), referenties: [{ y: 0.95, label: 'norm 0,90–0,95' }, { y: 0.9, label: '' }], yMax: kpiMax, yVast: true, stap: 0.4, hoogte: 180, hover: interactief });

  const tcpiNiet = g.tcpi != null && g.tcpi > 1.1;
  const meters = h('div', { class: 'meters' },
    meter('cpi', 'CPI', g.cpi, fmtKpi(g.cpi), normKleur(g.cpi, 'cpi')),
    meter('spi', 'SPI', g.spi, fmtKpi(g.spi), normKleur(g.spi, 'spi')),
    meter('tcpi', 'TCPI', g.tcpi, fmtKpi(g.tcpi), normKleur(g.tcpi, 'tcpi')));
  const tcpiUitleg = g.tcpi == null
    ? h('p', { class: 'muted klein' }, 'TCPI is leeg: de kosten zijn al hoger dan het budget, of er is geen budget.')
    : h('p', { class: `klein ${tcpiNiet ? 'callout' : 'muted'}` }, `TCPI ${fmtKpi(g.tcpi)}: om binnen budget te eindigen moet elke resterende euro ${fmtKpi(g.tcpi)} keer zoveel opleveren. ${tcpiNiet ? 'Dat is niet haalbaar (norm > 1,10).' : 'Dat is haalbaar.'}`);

  const top = topOverschrijdingen(p, stand, el.id);
  const topEl = h('div', { id: 'dash-top', class: 'bars' }, top.length
    ? balken(top.map((t) => ({ label: `${korteCode(p, t.code)} ${t.naam}`, waarde: t.deltaEinde })), { fmt: fmtEuro, kleur: 'var(--r-ac)' })
    : h('p', { class: 'muted klein' }, 'Geen overschrijdingen.'));
  const soorten = SOORTEN_MET_ONBEKEND.filter((x) => x !== 'Onbekend' || g.soort[x]);
  const soortEl = h('div', { id: 'dash-soort', class: 'bars' }, balken(soorten.map((x) => ({
    label: `${x}${g.ac ? ` · ${fmtProcent(g.soort[x] / g.ac)}` : ''}`, waarde: g.soort[x] })), { fmt: fmtEuro, kleur: 'var(--r-pv)' }));

  const onderdeelEl = metOnderdelen ? renderOnderdelen(p, el.id, { interactief, onKies }) : null;

  return h('div', { class: 'dash' },
    h('h2', { id: 'dash-titel' }, `${korteCode(p, el.code) ? `${korteCode(p, el.code)} ` : ''}${el.naam}`,
      h('span', { class: 'muted klein' }, ` · peilperiode ${nr} (t/m ${tabel[nr - 1].einde.split('-').reverse().join('-')}) · ${bevroren ? 'afgesloten' : 'herberekend'}`)),
    tegels,
    h('div', { class: 'dash-grid' },
      h('div', { class: 'kaart breed k-s' }, h('h3', {}, 'Verloop per periode'), legenda(sReeksen), sCurve,
        h('p', { class: 'muted klein' }, 'Afgesloten periodes: bevroren stand. Gestippeld: herberekend. Na de peilperiode alleen de geplande waarde.')),
      h('div', { class: 'kaart k-p' }, h('h3', {}, 'Prestatie (gewogen)'), meters,
        h('p', { class: 'muted klein meter-uitleg' }, 'Band om de meter: de norm (CPI/SPI rood < 0,90, oranje tot 0,95, groen daarboven; TCPI groen tot 1,10). Streep = 1,0.'), tcpiUitleg),
      h('div', { class: 'kaart breed k-k' }, h('h3', {}, 'CPI en SPI per periode'), legenda(kReeksen), cpiSpi,
        h('p', { class: 'muted klein' }, 'Norm: onder 0,90 rood, 0,90–0,95 oranje, vanaf 0,95 groen.')),
      h('div', { class: 'kaart k-t' }, h('h3', {}, 'Top 5 overschrijdingen'), topEl, h('h3', {}, 'Kosten naar soort uren'), soortEl)),
    onderdeelEl);
}

/** Tabel "werkpakketten naast elkaar" (bij project en werkdomein); los te gebruiken in de PDF. */
export function renderOnderdelen(p, elementId, { interactief = true, onKies, kopRij = null } = {}) {
  const el = elementById(p, elementId) || p.elementen[0];
  if (el.niveau > 2) return null;
  const { stand } = standVoor(p, p.meta.peilperiode);
  const rijen = onderdelen(p, stand, el.id);
  return h('div', {}, kopRij ? null : h('h3', {}, el.niveau === 1 ? 'Werkpakketten naast elkaar' : 'Werkpakketten in dit werkdomein'),
      h('div', { class: 'tabel-wrap', style: { maxHeight: 'none' } }, h('table', { class: 'tb geen-sticky', id: 'dash-onderdelen' },
        h('thead', {}, kopRij ? kopRij(11) : null, h('tr', {}, ['Code', 'Werkpakket', 'Budget', 'Prognose einde', 'Delta', 'CPI', 'SPI', 'Regulier', 'Issue', 'Wijz. intern', 'Wijz. extern']
          .map((t, i) => h('th', { class: `${i >= 2 ? 'num' : ''}${i === 7 ? ' scheid' : ''}`, title: i >= 7 ? 'Bestede kosten naar soort uren' : null }, t)))),
        h('tbody', {}, rijen.map((r) => h('tr', { class: interactief ? 'klik' : '', 'data-id': r.id, onclick: interactief && onKies ? () => onKies(r.id) : null },
          h('td', { class: 'code' }, korteCode(p, r.code)), h('td', {}, r.naam),
          h('td', { class: 'num' }, fmtEuro(r.g.bac)), h('td', { class: 'num' }, fmtEuro(r.g.pew)),
          h('td', { class: `num${r.g.deltaEinde < -0.5 ? ' neg' : ''}` }, fmtEuro(r.g.deltaEinde)),
          h('td', { class: `num k-${normKleur(r.g.cpi, 'cpi') || 'leeg'}` }, fmtKpi(r.g.cpi)),
          h('td', { class: `num k-${normKleur(r.g.spi, 'spi') || 'leeg'}` }, fmtKpi(r.g.spi)),
          ['Regulier', 'Issue', 'Wijziging intern', 'Wijziging extern'].map((x, i) => h('td', { class: `num${i === 0 ? ' scheid' : ''}` }, fmtEuro(r.g.soort[x])))))))));

}

export function mountDashboard(view, store) {
  let keuze = null;
  const sel = h('select', { id: 'dash-keuze', onchange: (e) => { keuze = e.target.value; render(); } });
  const inhoud = h('div', { class: 'pad', style: { maxWidth: '1280px' } });
  view.append(h('div', { class: 'toolbar' }, h('label', { class: 'toggle' }, 'Bekijk ', sel)), inhoud);
  const render = whenVisible(view, () => {
    const p = store.get();
    if (!keuze || !elementById(p, keuze)) keuze = p.elementen[0].id;
    sel.replaceChildren(...p.elementen.filter((e) => e.niveau <= 3).map((e) => h('option', { value: e.id, selected: e.id === keuze },
      `${' '.repeat(e.niveau - 1)}${korteCode(p, e.code) ? `${korteCode(p, e.code)} ` : ''}${e.niveau === 1 ? 'Hele project' : e.naam}`)));
    inhoud.replaceChildren(renderDashboard(p, keuze, { onKies: (id) => { keuze = id; render(); view.scrollTop = 0; } }));
  });
  store.subscribe(render);
  render();
  return { kies(id) { keuze = id; render(); } };
}
