// Subtab Versies (niveau 2): de activiteitbegroting vastzetten en versies naast de actuele begroting en de wijzigingen zetten.
import { h, whenVisible, toast, dialog, fmtDate } from '../ui.js';
import { legVersieVast, vergelijkVersies } from '../../core/versies.js';
import { korteCode } from '../../core/model.js';
import { lokaleDatum } from '../../core/dates.js';
import { fmtEuro } from '../invoer.js';
import { userName } from '../fileIO.js';

const euro = (n) => (n == null ? '–' : fmtEuro(n));

export function mountVersies(view, store) {
  const wrap = h('div', { class: 'tabel-wrap', id: 'versies-wrap' });
  async function vastleggen() {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    const veld = h('input', { name: 'omschrijving', placeholder: 'bijv. Na herziening DO' });
    const nr = Math.max(0, ...store.get().begrotingsversies.map((v) => v.nr)) + 1;
    const res = await dialog(`Versie ${nr} vastleggen`, h('div', {},
      h('p', {}, 'De huidige activiteitbegroting wordt als versie vastgezet. Eerdere versies (en de oorspronkelijke begroting) blijven bewaard.'),
      h('label', {}, 'Omschrijving', veld)), [
      { label: 'Annuleren', value: null },
      { label: 'Vastleggen', value: 'ok', primary: true, validate: () => veld.value.trim() !== '' || (toast('Geef een omschrijving op.'), veld.focus(), false) },
    ]);
    if (res !== 'ok') return;
    const door = await userName();
    try { store.mutate('versie vastleggen', (p) => legVersieVast(p, { datum: lokaleDatum(), door, omschrijving: veld.value })); toast(`Versie ${nr} is vastgelegd.`); } catch (e) { toast(e.message, 5000); }
  }
  view.append(h('div', { class: 'toolbar' },
    h('button', { class: 'btn sm', 'data-versie': 'vastleggen', onclick: vastleggen }, 'Versie vastleggen…'),
    h('span', { class: 'hint' }, 'Wijzigingen worden niet in de begroting opgeteld; ze staan hier ernaast. Verschil = actueel − versie 1.')), wrap);

  const render = whenVisible(view, () => {
    const p = store.get();
    const v = vergelijkVersies(p);
    const kop = ['Code', 'Activiteit', ...v.versies.map((x) => `Versie ${x.nr} (${fmtDate(x.datum)})`), 'Actueel', 'Verschil met versie 1', 'Goedgekeurde wijzigingen', 'Wijzigingen in pijplijn', 'Opmerking'];
    const titels = ['', '', ...v.versies.map((x) => `${x.omschrijving} · ${x.door || ''}`), '', '', '', '', ''];
    const n = v.versies.length;
    const cellen = (r) => [
      h('td', { class: 'code' }, korteCode(p, r.code)), h('td', {}, r.naam),
      ...r.versies.map((b, i) => h('td', { class: `num v${v.versies[i].nr}` }, euro(b))),
      h('td', { class: 'num actueel scheid' }, euro(r.actueel)), h('td', { class: 'num verschil' }, euro(r.verschilV1)),
      h('td', { class: 'num scheid' }, euro(r.goedgekeurd)), h('td', { class: 'num' }, euro(r.pijplijn)),
      h('td', { class: 'flag', title: r.opmerking }, r.opmerking),
    ];
    const t = v.totaal;
    const totaalV1 = t.versies[0];
    wrap.replaceChildren(h('table', { class: 'tb ob geen-sticky', id: 'versies' },
      h('thead', {}, h('tr', {}, kop.map((k, i) => h('th', { class: i >= 2 && i < kop.length - 1 ? 'num' : '', title: titels[i] || null }, k)))),
      h('tbody', {}, v.rijen.map((r) => h('tr', { class: r.actueel == null ? 'nul' : '' }, cellen(r))),
        h('tr', { class: 'totaal' }, h('td', {}), h('td', {}, 'Totaal'),
          ...t.versies.map((b, i) => h('td', { class: `num v${v.versies[i].nr}` }, euro(b))),
          h('td', { class: 'num actueel scheid' }, euro(t.actueel)), h('td', { class: 'num verschil' }, euro(n ? t.actueel - totaalV1 : null)),
          h('td', { class: 'num scheid' }, euro(v.rijen.reduce((s, r) => s + r.goedgekeurd, 0))), h('td', { class: 'num' }, euro(v.rijen.reduce((s, r) => s + r.pijplijn, 0))),
          h('td', {})))));
  });
  store.subscribe(render);
  render();
}
