// Subtab Vergelijking: per fase, werkpakket, vakgebied en specialisme de activiteitbegroting (leidend) naast de
// product- en stafbegroting, om het activiteitbudget te challengen en zo nodig bij te stellen.
import { h, whenVisible } from '../ui.js';
import { vasteKolommen } from '../kolommen.js';
import { vergelijkBegrotingen } from '../../core/producten.js';
import { korteCode } from '../../core/model.js';
import { fmtEuro } from '../invoer.js';

const KOP = ['Code', 'Omschrijving', 'Activiteit (leidend)', 'Product', 'Verschil product', 'Staf', 'Verschil staf'];
const euro = (n) => (n == null ? '–' : fmtEuro(n));
// Een verschil is een signaal om te challengen, geen goed of fout: neutraal weergeven.
const verschilKlasse = () => '';

function blok(id, titel, rijen, codeKort, totaal, uitleg) {
  const cel = (k, n, extra = '') => h('td', { class: `num ${k}${extra}` }, euro(n));
  const somOf = (k) => (rijen.every((r) => r[k] == null) ? null : rijen.reduce((s, r) => s + (r[k] || 0), 0));
  const t = { activiteit: somOf('activiteit'), product: somOf('product'), staf: somOf('staf') };
  return h('div', { class: 'kaart' }, h('h3', {}, titel), uitleg ? h('p', { class: 'muted klein' }, uitleg) : null,
    h('div', { class: 'tabel-wrap', style: { maxHeight: 'none' } }, h('table', { class: 'tb ob geen-sticky vast kop-wrap', id }, vasteKolommen(7, { code: 64, bedrag: 100 }),
      h('thead', {}, h('tr', {}, KOP.map((k, i) => h('th', { class: `${i >= 2 ? 'num' : ''}${i === 3 || i === 5 ? ' scheid' : ''}` }, k)))),
      h('tbody', {}, rijen.map((r) => h('tr', { class: r.activiteit || r.product || r.staf ? '' : 'nul' },
        h('td', { class: 'code' }, codeKort(r.code)), h('td', {}, r.naam), cel('activiteit', r.activiteit),
        cel('product', r.product, ' scheid'), cel('verschilProduct', r.verschilProduct, verschilKlasse(r.verschilProduct)),
        cel('staf', r.staf, ' scheid'), cel('verschilStaf', r.verschilStaf, verschilKlasse(r.verschilStaf)))),
      h('tr', { class: 'totaal' }, h('td', {}), h('td', {}, totaal ? 'Totaal project' : 'Totaal'), cel('activiteit', t.activiteit),
        cel('product', t.product, ' scheid'), cel('verschilProduct', t.product == null ? null : t.product - t.activiteit),
        cel('staf', t.staf, ' scheid'), cel('verschilStaf', t.staf == null ? null : t.staf - t.activiteit))))));
}

export function mountVergelijking(view, store) {
  const pad = h('div', { class: 'pad', style: { maxWidth: 'none' } });
  view.append(pad);
  const render = whenVisible(view, () => {
    const p = store.get();
    const v = vergelijkBegrotingen(p);
    const kort = (c) => korteCode(p, c);
    pad.replaceChildren(
      h('p', { class: 'muted' }, `De activiteitbegroting is leidend. Product- en stafbegroting geven een tweede blik: een groot verschil is een reden om het activiteitbudget te challengen en zo nodig bij te stellen. `
        + `Totaal: activiteit ${fmtEuro(v.totaal.activiteit)} · product ${fmtEuro(v.totaal.product)} · staf ${fmtEuro(v.totaal.staf)}.`),
      h('div', { class: 'ob-grid twee' },
        blok('vgl-fase', 'Per fase', v.fase, (c) => c, false, 'Staf heeft geen fase.'),
        blok('vgl-werkpakket', 'Per werkpakket', v.werkpakket, kort, false, 'Product via de gekoppelde activiteit; staf heeft geen werkpakket.'),
        blok('vgl-vakgebied', 'Per vakgebied', v.vakgebied, (c) => c),
        blok('vgl-specialisme', 'Per specialisme', v.specialisme, (c) => c)));
  });
  store.subscribe(render);
  render();
}
