// Vaste kolomindeling voor vergelijkbare tabellen onder elkaar: code smal, omschrijving flexibel, elke bedragkolom even breed.
import { h } from './ui.js';

export function vasteKolommen(aantal, { code = 90, bedrag = 128 } = {}) {
  return h('colgroup', {}, h('col', { style: { width: `${code}px` } }), h('col', {}),
    Array.from({ length: aantal - 2 }, () => h('col', { style: { width: `${bedrag}px` } })));
}
