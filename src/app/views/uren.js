// Tabblad Uren (AFAS): export inlezen (vervangt de vorige), koppelresultaat, filters en soort uren aanvullen (ontwerp §8.4, §10.2).
import { lokaleDatum } from '../../core/dates.js';
import * as XLSX from 'xlsx';
import { h, whenVisible, toast, dialog } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { gekoppeldeUren, vervangUren, zetAanvulling } from '../../core/uren.js';
import { leesAfasBestand } from '../../import/afas.js';
import { korteCode, elementById, periodes } from '../../core/model.js';
import { SOORT_UREN, SOORT_ONBEKEND } from '../../core/lijsten.js';
import { fmtEuro, fmtGetal } from '../invoer.js';
import { pickFileFallback } from '../fileIO.js';
import { registreer } from '../navigatie.js';

const vandaag = () => lokaleDatum();
const FILTERS = [
  ['alle', 'Alle regels', () => true],
  ['los', 'Niet gekoppeld', (r) => !r.activiteitId],
  ['buiten', 'Buiten periodetabel', (r) => r.periode === null],
  ['nietmee', 'Telt niet mee', (r) => !r.teltMee],
  ['zonder', 'Zonder soort uren', (r) => r.soort === SOORT_ONBEKEND],
];

export function mountUren(view, store) {
  let filter = 'alle', periode = '';
  let alle = [];
  const kop = h('div', { class: 'kop' });
  const filterSel = h('select', { id: 'uren-filter', onchange: (e) => { filter = e.target.value; render(); } },
    FILTERS.map(([v, l]) => h('option', { value: v }, l)));
  const periodeSel = h('select', { id: 'uren-periode', onchange: (e) => { periode = e.target.value; render(); } });

  async function inlezen() {
    const f = await pickFileFallback('.csv,.txt,.xlsx,.xls');
    if (!f) return;
    try {
      const { regels, waarschuwingen } = leesAfasBestand(XLSX, new Uint8Array(await f.arrayBuffer()), f.name);
      if (!regels.length) { await dialog('Geen urenregels', h('p', {}, 'In dit bestand staan geen urenregels. Is het de AFAS-urenexport?')); return; }
      store.mutate('AFAS-import', (p) => vervangUren(p, regels, f.name, vandaag()));
      const g = gekoppeldeUren(store.get());
      const los = g.filter((r) => !r.activiteitId);
      await dialog('AFAS-export ingelezen', h('div', {},
        h('p', {}, `${g.length} regels uit ${f.name}; de vorige import is vervangen. Soort uren en toelichtingen die je eerder aanvulde, blijven bewaard.`),
        h('ul', {},
          h('li', {}, `Gekoppeld aan een activiteit: ${g.length - los.length}`),
          h('li', {}, `Niet gekoppeld: ${los.length} (${fmtEuro(los.reduce((s, r) => s + r.verkoopBV, 0))})`),
          h('li', {}, `Buiten de periodetabel: ${g.filter((r) => r.periode === null).length}`),
          h('li', {}, `Telt niet mee (niet geaccordeerd of niet gereed): ${g.filter((r) => !r.teltMee).length}`),
          h('li', {}, `Zonder soort uren: ${g.filter((r) => r.soort === SOORT_ONBEKEND).length}`)),
        waarschuwingen.length ? h('pre', {}, waarschuwingen.slice(0, 50).join('\n') + (waarschuwingen.length > 50 ? `\n… en ${waarschuwingen.length - 50} meer` : '')) : null));
    } catch (e) {
      await dialog('Inlezen mislukt', h('p', {}, e.message));
    }
  }

  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn sm primary', 'data-uren': 'inlezen', onclick: inlezen }, 'AFAS-export inlezen…'),
    h('span', { class: 'sep' }), 'Filter ', filterSel, periodeSel,
    h('span', { class: 'hint' }, 'Een nieuwe export vervangt de vorige. Soort uren is aan te vullen tot AFAS het veld levert.'));
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(toolbar, kop, wrapper);

  const tabel = mountTabel(wrapper, {
    store, id: 'uren', leeg: 'Geen urenregels. Lees de AFAS-export in.',
    rijen: () => {
      const f = FILTERS.find((x) => x[0] === filter)[2];
      return alle.filter((r) => f(r) && (!periode || r.periode === +periode));
    },
    rijKlasse: (r) => (!r.activiteitId || r.periode === null ? 'conflict' : ''),
    kolommen: () => {
      const p = store.get();
      const act = (r) => { const a = r.activiteitId && elementById(p, r.activiteitId); return a ? `${korteCode(p, a.code)} ${a.naam}` : '— niet gekoppeld'; };
      const aanvulling = (r) => p.urenAanvullingen[r.sleutel] || {};
      return [
        { key: 'datum', label: 'Datum', soort: 'datum', waarde: (r) => r.datum },
        { key: 'naam', label: 'Naam', soort: 'tekst', breedte: 150, waarde: (r) => r.naam },
        { key: 'afas', label: 'AFAS-activiteit', soort: 'tekst', waarde: (r) => r.werkpakket },
        { key: 'activiteit', label: 'Activiteit', soort: 'tekst', breedte: 260, waarde: act },
        { key: 'periode', label: 'Periode', soort: 'getal', waarde: (r) => r.periode },
        { key: 'omschrijving', label: 'Omschrijving', soort: 'tekst', breedte: 160, waarde: (r) => r.omschrijving },
        { key: 'uren', label: 'Uren', soort: 'getal', dec: 2, waarde: (r) => r.uren },
        { key: 'bedrag', label: 'Verkoop BV', soort: 'euro', waarde: (r) => r.verkoopBV },
        { key: 'telt', label: 'Telt mee', soort: 'tekst', waarde: (r) => (r.teltMee ? 'ja' : 'nee') },
        { key: 'soort', label: 'Soort uren', soort: 'keuze', keuzes: ['', ...SOORT_UREN], breedte: 130,
          tekst: (r) => (r.soort === SOORT_ONBEKEND ? '—' : r.soort), waarde: (r) => (r.soort === SOORT_ONBEKEND ? '' : r.soort),
          zet: (r, v, q) => zetAanvulling(q, r.sleutel, { soortUren: v, toelichting: aanvulling(r).toelichting }) },
        { key: 'toelichting', label: 'Toelichting', soort: 'tekst', breedte: 220, waarde: (r) => r.toelichting,
          zet: (r, v, q) => zetAanvulling(q, r.sleutel, { soortUren: aanvulling(r).soortUren || '', toelichting: v }) },
      ];
    },
  });

  const render = whenVisible(view, () => {
    const p = store.get();
    alle = gekoppeldeUren(p);
    const huidig = periodeSel.value;
    periodeSel.replaceChildren(h('option', { value: '' }, 'Alle periodes'), periodes(p).map((x) => h('option', { value: x.nr, selected: String(x.nr) === huidig }, `Periode ${x.nr}`)));
    const los = alle.filter((r) => !r.activiteitId);
    const tel = (f) => alle.filter(f).length;
    kop.replaceChildren(
      h('span', {}, h('b', {}, `${fmtGetal(alle.length)} regels`)),
      h('span', {}, 'gekoppeld ', h('b', {}, fmtGetal(alle.length - los.length))),
      h('span', {}, 'niet gekoppeld ', h('b', {}, `${los.length} (${fmtEuro(los.reduce((s, r) => s + r.verkoopBV, 0))})`)),
      h('span', {}, 'buiten periodetabel ', h('b', {}, tel((r) => r.periode === null))),
      h('span', {}, 'telt niet mee ', h('b', {}, tel((r) => !r.teltMee))),
      h('span', {}, 'zonder soort ', h('b', {}, tel((r) => r.soort === SOORT_ONBEKEND))),
      h('span', { class: 'muted' }, p.uren ? `bestand: ${p.uren.bestandsnaam}${p.uren.geimporteerdOp ? ` (${p.uren.geimporteerdOp})` : ''}` : 'nog geen export ingelezen'));
    tabel.teken();
  });
  store.subscribe(render);
  render();
  registreer('uren', ({ sleutel }) => {
    filter = 'alle'; periode = '';
    filterSel.value = 'alle'; periodeSel.value = '';
    render();
    const i = alle.findIndex((r) => r.sleutel === sleutel);
    if (i >= 0) { tabel.kies(i, 0); tabel.wrap.focus(); }
  });
}
