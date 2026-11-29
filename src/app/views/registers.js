// Subtab Facturen (onder Facturatie) en tabblad Wijzigingen: registers op activiteitcode (ontwerp §8.8).
import { h, whenVisible, toast, confirmDialog } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { activiteiten, korteCode, newId, periodeVan } from '../../core/model.js';
import { STATUS_WIJZIGING, SOORT_WIJZIGING } from '../../core/lijsten.js';
import { lokaleDatum } from '../../core/dates.js';
import { registreer } from '../navigatie.js';

const actKeuzes = (p) => [{ waarde: '', label: '—' }, ...activiteiten(p).map((a) => ({ waarde: a.code, label: `${korteCode(p, a.code)} ${a.naam}` }))];
const JA_NEE = [{ waarde: 'ja', label: 'Ja' }, { waarde: 'nee', label: 'Nee' }];

function mountRegister(view, store, { id, tab = id, lijst, nieuw, kolommen, uitleg, naam }) {
  const wijzig = (label, fn) => { try { store.mutate(label, fn); return true; } catch (e) { toast(e.message, 5000); return false; } };
  let tabel;
  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn sm', 'data-register': 'nieuw', onclick: () => {
      if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
      if (wijzig(`+ ${naam}`, (p) => lijst(p).push(nieuw(p)))) { tabel.kies(lijst(store.get()).length - 1, 1); tabel.wrap.focus(); }
    } }, `+ ${naam[0].toUpperCase()}${naam.slice(1)}`),
    h('button', { class: 'btn sm', 'data-register': 'verwijderen', onclick: async () => {
      if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
      const x = tabel.selectie();
      if (!x) return;
      if (await confirmDialog(`${naam[0].toUpperCase()}${naam.slice(1)} verwijderen`, 'De geselecteerde regel wordt verwijderd.', 'Verwijderen')) {
        wijzig('verwijderen', (p) => { const l = lijst(p); const i = l.findIndex((y) => y.id === x.id); if (i < 0) throw new Error('Deze regel bestaat niet meer.'); l.splice(i, 1); });
      }
    } }, '✕ Verwijderen'),
    h('span', { class: 'hint' }, uitleg));
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(toolbar, wrapper);
  tabel = mountTabel(wrapper, { store, id, rijen: () => lijst(store.get()), kolommen: () => kolommen(store.get()), leeg: `Nog geen ${naam}en.` });
  const render = whenVisible(view, () => tabel.teken());
  store.subscribe(render);
  render();
  registreer(tab, ({ factuurId, wijzigingId }) => {
    render();
    const i = lijst(store.get()).findIndex((x) => x.id === (factuurId || wijzigingId));
    if (i >= 0) { tabel.kies(i, 0); tabel.wrap.focus(); }
  });
}

export function mountFacturatie(view, store) {
  mountRegister(view, store, {
    id: 'facturatie', tab: 'facturen', naam: 'factuur', lijst: (p) => p.facturen,
    uitleg: 'Periode volgt uit de factuurdatum. Afboeking = Ja: het verschil met AFAS telt als correctie in de prognose einde werk.',
    nieuw: () => ({ id: newId(), ontvangstbon: '', werkorder: '', factuurdatum: null, omschrijving: '', activiteitCode: '', gefactureerd: 0, afasBedrag: 0, afboekingAlsCorrectie: false, opmerking: '', teControleren: false }),
    kolommen: (p) => {
      const tekst = (key, label, veld, breedte) => ({ key, label, soort: 'tekst', breedte, waarde: (f) => f[veld], zet: (f, v) => { f[veld] = v; } });
      const euro = (key, label, veld) => ({ key, label, soort: 'euro', waarde: (f) => f[veld], zet: (f, v) => { f[veld] = v ?? 0; } });
      return [
        tekst('bon', 'Ontvangstbon', 'ontvangstbon'),
        tekst('werkorder', 'Werkorder', 'werkorder'),
        { key: 'datum', label: 'Factuurdatum', soort: 'datum', waarde: (f) => f.factuurdatum, zet: (f, v) => { f.factuurdatum = v; } },
        tekst('omschrijving', 'Omschrijving', 'omschrijving', 200),
        { key: 'activiteit', label: 'Activiteit', soort: 'keuze', breedte: 280, keuzes: () => actKeuzes(p), waarde: (f) => f.activiteitCode, zet: (f, v) => { f.activiteitCode = v; } },
        euro('gefactureerd', 'Gefactureerd', 'gefactureerd'),
        euro('afas', 'AFAS', 'afasBedrag'),
        { key: 'afboeking', label: 'Afboeking als correctie', soort: 'keuze', keuzes: JA_NEE, waarde: (f) => (f.afboekingAlsCorrectie ? 'ja' : 'nee'), zet: (f, v) => { f.afboekingAlsCorrectie = v === 'ja'; } },
        { key: 'periode', label: 'Periode', soort: 'getal', waarde: (f) => periodeVan(p, f.factuurdatum) },
        { key: 'verschil', label: 'Verschil met AFAS', soort: 'euro', waarde: (f) => f.gefactureerd - f.afasBedrag },
        tekst('opmerking', 'Opmerking', 'opmerking', 220),
        { key: 'controleren', label: 'Te controleren', soort: 'keuze', keuzes: JA_NEE, waarde: (f) => (f.teControleren ? 'ja' : 'nee'), zet: (f, v) => { f.teControleren = v === 'ja'; } },
      ];
    },
  });
}

export function mountWijzigingen(view, store) {
  mountRegister(view, store, {
    id: 'wijzigingen', naam: 'wijziging', lijst: (p) => p.wijzigingen,
    uitleg: 'Wijzigingen worden niet bij de begroting opgeteld. Alles behalve "Afgewezen" telt mee in het gecorrigeerde budget.',
    nieuw: (p) => {
      const max = Math.max(0, ...p.wijzigingen.map((w) => parseInt(String(w.nr).replace(/\D/g, ''), 10) || 0));
      return { id: newId(), nr: `W-${String(max + 1).padStart(3, '0')}`, datum: lokaleDatum(), activiteitCode: '', omschrijving: '', soort: '', status: 'Pijplijn', bedrag: 0, opmerking: '' };
    },
    kolommen: (p) => [
      { key: 'nr', label: 'Nr', soort: 'tekst', waarde: (w) => w.nr, zet: (w, v) => { w.nr = v; } },
      { key: 'datum', label: 'Datum', soort: 'datum', waarde: (w) => w.datum, zet: (w, v) => { w.datum = v; } },
      { key: 'activiteit', label: 'Activiteit', soort: 'keuze', breedte: 280, keuzes: () => actKeuzes(p), waarde: (w) => w.activiteitCode, zet: (w, v) => { w.activiteitCode = v; } },
      { key: 'omschrijving', label: 'Omschrijving', soort: 'tekst', breedte: 300, waarde: (w) => w.omschrijving, zet: (w, v) => { w.omschrijving = v; } },
      { key: 'soort', label: 'Soort', soort: 'keuze', keuzes: ['', ...SOORT_WIJZIGING], waarde: (w) => w.soort, zet: (w, v) => { w.soort = v; } },
      { key: 'status', label: 'Status', soort: 'keuze', keuzes: ['', ...STATUS_WIJZIGING], waarde: (w) => w.status, zet: (w, v) => { w.status = v; } },
      { key: 'bedrag', label: 'Bedrag', soort: 'euro', waarde: (w) => w.bedrag, zet: (w, v) => { w.bedrag = v ?? 0; } },
      { key: 'opmerking', label: 'Opmerking', soort: 'tekst', breedte: 240, waarde: (w) => w.opmerking, zet: (w, v) => { w.opmerking = v; } },
    ],
  });
}
