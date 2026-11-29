// Subtab Termijnen onder Inzichten (niveau 2): termijnschema (PV), termijnstaat (AC), termijnstand (EV) en
// termijnfacturen per periode of cumulatief, per activiteit, werkpakket of werkdomein. Zoals de Termijn-bladen van het werkboek.
import { h, whenVisible, fmtDate } from '../ui.js';
import { termijnen, GROOTHEDEN, NIVEAUS } from '../../core/termijnen.js';
import { periodeVan } from '../../core/model.js';
import { fmtGetal, fmtEuro } from '../invoer.js';
import { lijnGrafiek } from '../grafiek.js';

const KLEUR = { pv: 'var(--r-pv)', ac: 'var(--r-ac)', ev: 'var(--r-ev)', gefactureerd: 'var(--r-fac)' };
const bedrag = (v) => (v == null ? '' : Math.abs(v) < 0.5 ? '0' : fmtGetal(v, 0));

export function mountTermijnen(view, store) {
  const keuze = { grootheid: 'pv', niveau: 4, cumulatief: false };
  const select = (id, opties, sleutel, naar = (v) => v) => h('select', { id, onchange: (e) => { keuze[sleutel] = naar(e.target.value); render(); } },
    opties.map(([v, l]) => h('option', { value: v, selected: String(keuze[sleutel]) === String(v) }, l)));
  const toolbar = h('div', { class: 'toolbar' },
    h('label', { class: 'toggle' }, 'Weergave ', select('tm-grootheid', GROOTHEDEN.map((g) => [g.key, g.label]), 'grootheid')),
    h('label', { class: 'toggle' }, 'Niveau ', select('tm-niveau', NIVEAUS.map((n) => [n.niveau, n.label]), 'niveau', Number)),
    h('label', { class: 'toggle' }, 'Toon ', select('tm-cumulatief', [['per', 'Per periode'], ['cum', 'Cumulatief']], 'cumulatief', (v) => v === 'cum')));
  const uitleg = h('p', { class: 'muted' });
  const kaart = h('div', { class: 'kaart', style: { maxWidth: '980px' } });
  const wrap = h('div', { class: 'tabel-wrap', id: 'termijnen', style: { maxHeight: '60vh' } });
  const pad = h('div', { class: 'pad', style: { maxWidth: 'none', display: 'flex', flexDirection: 'column', gap: '12px' } }, uitleg, kaart, wrap);
  view.append(toolbar, pad);

  const render = whenVisible(view, () => {
    const p = store.get();
    const g = GROOTHEDEN.find((x) => x.key === keuze.grootheid);
    const t = termijnen(p, keuze);
    // Periodes tot en met de einddatum van het project (of de peilperiode als die later valt), zoals Capaciteit.
    const n = Math.max(p.meta.peilperiode, (p.meta.einddatum && periodeVan(p, p.meta.einddatum)) || p.meta.aantalPeriodes);
    const perioden = t.perioden.slice(0, n);
    uitleg.textContent = `${g.label} ${keuze.cumulatief ? 'cumulatief tot en met' : 'in'} elke periode (werkboekblad ${g.blad}${keuze.cumulatief ? '' : ', per periode'}). `
      + 'Eerste en laatste periode: vanaf en tot welke termijn er een bedrag is. Afgesloten periodes tonen de bevroren stand.'
      + (g.key === 'pv' ? ' De geplande waarde is het budget, lineair verdeeld over de geplande looptijd.' : ' Na de peilperiode zijn er nog geen gegevens.');

    const reeks = { key: g.key, label: g.label, kort: g.key === 'gefactureerd' ? 'Fact.' : g.key.toUpperCase(), kleur: KLEUR[g.key], waarden: t.totaal.waarden.slice(0, n) };
    kaart.replaceChildren(h('h3', {}, `Totaal ${keuze.cumulatief ? 'cumulatief' : 'per periode'}`),
      lijnGrafiek({ id: 'tmgrafiek', perioden: perioden.map((x) => x.nr), reeksen: [reeks], fmtY: fmtEuro, fmtAs: (v) => `${fmtGetal(v / 1000, 0)}k`,
        tipKop: (nr) => `Periode ${nr} (t/m ${fmtDate(t.perioden[nr - 1].einde)})`, hoogte: 180 }));

    const pClass = (x) => [x.nr === p.meta.peilperiode ? 'tm-peil' : '', x.toekomst ? 'toekomst' : ''].filter(Boolean).join(' ');
    const kop = h('tr', {}, h('th', {}, 'Code'), h('th', {}, NIVEAUS.find((x) => x.niveau === keuze.niveau).label), h('th', { class: 'num' }, 'Budget'),
      h('th', { class: 'num', title: 'Eerste periode met een bedrag' }, 'Eerste'), h('th', { class: 'num', title: 'Periode waarin het eindbedrag bereikt is' }, 'Laatste'),
      h('th', { class: 'num', title: g.key === 'pv' ? 'Geplande waarde aan het einde van het project' : 'Stand bij de peilperiode' }, 'Totaal'),
      perioden.map((x) => h('th', { class: `num ${pClass(x)}`, 'data-p': x.nr, title: `t/m ${fmtDate(x.einde)}${x.bevroren ? ' · afgesloten' : ''}` }, `P${x.nr}`)));
    const rij = (r, totaal = false) => h('tr', { class: totaal ? 'totaal' : '', 'data-code': r.code },
      h('td', { class: 'mono' }, r.code), h('td', {}, r.naam), h('td', { class: 'num', 'data-k': 'budget' }, bedrag(r.budget)),
      h('td', { class: 'num', 'data-k': 'eerste' }, r.eerste ? `P${r.eerste}` : ''), h('td', { class: 'num', 'data-k': 'laatste' }, r.laatste ? `P${r.laatste}` : ''),
      h('td', { class: 'num', 'data-k': 'totaal' }, bedrag(r.totaal)),
      perioden.map((x, i) => h('td', { class: `num ${pClass(x)}`, 'data-k': `p${x.nr}` }, bedrag(r.waarden[i]))));
    wrap.replaceChildren(h('table', { class: 'tb termijn' }, h('thead', {}, kop), h('tbody', {}, t.rijen.map((r) => rij(r)), rij(t.totaal, true))));
    const eerste = wrap.querySelector('tbody td:nth-child(1)');
    if (eerste) wrap.style.setProperty('--k1', `${eerste.offsetWidth}px`);
  });
  store.subscribe(render);
  render();
}
