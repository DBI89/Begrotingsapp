// Tabblad Budgetbesteding: het ontwerpbudget met daarnaast de bestede uren en kosten (regulier),
// en het aandeel van issues en wijzigingen in de bestede kosten, t/m de peilperiode.
import { h, whenVisible } from '../ui.js';
import { vasteKolommen } from '../kolommen.js';
import { ontwerpbudgetBesteed, OVERIG } from '../../core/besteed.js';
import { korteCode } from '../../core/model.js';
import { fmtEuro, fmtGetal, fmtProcent } from '../invoer.js';

function blok(id, titel, rijen, codeKort, uitleg) {
  const som = (k) => rijen.reduce((s, r) => s + (r[k] || 0), 0);
  const totaal = som('kostenTotaal');
  const cel = (k, w) => h('td', { class: `num ${k}` }, w);
  return h('div', { class: 'kaart' }, h('h3', {}, titel), uitleg ? h('p', { class: 'muted klein' }, uitleg) : null,
    h('div', { class: 'tabel-wrap', style: { maxHeight: 'none' } }, h('table', { class: 'tb ob vast', id }, vasteKolommen(8),
      h('thead', {}, h('tr', {}, ['Code', 'Omschrijving', 'Budget', 'Netto uren', 'Uren regulier', 'Kosten regulier', 'Issue', 'Wijzigingen']
        .map((t, i) => h('th', { class: `${i >= 2 ? 'num' : ''}${i === 4 ? ' scheid' : ''}`, title: i >= 6 ? 'Aandeel in de bestede kosten' : null }, t)))),
      h('tbody', {}, rijen.map((r) => h('tr', { class: r.budget || r.kostenTotaal ? '' : 'nul' },
        h('td', { class: 'code' }, codeKort(r.code)), h('td', {}, r.naam),
        cel('budget', fmtEuro(r.budget)), cel('nettoUren', fmtGetal(r.nettoUren, 1)),
        h('td', { class: 'num urenRegulier scheid' }, fmtGetal(r.urenRegulier, 1)), cel('kostenRegulier', fmtEuro(r.kostenRegulier)),
        cel('pctIssue', fmtProcent(r.pctIssue)), cel('pctWijziging', fmtProcent(r.pctWijziging)))),
      h('tr', { class: 'totaal' }, h('td', {}), h('td', {}, 'Totaal'), cel('budget', fmtEuro(som('budget'))), cel('nettoUren', fmtGetal(som('nettoUren'), 1)),
        h('td', { class: 'num urenRegulier scheid' }, fmtGetal(som('urenRegulier'), 1)), cel('kostenRegulier', fmtEuro(som('kostenRegulier'))),
        cel('pctIssue', fmtProcent(totaal ? som('kostenIssue') / totaal : null)), cel('pctWijziging', fmtProcent(totaal ? som('kostenWijziging') / totaal : null)))))));
}

export function mountBesteed(view, store) {
  const pad = h('div', { class: 'pad', style: { maxWidth: '1500px' } });
  view.append(pad);
  const render = whenVisible(view, () => {
    const p = store.get();
    const o = ontwerpbudgetBesteed(p, p.meta.peilperiode);
    const kort = (c) => korteCode(p, c);
    const viaStaf = 'Via de medewerker van elke urenregel (staflijst: functie, vakgebied, specialisme). Uren van medewerkers die niet in de staflijst staan: "' + OVERIG + '". Budget en netto uren komen uit de begrotingsregels.';
    pad.replaceChildren(
      h('p', { class: 'muted' }, `Besteed t/m peilperiode ${p.meta.peilperiode} (meetellende uren). Issue en Wijzigingen (intern + extern) zijn het aandeel in de bestede kosten van die regel.`),
      h('div', { class: 'ob-grid breed' },
        blok('obb-fase', 'Per fase (fase van de activiteit)', o.fase, (c) => c),
        blok('obb-werkpakket', 'Per werkpakket', o.werkpakket, kort),
        blok('obb-vakgebied', 'Per vakgebied', o.vakgebied, (c) => c, viaStaf),
        blok('obb-specialisme', 'Per specialisme', o.specialisme, (c) => c, viaStaf)),
      h('div', { class: 'ob-grid', style: { marginTop: '14px', gridTemplateColumns: 'minmax(0,1fr)' } },
        blok('obb-activiteit', 'Per activiteit', o.activiteit, kort)));
  });
  store.subscribe(render);
  render();
}
