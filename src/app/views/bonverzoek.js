// Subtab Bonverzoek onder Facturatie (niveau 2): per periode de geschreven uren en kosten per activiteit en soort uren,
// met de specificatie van alle urenregels (Telt mee = 1), op scherm en als PDF (ontwerp §7.6; werkboekbladen
// Bonverzoek en Bonverzoek - specificatie).
import { h, whenVisible, fmtDate, dialog } from '../ui.js';
import { bonverzoek } from '../../core/bonverzoek.js';
import { activiteiten, elementById, korteCode, periodes } from '../../core/model.js';
import { SOORT_UREN, SOORT_ONBEKEND } from '../../core/lijsten.js';
import { lokaleDatum } from '../../core/dates.js';
import { fmtGetal } from '../invoer.js';
import { userName } from '../fileIO.js';
import { drukAf } from '../rapport.js';

const uren = (n) => (n ? fmtGetal(n, Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2) : '');
const euro = (n) => (n ? `€ ${fmtGetal(n, 2)}` : '');
const KORT = { Regulier: 'Regulier', Issue: 'Issue', 'Wijziging intern': 'Wijz. intern', 'Wijziging extern': 'Wijz. extern', [SOORT_ONBEKEND]: 'Onbekend' };

/** Unieke AFAS-activiteiten in documentvolgorde (voor de keuze "alle of één"). */
function afasKeuzes(p) {
  const gezien = new Map();
  for (const a of activiteiten(p)) {
    const k = String(a.afasActiviteit || '').trim();
    if (k && !gezien.has(k.toLowerCase())) gezien.set(k.toLowerCase(), k);
  }
  return [...gezien.values()];
}

/** Tabellen van het bonverzoek; kopRij (optioneel) zet een afdrukkop als eerste rij van elke tabelkop. */
export function renderBonverzoek(p, bon, { alleenMetUren = false, kopRij = null, toelichting = true, omschrijving = true } = {}) {
  const soorten = [...SOORT_UREN, ...(bon.activiteiten.some((r) => r.uren[SOORT_ONBEKEND]) ? [SOORT_ONBEKEND] : [])];
  const rijen = bon.activiteiten.filter((r) => !alleenMetUren || r.totaalUren || r.totaalKosten);
  const ncol = 5 + soorten.length;
  const body = [];
  let wp = null;
  for (const r of rijen) {
    const ouder = elementById(p, elementById(p, r.activiteitId)?.ouderId);
    if (ouder && ouder.id !== wp) {
      wp = ouder.id;
      body.push(h('tr', { class: 'groep' }, h('td', { class: 'mono' }, korteCode(p, ouder.code)), h('td', { colspan: ncol - 1 }, ouder.naam)));
    }
    body.push(h('tr', { 'data-code': korteCode(p, r.code) },
      h('td', { class: 'mono' }, korteCode(p, r.code)), h('td', {}, r.naam), h('td', {}, r.afasActiviteit || ''),
      soorten.map((s) => h('td', { class: 'num', 'data-k': s }, uren(r.uren[s]))),
      h('td', { class: 'num', 'data-k': 'uren' }, uren(r.totaalUren)), h('td', { class: 'num', 'data-k': 'kosten' }, euro(r.totaalKosten))));
  }
  const som = (fn) => bon.activiteiten.reduce((s, r) => s + fn(r), 0);
  body.push(h('tr', { class: 'totaal', 'data-code': 'totaal' }, h('td', {}), h('td', {}, 'Totaal'), h('td', {}),
    soorten.map((s) => h('td', { class: 'num', 'data-k': s }, uren(som((r) => r.uren[s])))),
    h('td', { class: 'num', 'data-k': 'uren' }, uren(som((r) => r.totaalUren))), h('td', { class: 'num', 'data-k': 'kosten' }, euro(som((r) => r.totaalKosten)))));
  const overzicht = h('table', { class: 'tb bon geen-sticky', id: 'bon-overzicht' },
    h('thead', {}, kopRij ? kopRij('Bonverzoek', ncol) : null, h('tr', {}, h('th', {}, 'Code'), h('th', {}, 'Activiteit'), h('th', {}, 'AFAS-activiteit'),
      soorten.map((s) => h('th', { class: 'num', title: `${s} (uren)` }, KORT[s])), h('th', { class: 'num' }, 'Totaal uren'), h('th', { class: 'num' }, 'Totaal kosten'))),
    h('tbody', {}, body));

  const spec = bon.specificatie;
  // Toelichting en omschrijving zijn optioneel (bijv. om interne opmerkingen niet mee te sturen).
  const tekstKop = ['Nr', 'Datum', 'Naam', 'AFAS-activiteit', 'Code', 'Soort uren', ...(toelichting ? ['Toelichting'] : []), ...(omschrijving ? ['Omschrijving'] : [])];
  const nSpec = tekstKop.length + 2;
  const specificatie = h('table', { class: 'tb bon-spec geen-sticky', id: 'bon-specificatie' },
    h('thead', {}, kopRij ? kopRij('Bonverzoek – specificatie van de uren', nSpec) : null,
      h('tr', {}, tekstKop.map((t) => h('th', {}, t)),
        h('th', { class: 'num' }, 'Uren'), h('th', { class: 'num' }, 'Bedrag'))),
    h('tbody', {}, spec.length ? spec.map((r, i) => h('tr', {},
      h('td', { class: 'num' }, i + 1), h('td', {}, fmtDate(r.datum)), h('td', {}, r.naam), h('td', {}, r.werkpakket), h('td', { class: 'mono' }, korteCode(p, r.activiteitCode)),
      h('td', { class: r.soort === SOORT_ONBEKEND ? 'buiten' : '' }, r.soort), toelichting ? h('td', { class: 'wrap', 'data-k': 'toelichting' }, r.toelichting || '') : null, omschrijving ? h('td', { class: 'wrap', 'data-k': 'omschrijving' }, r.omschrijving || '') : null,
      h('td', { class: 'num' }, uren(r.uren)), h('td', { class: 'num' }, euro(r.verkoopBV))))
      : h('tr', {}, h('td', { colspan: nSpec, class: 'muted' }, 'Geen meetellende urenregels in deze periode.')),
    spec.length ? h('tr', { class: 'totaal' }, h('td', {}), h('td', { colspan: nSpec - 3 }, `Totaal (${spec.length} regels)`),
      h('td', { class: 'num', 'data-k': 'uren' }, uren(spec.reduce((s, r) => s + r.uren, 0))), h('td', { class: 'num', 'data-k': 'kosten' }, euro(spec.reduce((s, r) => s + r.verkoopBV, 0)))) : null));
  return { overzicht, specificatie };
}

function printKop(p, bon, titel) {
  const k = bon.kop;
  return h('div', { class: 'print-kop' },
    h('div', {}, h('b', {}, `${p.meta.naam} · ${p.meta.projectnummer}`), h('span', {}, titel)),
    h('div', { class: 'r' }, `${p.meta.opdrachtgever ? `${p.meta.opdrachtgever} · ` : ''}Periode ${k.periode} (${fmtDate(k.start)} t/m ${fmtDate(k.einde)})`
      + (k.afasActiviteit ? ` · AFAS-activiteit ${k.afasActiviteit}` : '')));
}

export function bouwBonverzoekPdf(p, bon, { door, datum, ...weergave }) {
  const kopRij = (titel, n) => h('tr', { class: 'kop-rij' }, h('th', { colspan: n }, printKop(p, bon, titel)));
  const { overzicht, specificatie } = renderBonverzoek(p, bon, { ...weergave, kopRij });
  const aantal = bon.specificatie.length;
  const ondertekening = h('table', { class: 'bon-onder' }, h('tbody', {},
    h('tr', {}, h('th', {}, 'Omschrijving'), h('td', {}, p.meta.omschrijving || '')),
    h('tr', {}, h('th', {}, 'Aantal urenregels'), h('td', {}, String(aantal))),
    h('tr', {}, h('th', {}, 'Opgesteld door'), h('td', {}, door || '')),
    h('tr', {}, h('th', {}, 'Datum'), h('td', {}, fmtDate(datum))),
    h('tr', {}, h('th', {}, 'Akkoord opdrachtgever'), h('td', { class: 'handtekening' }, ''))));
  return [
    h('section', { class: 'print-page' }, h('div', { class: 'print-inhoud' }, overzicht, ondertekening)),
    h('section', { class: 'print-page' }, h('div', { class: 'print-inhoud' }, specificatie)),
  ];
}

export function mountBonverzoek(view, store) {
  let periode = null; // null = volg de peilperiode
  let afas = '';
  let alleenMetUren = true;
  const toon = { toelichting: true, omschrijving: true };
  const toonVink = (k, label) => h('label', { class: 'toggle' }, h('input', { type: 'checkbox', id: `bon-${k}`, checked: true, onchange: (e) => { toon[k] = e.target.checked; render(); } }), ` ${label}`);
  const selPeriode = h('select', { id: 'bon-periode', onchange: (e) => { periode = Number(e.target.value); render(); } });
  const selAfas = h('select', { id: 'bon-afas', onchange: (e) => { afas = e.target.value; render(); } });
  const vink = h('input', { type: 'checkbox', id: 'bon-alleen', checked: true, onchange: (e) => { alleenMetUren = e.target.checked; render(); } });
  const pdfKnop = h('button', { class: 'btn sm', id: 'bon-pdf', onclick: () => maakPdf() }, 'PDF maken…');
  view.append(h('div', { class: 'toolbar' },
    h('label', { class: 'toggle' }, 'Periode ', selPeriode),
    h('label', { class: 'toggle' }, 'AFAS-activiteit ', selAfas),
    h('label', { class: 'toggle' }, vink, ' Alleen activiteiten met uren'),
    h('span', { class: 'sep' }), h('span', { class: 'muted' }, 'Specificatie:'), toonVink('toelichting', 'Toelichting'), toonVink('omschrijving', 'Omschrijving'),
    h('span', { class: 'sep' }), pdfKnop));
  const samenvatting = h('div', { class: 'bon-kop', id: 'bon-kop' });
  const deel1 = h('div', { class: 'tabel-wrap bon-wrap' });
  const deel2 = h('div', { class: 'tabel-wrap bon-wrap' });
  view.append(h('div', { class: 'pad', style: { maxWidth: 'none', display: 'flex', flexDirection: 'column', gap: '12px', overflow: 'auto' } },
    h('p', { class: 'muted' }, 'Overzicht per activiteit en soort uren van alle urenregels in de gekozen periode met Telt mee = 1 (geaccordeerd en gereed). Daaronder de specificatie, gesorteerd op activiteit, soort uren en datum.'),
    samenvatting, h('h3', {}, 'Overzicht per activiteit'), deel1, h('h3', {}, 'Specificatie van de uren'), deel2));

  const huidig = (p) => bonverzoek(p, periode ?? p.meta.peilperiode, afas || null);
  const render = whenVisible(view, () => {
    const p = store.get();
    const nr = periode ?? p.meta.peilperiode;
    selPeriode.replaceChildren(...periodes(p).map((x) => h('option', { value: x.nr, selected: x.nr === nr }, `Periode ${x.nr} · ${fmtDate(x.start)} t/m ${fmtDate(x.einde)}`)));
    const keuzes = afasKeuzes(p);
    if (afas && !keuzes.includes(afas)) afas = '';
    selAfas.replaceChildren(h('option', { value: '' }, 'Alle'), ...keuzes.map((k) => h('option', { value: k, selected: k === afas }, k)));
    const bon = huidig(p);
    const totU = bon.specificatie.reduce((s, r) => s + r.uren, 0);
    const totK = bon.specificatie.reduce((s, r) => s + r.verkoopBV, 0);
    const kv = (k, v, attr = {}) => h('div', {}, h('span', {}, k), h('b', attr, v));
    samenvatting.replaceChildren(
      kv('Project', `${p.meta.naam} · ${p.meta.projectnummer}`), kv('Periode', `${nr} (${fmtDate(bon.kop.start)} t/m ${fmtDate(bon.kop.einde)})`),
      kv('Urenregels', String(bon.specificatie.length), { 'data-k': 'regels' }), kv('Uren', uren(totU) || '0', { 'data-k': 'uren' }), kv('Kosten', euro(totK) || '€ 0', { 'data-k': 'kosten' }));
    const { overzicht, specificatie } = renderBonverzoek(p, bon, { alleenMetUren, ...toon });
    deel1.replaceChildren(overzicht);
    deel2.replaceChildren(specificatie);
  });

  async function maakPdf() {
    const p = store.get();
    const bon = huidig(p);
    const door = h('input', { name: 'door', value: await userName() });
    const datum = h('input', { name: 'datum', type: 'date', value: lokaleDatum() });
    const res = await dialog(`Bonverzoek periode ${bon.kop.periode} (PDF)`, h('div', {},
      h('label', {}, 'Opgesteld door', door), h('label', {}, 'Datum', datum),
      h('p', { class: 'muted' }, `${bon.specificatie.length} urenregels${bon.kop.afasActiviteit ? ` voor ${bon.kop.afasActiviteit}` : ''}. Kies in het afdrukvenster "Opslaan als PDF".`)),
    [{ label: 'Annuleren', value: null }, { label: 'PDF maken', value: 'ok', primary: true }]);
    if (res !== 'ok') return;
    drukAf(bouwBonverzoekPdf(p, bon, { door: door.value.trim(), datum: datum.value || lokaleDatum(), alleenMetUren, ...toon }));
  }

  store.subscribe(render);
  render();
}
