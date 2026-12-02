// Tabblad Ontwerpbudget: budget per fase, werkdomein, vakgebied en specialisme (ontwerp §7.2, §8.10).
import { h, whenVisible } from '../ui.js';
import { vasteKolommen } from '../kolommen.js';
import { ontwerpbudget } from '../../core/begroting.js';
import { korteCode } from '../../core/model.js';
import { fmtEuro, fmtGetal, fmtProcent } from '../invoer.js';
import { samenvatting } from '../../core/raming.js';
import { gaNaar } from '../navigatie.js';

/** Samenvatting van de begroting (alleen-lezen; aanpassen in Begroting › Samenvatting begroting). */
function samenvattingBalk(p) {
  const sv = samenvatting(p);
  const tegel = (k, l, v, sub) => h('div', { class: 'tegel', 'data-k': k }, h('span', { class: 'l' }, l), h('span', { class: 'v' }, v), h('span', { class: 's' }, sub));
  const bron = sv.risicoBron?.soort === 'doorrekening' ? `uit doorrekening (${sv.risicoBron.zekerheid})` : 'handmatig';
  return h('div', { class: 'ob-samenvatting' },
    h('div', { class: 'tegels sv-balk', id: 'ob-samenvatting' },
      tegel('beoogd', 'Beoogd budget', fmtEuro(sv.beoogd), 'activiteitbegroting'),
      tegel('onvoorzien', 'Post onvoorzien', fmtEuro(sv.onvoorzien), 'vast bedrag'),
      tegel('risico', 'Risicopost', fmtEuro(sv.risico), sv.risicoPct ? `${fmtGetal(sv.risicoPct * 100, 1)}% van beoogd · ${bron}` : 'nog niet bepaald'),
      h('div', { class: 'tegel sv-totaal', 'data-k': 'totaal' }, h('span', { class: 'l' }, 'Totaal begroting'), h('span', { class: 'v' }, fmtEuro(sv.totaal)),
        h('span', { class: 's' }, h('button', { class: 'linkknop', id: 'ob-naar-samenvatting', onclick: () => gaNaar('samenvatting') }, 'Aanpassen in Samenvatting begroting →')))));
}

function blok(id, titel, rijen, codeKort) {
  const som = (k) => rijen.reduce((s, r) => s + r[k], 0);
  return h('div', { class: 'kaart' }, h('h3', {}, titel),
    h('table', { class: 'tb ob vast', id }, vasteKolommen(5),
      h('thead', {}, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Omschrijving'), h('th', { class: 'num' }, 'Budget'), h('th', { class: 'num' }, 'Netto uren'), h('th', { class: 'num' }, 'Aandeel'))),
      h('tbody', {}, rijen.map((r) => h('tr', { class: r.budget ? '' : 'nul' },
        h('td', { class: 'code' }, codeKort(r.code)), h('td', {}, r.naam), h('td', { class: 'num budget' }, fmtEuro(r.budget)),
        h('td', { class: 'num' }, fmtGetal(r.nettoUren, 1)), h('td', { class: 'num' }, fmtProcent(r.aandeel)))),
      h('tr', { class: 'totaal' }, h('td', {}), h('td', {}, 'Totaal'), h('td', { class: 'num budget' }, fmtEuro(som('budget'))),
        h('td', { class: 'num' }, fmtGetal(som('nettoUren'), 1)), h('td', { class: 'num' }, fmtProcent(rijen.reduce((s, r) => s + (r.aandeel || 0), 0)))))));
}

export function mountOntwerpbudget(view, store) {
  const pad = h('div', { class: 'pad', style: { maxWidth: '1600px' } });
  view.append(pad);
  const render = whenVisible(view, () => {
    const p = store.get();
    const o = ontwerpbudget(p);
    const kort = (c) => korteCode(p, c);
    pad.replaceChildren(samenvattingBalk(p), h('div', { class: 'ob-grid twee' },
      blok('ob-fase', 'Per fase (fase van de activiteit)', o.fase, (c) => c),
      blok('ob-werkpakket', 'Per werkpakket', o.werkpakket, kort),
      blok('ob-vakgebied', 'Per vakgebied (begrotingsregels)', o.vakgebied, (c) => c),
      blok('ob-specialisme', 'Per specialisme (begrotingsregels)', o.specialisme, (c) => c)),
    h('p', { class: 'muted klein' }, 'Begrotingsregels zonder vakgebied of specialisme (zoals specifieke budgetten) tellen niet mee in die twee overzichten, zoals in het werkboek.'));
  });
  store.subscribe(render);
  render();
}
