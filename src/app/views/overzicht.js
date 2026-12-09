// Tabblad Overzicht (variant B): sturingskolommen per activiteit met gewogen subtotalen; regel uitklappen voor alle grootheden.
import { h, whenVisible, fmtDate } from '../ui.js';
import { korteCode, MAX_NIVEAU_ELEMENT } from '../../core/model.js';
import { standVoor } from '../../core/periodes.js';
import { meldingenActiviteit } from '../../core/controles.js';
import { normKleur } from '../../core/dashboard.js';
import { voorspeldeVoortgang } from '../../core/planning.js';
import { SOORTEN_MET_ONBEKEND } from '../../core/lijsten.js';
import { fmtEuro, fmtProcent, fmtKpi } from '../invoer.js';
import { plaatsFilterBalk, zichtbareElementen, bijFilterWijziging } from '../portaalFilter.js';

const inspring = (n) => ' '.repeat(Math.max(0, n - 1));
const STATUS = { Afgerond: 'af', 'In productie': 'ip', 'Niet gestart': 'ng' };
const kpiCel = (k, w, soort) => h('td', { class: `num k-${normKleur(w, soort) || 'leeg'}`, 'data-k': k }, fmtKpi(w));

export function standLabel(p) {
  const nr = p.meta.peilperiode;
  const { bevroren } = standVoor(p, nr);
  return `Peilperiode ${nr} · ${bevroren ? 'afgesloten' : 'herberekend'}`;
}

function detail(p, stand, a, g) {
  const v = p.voortgang[a.id] || {};
  const regel = (l, w) => h('div', {}, h('span', {}, l), h('span', { class: 'num' }, w));
  const groep = (titel, rijen) => h('div', { class: 'dgroep' }, h('h4', {}, titel), rijen.map(([l, w]) => regel(l, w)));
  const begroot = g.bacOorspronkelijk ?? g.bac;
  const goedgekeurd = g.wijzigingenGoedgekeurd ?? 0;
  const meld = meldingenActiviteit(p, stand, a.id);
  return h('div', {},
    h('div', { class: 'dgroepen' },
      groep('Planning en voortgang', [
        ['Planning', v.startGepland ? `${fmtDate(v.startGepland)} → ${fmtDate(v.eindGepland)}` : '—'],
        ['Werkelijke start', fmtDate(v.startWerkelijk) || '—'], ['Verwacht einde', fmtDate(v.eindVerwacht) || '—'],
        ['% vorige periode', fmtProcent(g.procentVorige) || '—'], ['% gereed', fmtProcent(g.procent) || '—'],
        ['% gepland', fmtProcent(g.procentGepland) || '—'], ['% volgens planning', fmtProcent(voorspeldeVoortgang(p, a, stand.nr)) || '—']]),
      groep('Kosten en prognose', [
        ['Kosten t/m vorige periode', fmtEuro(g.acVorige)], ['Kosten deze periode', fmtEuro(g.acDeze)], ['Actuele kosten (AC)', fmtEuro(g.ac)],
        ['Geplande waarde (PV)', fmtEuro(g.pv)], ['Verdiende waarde (EV)', fmtEuro(g.ev)], ['Kosten te gaan (ETC)', fmtEuro(g.etc)],
        ['Prognose (AC + ETC)', fmtEuro(g.eac2)], ['Correctie afboeking', fmtEuro(g.correctie)], ['Prognose einde werk', fmtEuro(g.pew)]]),
      groep('Budget en wijzigingen', [
        ['Begroot (oorspronkelijk)', fmtEuro(begroot)], ['Goedgekeurde wijzigingen', fmtEuro(goedgekeurd)], ['Werkbudget (BAC)', fmtEuro(g.bac)],
        ['Wijzigingen in pijplijn', fmtEuro(g.wijzigingen - goedgekeurd)], ['Gecorrigeerd budget', fmtEuro(g.gecorrigeerd)],
        ['Delta einde werk', fmtEuro(g.deltaEinde)], ['Delta gecorrigeerd budget', fmtEuro(g.deltaGecorrigeerd)]]),
      groep('Facturatie en prestatie', [
        ['Gefactureerd', fmtEuro(g.gefactureerd)], ['Delta facturatie − kosten', fmtEuro(g.deltaFacturatie)],
        ['CPI', fmtKpi(g.cpi)], ['SPI', fmtKpi(g.spi)], ['TCPI', fmtKpi(g.tcpi)],
        ['EAC1 (BAC / CPI)', fmtEuro(g.eac1) || '–'], ['EAC3', fmtEuro(g.eac3) || '–']]),
      groep('Kosten naar soort uren', SOORTEN_MET_ONBEKEND.filter((x) => x !== 'Onbekend' || g.soort[x])
        .map((x) => [x, `${fmtEuro(g.soort[x])}${g.ac ? ` · ${fmtProcent(g.soort[x] / g.ac)}` : ''}`]))),
    meld.length ? h('p', { class: 'flag' }, `Controle: ${meld.join('; ')}`) : null,
    v.bevinding ? h('p', {}, h('b', {}, 'Bevinding: '), v.bevinding) : null,
    v.maatregel ? h('p', {}, h('b', {}, 'Maatregel: '), v.maatregel) : null,
    v.toelichting ? h('p', {}, h('b', {}, 'Toelichting: '), v.toelichting) : null);
}

/** Overzichtstabel; ook gebruikt door de PDF-rapportage (dan zonder uitklappen). */
export function renderOverzicht(p, stand, { alleenWerkpakketten = false, open = new Set(), dicht = new Set(), interactief = true, kopRij = null, zichtbaar = null } = {}) {
  const kop = h('tr', {}, ['Code', 'Activiteit', 'Status', '% gereed', 'Budget (BAC)', 'Kosten (AC)', 'Verdiend (EV)', 'Prognose einde', 'Delta', 'CPI', 'SPI', 'Controle']
    .map((t, i) => h('th', { class: i >= 3 && i <= 10 ? 'num' : '' }, t)));
  const body = h('tbody');
  const verborgenDoor = new Set(); // ids onder een dichtgeklapt werkdomein of werkpakket
  for (const e of p.elementen) if (dicht.has(e.ouderId) || verborgenDoor.has(e.ouderId)) verborgenDoor.add(e.id);
  for (const e of p.elementen) {
    if (zichtbaar && !zichtbaar.has(e.id)) continue; // filter uit het Projectportaal
    const isAct = e.niveau === MAX_NIVEAU_ELEMENT;
    const g = isAct ? stand.activiteiten[e.id] : stand.elementen[e.id];
    if (!g) continue;
    const meld = isAct ? meldingenActiviteit(p, stand, e.id) : [];
    const verborgen = (alleenWerkpakketten && isAct) || verborgenDoor.has(e.id);
    const klapbaar = interactief && (e.niveau === 2 || e.niveau === 3);
    const tr = h('tr', { class: `r n${e.niveau}${isAct && interactief ? ' klik' : ''}`, 'data-id': e.id, 'data-niveau': e.niveau, hidden: verborgen },
      h('td', { class: 'code', 'data-k': 'code' }, korteCode(p, e.code) || e.code),
      h('td', { 'data-k': 'naam' }, inspring(e.niveau), isAct && interactief ? (open.has(e.id) ? '▾ ' : '▸ ') : '',
        klapbaar ? h('span', { class: 'klap', title: dicht.has(e.id) ? 'Uitklappen' : 'Inklappen' }, dicht.has(e.id) ? '▸ ' : '▾ ') : '', e.naam, isAct && e.fase ? h('span', { class: 'fase' }, e.fase) : null),
      h('td', { 'data-k': 'status' }, isAct ? h('span', { class: `pil ${STATUS[g.status]}` }, g.status) : ''),
      h('td', { class: 'num', 'data-k': 'procent' }, fmtProcent(g.procent)),
      h('td', { class: 'num', 'data-k': 'bac' }, fmtEuro(g.bac)),
      h('td', { class: 'num', 'data-k': 'ac' }, fmtEuro(g.ac)),
      h('td', { class: 'num', 'data-k': 'ev' }, fmtEuro(g.ev)),
      h('td', { class: 'num', 'data-k': 'pew' }, fmtEuro(g.pew)),
      h('td', { class: `num${g.deltaEinde < -0.5 ? ' neg' : ''}`, 'data-k': 'delta' }, fmtEuro(g.deltaEinde)),
      kpiCel('cpi', g.cpi, 'cpi'), kpiCel('spi', g.spi, 'spi'),
      h('td', { class: 'flag', 'data-k': 'controle', title: meld.join('; ') }, meld.length ? `${meld.length} melding${meld.length > 1 ? 'en' : ''}` : ''));
    body.append(tr);
    if (isAct && interactief && open.has(e.id) && !verborgen) body.append(h('tr', { class: 'detail', 'data-voor': e.id }, h('td', {}), h('td', { colspan: 11 }, detail(p, stand, e, g))));
  }
  return h('table', { class: 'tb overzicht' }, h('thead', {}, kopRij ? kopRij(12) : null, kop), body);
}

export function mountOverzicht(view, store) {
  let alleenWp = false;
  const open = new Set();
  const dicht = new Set();
  const label = h('span', { id: 'overzicht-stand', class: 'muted' });
  const wpKnop = h('button', { class: 'btn sm', 'data-overzicht': 'werkpakketten', onclick: () => { alleenWp = !alleenWp; render(); } }, 'Alleen werkpakketten');
  const wrap = h('div', { class: 'tabel-wrap', id: 'overzicht' });
  view.append(h('div', { class: 'toolbar' }, wpKnop, h('span', { class: 'sep' }), label,
    h('span', { class: 'hint' }, 'Klik op een activiteit voor alle cijfers en de verantwoording. Totalen zijn gewogen.')), wrap);
  plaatsFilterBalk(view, wrap);
  wrap.addEventListener('click', (e) => {
    const klap = e.target.closest('.klap');
    if (klap) {
      const id = klap.closest('tr').dataset.id;
      if (dicht.has(id)) dicht.delete(id); else dicht.add(id);
      render();
      return;
    }
    const tr = e.target.closest('tr.r.klik');
    if (!tr) return;
    const id = tr.dataset.id;
    if (open.has(id)) open.delete(id); else open.add(id);
    render();
  });
  const render = whenVisible(view, () => {
    const p = store.get();
    const { stand, bevroren } = store.standPeil();
    label.textContent = `Peilperiode ${p.meta.peilperiode} · ${bevroren ? 'afgesloten' : 'herberekend'}`;
    wpKnop.classList.toggle('primary', alleenWp);
    const top = wrap.scrollTop;
    wrap.replaceChildren(renderOverzicht(p, stand, { alleenWerkpakketten: alleenWp, open, dicht, zichtbaar: zichtbareElementen(p) }));
    wrap.scrollTop = top;
    const eerste = wrap.querySelector('tbody td:nth-child(1)');
    if (eerste) wrap.style.setProperty('--k1', `${eerste.offsetWidth}px`);
  });
  store.subscribe(render);
  bijFilterWijziging(render);
  render();
  return { openActiviteit(id) { open.add(id); alleenWp = false; dicht.clear(); render(); wrap.querySelector(`tr[data-id="${id}"]`)?.scrollIntoView({ block: 'center' }); } };
}
