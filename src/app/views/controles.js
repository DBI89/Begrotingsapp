// Tabblad Controles: lijst met aantallen en status; uitklappen toont de regels; klik = naar die regel (ontwerp §8.11, §9).
import { h, whenVisible } from '../ui.js';
import { berekenControles } from '../../core/controles.js';
import { gaNaar } from '../navigatie.js';

/** Waar een activiteit-melding heen gaat, per controle. */
const TAB_VOOR = { 1: 'overzicht', 2: 'scope', 3: 'scope', 6: 'scope', 7: 'voortgang', 8: 'voortgang', 10: 'scope', 12: 'overzicht', 15: 'voortgang' };

function doelVan(c, item) {
  if (item.factuurId) return ['facturatie', item];
  if (item.wijzigingId) return ['wijzigingen', item];
  if (item.sleutel) return ['uren', item];
  if (item.activiteitId) return [TAB_VOOR[c.nr] || 'overzicht', item];
  return [TAB_VOOR[c.nr] || null, item];
}

export function mountControles(view, store) {
  const open = new Set();
  const lijst = h('div', { class: 'pad', style: { maxWidth: '1100px' } });
  view.append(lijst);
  const tabLabel = document.querySelector('.tab[data-tab=controles]');
  const render = whenVisible(view, () => {
    const c = berekenControles(store.get(), store.stand());
    lijst.replaceChildren(h('p', { class: 'muted' }, 'Loop deze lijst na voordat je rapporteert. Klap een controle open en klik op een regel om er direct naartoe te gaan.'),
      ...c.map((x) => h('div', { class: `controle${x.aantal ? ' actie' : ''}`, 'data-nr': x.nr },
        h('button', { class: 'kop-c', onclick: () => { if (open.has(x.nr)) open.delete(x.nr); else open.add(x.nr); render(); } },
          h('span', { class: 'nr' }, x.nr), h('span', { class: 'titel' }, x.titel),
          h('span', { class: 'num' }, x.bedrag != null && x.aantal ? `${x.aantal} · € ${Math.round(x.bedrag).toLocaleString('nl-NL')}` : x.aantal),
          h('span', { class: `pill-s ${x.aantal ? 'actie' : 'ok'}` }, x.aantal ? 'Actie' : 'OK'), h('span', { class: 'waar muted' }, x.waar)),
        open.has(x.nr) && x.items.length ? h('div', { class: 'items' }, x.items.slice(0, 200).map((it) => {
          const [tab, doel] = doelVan(x, it);
          return h('button', { class: 'item', disabled: !tab, onclick: () => tab && gaNaar(tab, doel) }, it.tekst);
        }), x.items.length > 200 ? h('p', { class: 'muted' }, `… en ${x.items.length - 200} meer`) : null) : null)));
  });
  const telAantal = () => {
    const n = berekenControles(store.get(), store.stand()).filter((x) => x.aantal).length;
    tabLabel.textContent = `Controles (${n})`;
  };
  store.subscribe(() => { render(); telAantal(); });
  render();
  telAantal();
}
