// Subtab Productbegroting (niveau 2): indicatieve begroting per document (opsteller en controleur, factor redo).
import { h, whenVisible, toast, confirmDialog } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { productBerekening, nieuwProduct } from '../../core/producten.js';
import { activiteiten, korteCode } from '../../core/model.js';
import { FASE_CODES, VAKGEBIEDEN, SPECIALISMEN } from '../../core/lijsten.js';
import { fmtEuro, fmtGetal } from '../invoer.js';

export function mountProducten(view, store) {
  const kop = h('div', { class: 'kop' });
  const wijzig = (label, fn) => { try { store.mutate(label, fn); return true; } catch (e) { toast(e.message, 5000); return false; } };
  let tabel;
  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn sm', 'data-product': 'nieuw', onclick: () => {
      if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
      if (wijzig('+ product', (p) => p.producten.push(nieuwProduct()))) { tabel.kies(store.get().producten.length - 1, 1); tabel.wrap.focus(); }
    } }, '+ Product'),
    h('button', { class: 'btn sm', 'data-product': 'verwijderen', onclick: async () => {
      if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
      const pr = tabel.selectie();
      if (pr && await confirmDialog('Product verwijderen', `${pr.titel || 'Dit product'} verwijderen?`, 'Verwijderen')) {
        wijzig('product verwijderen', (p) => { const i = p.producten.findIndex((x) => x.id === pr.id); if (i < 0) throw new Error('Dit product bestaat niet meer.'); p.producten.splice(i, 1); });
      }
    } }, '✕ Verwijderen'),
    h('span', { class: 'hint' }, 'Uren = aantal × inzet per document × FTE. Budget = (kosten opsteller + controleur) × factor redo. Ter vergelijking met de activiteitbegroting (leidend).'));
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(toolbar, kop, wrapper);

  tabel = mountTabel(wrapper, {
    store, id: 'producten', leeg: 'Nog geen producten. Voeg ze toe met "+ Product".',
    rijen: () => store.get().producten,
    kolommen: () => {
      const p = store.get();
      const b = (pr) => productBerekening(p, pr);
      const functies = () => [{ waarde: '', label: '—' }, ...p.functies.filter((f) => f.naam).map((f) => ({ waarde: f.id, label: f.naam }))];
      const tekst = (key, label, veld, breedte) => ({ key, label, soort: 'tekst', breedte, waarde: (x) => x[veld], zet: (x, v) => { x[veld] = v; } });
      const getal = (key, label, get, set, dec = 1) => ({ key, label, soort: 'getal', dec, waarde: get, zet: (x, v) => set(x, v ?? 0) });
      const ber = (key, label, f, soort = 'getal', dec = 1) => ({ key, label, soort, dec, waarde: (x) => f(b(x)) });
      return [
        tekst('documentnummer', 'Documentnr.', 'documentnummer', 110),
        tekst('titel', 'Titel', 'titel', 300),
        { key: 'vakgebied', label: 'Vakgebied', soort: 'keuze', breedte: 150, keuzes: ['', ...VAKGEBIEDEN.map((v) => v.naam)], waarde: (x) => x.vakgebied, zet: (x, v) => { x.vakgebied = v; } },
        { key: 'specialisme', label: 'Specialisme', soort: 'keuze', breedte: 150, keuzes: ['', ...SPECIALISMEN.map((v) => v.naam)], waarde: (x) => x.specialisme, zet: (x, v) => { x.specialisme = v; } },
        { key: 'fase', label: 'Fase', soort: 'keuze', keuzes: ['', ...FASE_CODES], waarde: (x) => x.fase, zet: (x, v) => { x.fase = v; } },
        { key: 'activiteit', label: 'Activiteit', soort: 'keuze', breedte: 220,
          keuzes: () => [{ waarde: '', label: '—' }, ...activiteiten(p).map((a) => ({ waarde: a.id, label: `${korteCode(p, a.code)} ${a.naam}` }))],
          waarde: (x) => x.activiteitId || '', zet: (x, v) => { x.activiteitId = v || null; } },
        getal('aantal', 'Aantal', (x) => x.aantal, (x, v) => { x.aantal = v; }, 0),
        getal('inzet', 'Inzet/doc (u)', (x) => x.inzet, (x, v) => { x.inzet = v; }),
        { key: 'functieOpsteller', label: 'Functie opsteller', soort: 'keuze', breedte: 170, keuzes: functies, waarde: (x) => x.opsteller.functieId, zet: (x, v) => { x.opsteller.functieId = v; } },
        getal('fteOpsteller', 'FTE opst.', (x) => x.opsteller.fte, (x, v) => { x.opsteller.fte = v; }, 2),
        ber('urenOpsteller', 'Uren opst.', (r) => r.urenOpsteller),
        ber('kostenOpsteller', 'Kosten opst.', (r) => r.kostenOpsteller, 'euro'),
        { key: 'functieControleur', label: 'Functie controleur', soort: 'keuze', breedte: 170, keuzes: functies, waarde: (x) => x.controleur.functieId, zet: (x, v) => { x.controleur.functieId = v; } },
        getal('fteControleur', 'FTE contr.', (x) => x.controleur.fte, (x, v) => { x.controleur.fte = v; }, 2),
        ber('urenControleur', 'Uren contr.', (r) => r.urenControleur),
        ber('kostenControleur', 'Kosten contr.', (r) => r.kostenControleur, 'euro'),
        ber('kostenProductie', 'Kosten productie', (r) => r.kostenProductie, 'euro'),
        getal('factorRedo', 'Factor redo', (x) => x.factorRedo || null, (x, v) => { x.factorRedo = v; }, 2),
        ber('budget', 'Budget', (r) => r.budget, 'euro'),
      ];
    },
  });

  const render = whenVisible(view, () => {
    const p = store.get();
    const t = p.producten.reduce((a, pr) => { const x = productBerekening(p, pr); return { uren: a.uren + x.uren, budget: a.budget + x.budget }; }, { uren: 0, budget: 0 });
    kop.replaceChildren(h('span', {}, h('b', {}, `${p.producten.length} producten`)), h('span', {}, 'uren ', h('b', {}, fmtGetal(t.uren, 1))),
      h('span', {}, 'productbudget ', h('b', {}, fmtEuro(t.budget))));
    tabel.teken();
  });
  store.subscribe(render);
  render();
}
