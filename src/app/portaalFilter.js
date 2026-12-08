// Filter uit het Projectportaal (weergave, niet opgeslagen): alleen de WBS-elementen van het gekozen object
// (met onderliggende objecten). Overzicht en Voortgang tonen een filterbalk "Gefilterd op <object> ✕".
import { h } from './ui.js';
import { elementenBinnenFilter } from '../core/portaalProject.js';

/** @type {{naam:string, codes:Set<string>}|null} */
let filter = null;
const luisteraars = new Set();

export const portaalFilter = () => filter;

/** Filter zetten (null = geen filter); schermen tekenen opnieuw. */
export function zetPortaalFilter(f) {
  filter = f;
  luisteraars.forEach((fn) => fn());
}

export function bijFilterWijziging(fn) { luisteraars.add(fn); return () => luisteraars.delete(fn); }

/** Ids van de zichtbare elementen, of null zonder filter. */
export function zichtbareElementen(p) {
  return filter ? elementenBinnenFilter(p, filter.codes) : null;
}

/** Filterbalk in `ouder` vóór `voor`, alleen aanwezig met een filter; ✕ heft het filter op. Waarden als tekst. */
export function plaatsFilterBalk(ouder, voor) {
  const balk = h('div', { class: 'filterbalk', role: 'status' });
  const teken = () => {
    if (!filter) { balk.remove(); return; }
    balk.replaceChildren(
      h('span', {}, `Gefilterd op ${filter.naam}`), ' ',
      h('button', { class: 'btn sm', title: 'Filter opheffen', 'aria-label': '✕', onclick: () => zetPortaalFilter(null) }, '✕'));
    if (!balk.isConnected) ouder.insertBefore(balk, voor);
  };
  bijFilterWijziging(teken);
  teken();
}
