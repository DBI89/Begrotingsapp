// Subtabbladen binnen een tabblad (bijv. Begroting: activiteit, product, staf, vergelijking).
import { h } from './ui.js';
import { registreerSubtab } from './navigatie.js';

/** @returns {Object<string, HTMLElement>} per subtab de container waarin een scherm gemount wordt */
export function mountSubtabs(view, lijst) {
  const bar = h('div', { class: 'subtabs', role: 'tablist' });
  const containers = {};
  const toon = (naam) => {
    bar.querySelectorAll('.subtab').forEach((b) => b.classList.toggle('on', b.dataset.sub === naam));
    for (const [k, c] of Object.entries(containers)) c.classList.toggle('on', k === naam);
    document.dispatchEvent(new Event('viewshown'));
  };
  for (const [naam, label] of lijst) {
    bar.append(h('button', { class: 'subtab', 'data-sub': naam, role: 'tab', onclick: () => toon(naam) }, label));
    containers[naam] = h('section', { class: `view sub sub-${naam}`, id: `view-${naam}` });
    registreerSubtab(naam, view.id.replace(/^view-/, ''), toon);
  }
  view.append(bar, ...Object.values(containers));
  toon(lijst[0][0]);
  return containers;
}
