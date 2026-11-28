// Navigatie tussen tabbladen en doorklikken naar een regel (vanuit Controles).
const doelen = new Map();

export function toonTab(naam) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === naam));
  document.querySelectorAll('main > .view').forEach((v) => v.classList.toggle('on', v.id === `view-${naam}`)); // alleen hoofdtabbladen, subtabbladen houden hun stand
  document.dispatchEvent(new Event('viewshown'));
}

/** Een scherm meldt hoe het een regel selecteert: fn({ activiteitId?, elementId?, sleutel?, factuurId?, wijzigingId? }). */
export function registreer(tab, fn) {
  doelen.set(tab, fn);
}

export function gaNaar(tab, doel = {}) {
  toonTab(tab);
  doelen.get(tab)?.(doel);
}
