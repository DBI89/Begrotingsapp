// Navigatie tussen tabbladen en subtabbladen, en doorklikken naar een regel (vanuit Controles).
const doelen = new Map();
const subtabs = new Map(); // subtab → { ouder, toon }
const onder = new Map(); // weergave zonder eigen tabknop → tabblad dat gemarkeerd blijft

/** Een weergave zonder eigen tabknop (bijv. Scope, via Project) markeert zijn "ouder"-tabblad. */
export function registreerOnder(naam, tab) {
  onder.set(naam, tab);
}

/** Een subtabblad meldt zich aan bij zijn hoofdtab, zodat gaNaar/toonTab het kan openen. */
export function registreerSubtab(naam, ouder, toon) {
  subtabs.set(naam, { ouder, toon });
}

export function toonTab(naam) {
  const sub = subtabs.get(naam);
  const hoofd = sub ? sub.ouder : naam;
  const knop = onder.get(hoofd) || hoofd;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === knop));
  // alleen hoofdtabbladen; subtabbladen houden hun eigen stand
  document.querySelectorAll('main > .view').forEach((v) => v.classList.toggle('on', v.id === `view-${hoofd}`));
  if (sub) sub.toon(naam);
  else document.dispatchEvent(new Event('viewshown'));
}

/** Een scherm meldt hoe het een regel selecteert: fn({ activiteitId?, elementId?, sleutel?, factuurId?, wijzigingId? }). */
export function registreer(tab, fn) {
  doelen.set(tab, fn);
}

export function gaNaar(tab, doel = {}) {
  toonTab(tab);
  doelen.get(tab)?.(doel);
}
