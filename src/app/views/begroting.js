// Tabblad Begroting: boom niveau 1–5 met begrotingsregels (uren, verdeling over functies, specifiek budget) en subtotalen.
import { h, whenVisible, toast, confirmDialog } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { addBegrotingsregel, korteCode, elementById, MAX_NIVEAU_ELEMENT } from '../../core/model.js';
import { begrotingPerElement, regelBudget, regelNettoUren } from '../../core/begroting.js';
import { FASE_CODES, VAKGEBIEDEN, SPECIALISMEN } from '../../core/lijsten.js';
import { fmtEuro, fmtGetal } from '../invoer.js';

const inspring = (n) => ' '.repeat(Math.max(0, n - 1));

export function mountBegroting(view, store) {
  let alleFuncties = false;
  let perElement = new Map();
  const kop = h('div', { class: 'kop' });
  const wijzig = (label, fn) => { try { store.mutate(label, fn); return true; } catch (e) { toast(e.message, 5000); return false; } };
  let tabel;

  function rijen() {
    const p = store.get();
    const regelsPer = new Map();
    for (const r of p.begrotingsregels) {
      if (!regelsPer.has(r.activiteitId)) regelsPer.set(r.activiteitId, []);
      regelsPer.get(r.activiteitId).push(r);
    }
    const uit = [];
    for (const e of p.elementen) {
      uit.push({ soort: 'el', x: e, niveau: e.niveau });
      for (const r of regelsPer.get(e.id) || []) uit.push({ soort: 'regel', x: r, niveau: 5 });
    }
    return uit;
  }

  function nieuweRegel() {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    const p = store.get();
    const sel = tabel.selectie();
    let act = sel && (sel.soort === 'regel' ? elementById(p, sel.x.activiteitId) : sel.x);
    if (!act || act.niveau !== MAX_NIVEAU_ELEMENT) { toast('Selecteer eerst een activiteit of een begrotingsregel.'); return; }
    let nieuw;
    if (wijzig('+ begrotingsregel', (q) => { nieuw = addBegrotingsregel(q, act.id, { naam: 'Nieuwe regel' }); })) {
      const i = rijen().findIndex((r) => r.x.id === nieuw.id);
      tabel.kies(i, 1);
      tabel.wrap.focus();
    }
  }

  async function verwijder() {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    const sel = tabel.selectie();
    if (!sel || sel.soort !== 'regel') { toast('Selecteer een begrotingsregel. Werkdomeinen, werkpakketten en activiteiten verwijder je op het tabblad Scope.'); return; }
    if (await confirmDialog('Begrotingsregel verwijderen', `${korteCode(store.get(), sel.x.code)} ${sel.x.naam} verwijderen? Het nummer wordt niet opnieuw gebruikt.`, 'Verwijderen')) {
      wijzig('regel verwijderen', (q) => { q.begrotingsregels = q.begrotingsregels.filter((r) => r.id !== sel.x.id); });
    }
  }

  const isRegel = (r) => r.soort === 'regel';
  const regelVeld = (key, label, soort, veld, extra = {}) => ({
    key, label, soort, ...extra,
    waarde: (r) => (isRegel(r) ? r.x[veld] : (extra.elWaarde ? extra.elWaarde(r) : null)),
    bewerkbaar: isRegel, zet: (r, v) => { r.x[veld] = v ?? (soort === 'tekst' || soort === 'keuze' ? '' : 0); },
  });

  function kolommen() {
    const p = store.get();
    const functies = p.functies.filter((f) => alleFuncties || f.naam || f.tarief > 0);
    return [
      { key: 'code', label: 'Code', soort: 'tekst', waarde: (r) => korteCode(p, r.x.code) || r.x.code },
      { key: 'naam', label: 'Naam', soort: 'tekst', breedte: 340, tekst: (r) => inspring(r.niveau) + r.x.naam, waarde: (r) => r.x.naam,
        bewerkbaar: isRegel, zet: (r, v) => { r.x.naam = v; } },
      { key: 'budget', label: 'Budget', soort: 'berekend', tekst: (r) => fmtEuro(isRegel(r) ? regelBudget(p, r.x) : perElement.get(r.x.id)?.budget), waarde: () => null, klasse: () => 'num' },
      { key: 'netto', label: 'Netto uren', soort: 'berekend', tekst: (r) => fmtGetal(isRegel(r) ? regelNettoUren(p, r.x) : perElement.get(r.x.id)?.nettoUren, 1), waarde: () => null, klasse: () => 'num' },
      { key: 'fte', label: 'Netto FTE', soort: 'berekend', tekst: (r) => fmtGetal(isRegel(r) ? regelNettoUren(p, r.x) / 40 : perElement.get(r.x.id)?.nettoFte, 2), waarde: () => null, klasse: () => 'num' },
      regelVeld('fase', 'Fase', 'keuze', 'fase', { keuzes: ['', ...FASE_CODES], elWaarde: (r) => (r.niveau === 4 ? r.x.fase : null) }),
      regelVeld('vakgebied', 'Vakgebied', 'keuze', 'vakgebied', { keuzes: ['', ...VAKGEBIEDEN.map((v) => v.naam)], breedte: 150 }),
      regelVeld('specialisme', 'Specialisme', 'keuze', 'specialisme', { keuzes: ['', ...SPECIALISMEN.map((v) => v.naam)], breedte: 150 }),
      regelVeld('uren', 'Uren', 'getal', 'uren', { dec: 1 }),
      ...functies.map((f) => ({
        key: `f${f.id.slice(-2)}`, label: `F${f.id.slice(-2)}`, titel: `${f.id}: ${f.naam || '—'} (€ ${fmtGetal(f.tarief, 2)}/u)`, soort: 'getal', dec: 2,
        waarde: (r) => (isRegel(r) ? (r.x.fracties[f.id] ?? null) : null), bewerkbaar: isRegel,
        zet: (r, v) => { if (v) r.x.fracties[f.id] = v; else delete r.x.fracties[f.id]; },
      })),
      regelVeld('specifiek', 'Specifiek budget', 'euro', 'specifiekBudget'),
      regelVeld('toelichting', 'Toelichting', 'tekst', 'toelichting', { breedte: 240 }),
    ];
  }

  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn sm', 'data-begroting': 'regel', title: 'Nieuwe begrotingsregel onder de geselecteerde activiteit', onclick: nieuweRegel }, '+ Begrotingsregel'),
    h('button', { class: 'btn sm', 'data-begroting': 'verwijderen', onclick: verwijder }, '✕ Verwijderen'),
    h('span', { class: 'sep' }),
    h('label', { class: 'toggle' }, h('input', { type: 'checkbox', onchange: (e) => { alleFuncties = e.target.checked; render(); } }), 'Alle 15 functies tonen'),
    h('span', { class: 'hint' }, 'F01…F15: aandeel per functie (1 = alle uren, 0,2 = 20% extra). Budget = uren × Σ(aandeel × tarief) + specifiek budget.'));
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(toolbar, kop, wrapper);
  const voorPlakken = (kols) => {
    const verborgen = store.get().functies.length - kolommen().filter((k) => /^f\d\d$/.test(k.key)).length;
    const overFuncties = kols.some((k) => /^f\d\d$/.test(k.key)) && kols.some((k) => k.key === 'specifiek' || k.key === 'toelichting');
    if (!alleFuncties && verborgen > 0 && overFuncties) {
      return `Niet geplakt: ${verborgen} functiekolom(men) zijn verborgen, dus de waarden zouden in de verkeerde kolommen komen. Schakel eerst "Alle 15 functies tonen" in.`;
    }
    return null;
  };
  tabel = mountTabel(wrapper, { store, id: 'begroting', rijen, kolommen, voorPlakken, rijKlasse: (r) => `n${r.niveau}` });

  const render = whenVisible(view, () => {
    const p = store.get();
    perElement = begrotingPerElement(p);
    const t = perElement.get(p.elementen[0].id);
    kop.replaceChildren(h('span', {}, 'Totaal budget ', h('b', {}, fmtEuro(t.budget))), h('span', {}, 'Netto uren ', h('b', {}, fmtGetal(t.nettoUren, 1))),
      h('span', {}, 'Netto FTE ', h('b', {}, fmtGetal(t.nettoFte, 1))), h('span', { class: 'muted' }, `${p.begrotingsregels.length} begrotingsregels`));
    tabel.teken();
  });
  store.subscribe(render);
  render();
}
