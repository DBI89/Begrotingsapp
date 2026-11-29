// PDF-rapportage per periode voor het management: afdrukweergave A4 liggend via de afdrukfunctie van de browser (ontwerp §8.9).
import { h, dialog, toast, fmtDate } from './ui.js';
import { korteCode, periodes, activiteiten } from '../core/model.js';
import { standVoor } from '../core/periodes.js';
import { berekenControles } from '../core/controles.js';
import { renderDashboard, renderOnderdelen } from './views/dashboard.js';
import { renderOverzicht } from './views/overzicht.js';

function kop(p, bevroren, titel) {
  const nr = p.meta.peilperiode;
  const per = periodes(p)[nr - 1];
  return h('div', { class: 'print-kop' },
    h('div', {}, h('b', {}, `${p.meta.naam} · ${p.meta.projectnummer}`), h('span', {}, titel)),
    h('div', { class: 'r' }, `${p.meta.opdrachtgever ? `${p.meta.opdrachtgever} · ` : ''}Periode ${nr} (${fmtDate(per.start)} t/m ${fmtDate(per.einde)}) · ${bevroren ? 'afgesloten' : 'concept, niet afgesloten'}`));
}

/** vast = precies één pagina (dashboard, verkleind); anders loopt de inhoud door over meerdere pagina's. */
function pagina(p, bevroren, titel, vast, ...inhoud) {
  // Doorlopende pagina's met een tabel: de kop staat in de tabelkop, zodat hij op elke vervolgpagina terugkomt.
  const metTabelkop = !vast && inhoud.some((x) => x?.querySelector?.('.kop-rij'));
  return h('section', { class: `print-page${vast ? ' vast' : ''}` }, metTabelkop ? null : kop(p, bevroren, titel), h('div', { class: 'print-inhoud' }, ...inhoud));
}

/** Kop als eerste rij van een tabelkop (herhaalt op elke afgedrukte pagina). */
const kopRijVoor = (p, bevroren, titel) => (n) => h('tr', { class: 'kop-rij' }, h('th', { colspan: n }, kop(p, bevroren, titel)));

export function bouwRapport(p, werkpakketIds = []) {
  const nr = p.meta.peilperiode;
  const { stand, bevroren } = standVoor(p, nr);
  const root = p.elementen[0].id;
  const paginas = [pagina(p, bevroren, 'Kostenvoortgang – project', true, renderDashboard(p, root, { interactief: false, metOnderdelen: false }))];
  for (const id of werkpakketIds) paginas.push(pagina(p, bevroren, 'Kostenvoortgang – werkpakket', true, renderDashboard(p, id, { interactief: false, metOnderdelen: false })));
  const onderdelenTabel = renderOnderdelen(p, root, { interactief: false, kopRij: kopRijVoor(p, bevroren, 'Werkpakketten naast elkaar') });
  if (onderdelenTabel) paginas.push(pagina(p, bevroren, 'Werkpakketten naast elkaar', false, onderdelenTabel));
  paginas.push(pagina(p, bevroren, 'Overzicht per activiteit', false, renderOverzicht(p, stand, { interactief: false, kopRij: kopRijVoor(p, bevroren, 'Overzicht per activiteit') })));
  const verantwoording = activiteiten(p).map((a) => ({ a, v: p.voortgang[a.id] || {} })).filter(({ v }) => v.bevinding || v.maatregel);
  paginas.push(pagina(p, bevroren, 'Bevindingen en beheersmaatregelen', false,
    verantwoording.length ? h('table', { class: 'tb verantw' },
      h('thead', {}, kopRijVoor(p, bevroren, 'Bevindingen en beheersmaatregelen')(4), h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Activiteit'), h('th', {}, 'Bevinding'), h('th', {}, 'Beheersmaatregel'))),
      h('tbody', {}, verantwoording.map(({ a, v }) => h('tr', {}, h('td', { class: 'code' }, korteCode(p, a.code)), h('td', {}, a.naam), h('td', {}, v.bevinding || ''), h('td', {}, v.maatregel || '')))))
      : h('p', {}, 'Geen bevindingen of maatregelen ingevuld.')));
  const open = berekenControles(p, stand).filter((c) => c.aantal);
  paginas.push(pagina(p, bevroren, 'Controles', false,
    open.length ? h('table', { class: 'tb' }, h('thead', {}, kopRijVoor(p, bevroren, 'Controles')(3), h('tr', {}, h('th', {}, 'Nr'), h('th', {}, 'Controle'), h('th', { class: 'num' }, 'Aantal'))),
      h('tbody', {}, open.map((c) => h('tr', {}, h('td', {}, c.nr), h('td', {}, c.titel), h('td', { class: 'num' }, c.aantal)))))
      : h('p', {}, 'Alle controles in orde.')));
  // Watermerk: één vast element; de browser herhaalt het op elke afgedrukte pagina.
  return bevroren ? paginas : [h('div', { class: 'concept' }, 'CONCEPT'), ...paginas];
}

function opruimen() {
  document.body.classList.remove('printing');
}

export async function maakRapportage(store) {
  const p = store.get();
  const wps = p.elementen.filter((e) => e.niveau === 3);
  const vinkjes = wps.map((e) => h('label', { class: 'vink' }, h('input', { type: 'checkbox', value: e.id }), `${korteCode(p, e.code)} ${e.naam}`));
  const { bevroren } = standVoor(p, p.meta.peilperiode);
  const res = await dialog(`Rapportage periode ${p.meta.peilperiode} (PDF)`, h('div', {},
    h('p', {}, bevroren ? 'De periode is afgesloten: de rapportage toont de vastgelegde stand.' : 'De periode is nog niet afgesloten: elke pagina krijgt "CONCEPT".'),
    h('p', { class: 'muted' }, 'Kies in het afdrukvenster "Opslaan als PDF". Extra pagina per werkpakket (optioneel):'),
    h('div', { class: 'vinkjes' }, vinkjes)),
  [{ label: 'Annuleren', value: null }, { label: 'PDF maken', value: 'ok', primary: true }]);
  if (res !== 'ok') return;
  const gekozen = vinkjes.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
  drukAf(bouwRapport(p, gekozen));
}

/** Zet de pagina's in de afdrukweergave en opent het afdrukvenster (A4 liggend, "Opslaan als PDF"). */
export function drukAf(paginas) {
  let area = document.getElementById('print-area');
  if (!area) { area = h('div', { id: 'print-area' }); document.body.append(area); }
  area.replaceChildren(...paginas);
  const uitleg = 'Afdrukken is hier niet mogelijk. Open de app zelf in Edge of Chrome en kies "Opslaan als PDF" in het afdrukvenster.';
  let ingesloten = false;
  try { ingesloten = window.self !== window.top; } catch { ingesloten = true; }
  // In een ingesloten pagina negeert de browser print() vaak zonder fout: dan meteen uitleg tonen.
  if (ingesloten) toast(uitleg, 7000);
  document.body.classList.add('printing');
  try {
    if (typeof window.print !== 'function') throw new Error('geen afdrukfunctie');
    window.print(); // synchroon in Edge/Chrome: daarna is het afdrukvenster gesloten
  } catch {
    toast(uitleg, 7000);
  } finally {
    opruimen();
  }
}

export function mountRapport() {
  window.addEventListener('afterprint', opruimen);
}
