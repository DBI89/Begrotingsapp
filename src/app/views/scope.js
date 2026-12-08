// Tabblad Scope: de boom project – werkdomein – werkpakket – activiteit (niveau 1–4), exporteren en bijwerken uit een scopebestand.
import { lokaleDatum } from '../../core/dates.js';
import { h, whenVisible, toast, dialog, confirmDialog } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { addElement, removeElement, korteCode, elementById, regelsVan } from '../../core/model.js';
import { exporteerScope, importeerScope } from '../../core/scope.js';
import { FASE_CODES, NIVEAUS } from '../../core/lijsten.js';
import { gekoppeldeUren } from '../../core/uren.js';
import { download, pickFileFallback, inPortaal } from '../fileIO.js';
import { registreer, toonTab } from '../navigatie.js';

const vandaag = () => lokaleDatum();
const inspring = (e) => ' '.repeat(Math.max(0, e.niveau - 1));

export function mountScope(view, store) {
  const banner = h('div', { class: 'banner-info', hidden: true });
  const knop = (k, label, titel, fn) => h('button', { class: 'btn sm', 'data-scope': k, title: titel, onclick: fn }, label);
  const vast = () => !!store.get().scopeBron;
  const wijzig = (label, fn) => { try { store.mutate(label, fn); return true; } catch (e) { toast(e.message, 5000); return false; } };
  let tabel;

  function voegToe(niveau) {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    if (vast()) { toast('De scope komt uit een gekoppeld scopebestand en is hier alleen-lezen.'); return; }
    const p = store.get();
    let ouder = tabel.selectie() || p.elementen[0];
    while (ouder && ouder.niveau >= niveau) ouder = elementById(p, ouder.ouderId);
    if (!ouder || ouder.niveau !== niveau - 1) { toast(`Selecteer eerst een ${NIVEAUS[niveau - 1].toLowerCase()}.`); return; }
    let nieuw;
    if (wijzig(`+ ${NIVEAUS[niveau]}`, (q) => { nieuw = addElement(q, ouder.id, { naam: `Nieuw ${NIVEAUS[niveau].toLowerCase()}` }); })) {
      const i = store.get().elementen.findIndex((e) => e.id === nieuw.id);
      tabel.kies(i, 0);
      tabel.wrap.focus();
    }
  }

  async function verwijder() {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    if (vast()) { toast('De scope komt uit een gekoppeld scopebestand en is hier alleen-lezen.'); return; }
    const p = store.get();
    const el = tabel.selectie();
    if (!el || el.niveau === 1) { toast('Selecteer een werkdomein, werkpakket of activiteit.'); return; }
    const ids = new Set([el.id]);
    for (const e of p.elementen) if (ids.has(e.ouderId)) ids.add(e.id);
    const regels = [...ids].reduce((s, id) => s + regelsVan(p, id).length, 0);
    const uren = gekoppeldeUren(p).filter((r) => ids.has(r.activiteitId)).length;
    const ok = await confirmDialog(`${korteCode(p, el.code)} ${el.naam} verwijderen`,
      `Dit verwijdert ${ids.size} element(en) met ${regels} begrotingsregel(s) en de voortgang. ${uren ? `${uren} urenregels raken hun koppeling kwijt. ` : ''}Het nummer wordt niet opnieuw gebruikt.`, 'Verwijderen');
    if (ok) wijzig('verwijderen', (q) => removeElement(q, el.id));
  }

  function exporteer() {
    const p = store.get();
    download(`${p.meta.projectnummer}.scope.json`, `${JSON.stringify(exporteerScope(p, vandaag()), null, 2)}\n`);
  }

  async function bijwerken() {
    if (inPortaal()) { toast('De scope komt uit het Projectportaal en wordt daar gewijzigd.'); return; }
    const f = await pickFileFallback('.json');
    if (!f) return;
    try {
      const scope = JSON.parse(await f.text());
      let r;
      if (!wijzig('scope bijwerken', (q) => { r = importeerScope(q, scope, { bestandsnaam: f.name, datum: vandaag() }); })) return;
      await dialog('Scope bijgewerkt', h('div', {},
        h('p', {}, `${r.toegevoegd} toegevoegd, ${r.bijgewerkt} bijgewerkt. De scope is nu gekoppeld aan ${f.name} en hier alleen-lezen.`),
        r.verdwenen.length ? h('p', {}, `Niet meer in het scopebestand (blijven staan, zie Controles): ${r.verdwenen.map((c) => korteCode(store.get(), c)).join(', ')}.`) : null));
    } catch (e) {
      await dialog('Bijwerken mislukt', h('p', {}, e instanceof SyntaxError ? 'Dit is geen scopebestand.' : e.message));
    }
  }

  const toolbar = h('div', { class: 'toolbar' },
    h('button', { class: 'btn sm', id: 'scope-terug', title: 'Terug naar Project', onclick: () => toonTab('project') }, '← Project'),
    h('span', { class: 'sep' }),
    knop('werkdomein', '+ Werkdomein', 'Nieuw werkdomein onder het project', () => voegToe(2)),
    knop('werkpakket', '+ Werkpakket', 'Nieuw werkpakket onder het geselecteerde werkdomein', () => voegToe(3)),
    knop('activiteit', '+ Activiteit', 'Nieuwe activiteit onder het geselecteerde werkpakket', () => voegToe(4)),
    knop('verwijderen', '✕ Verwijderen', 'Geselecteerd element met alles eronder verwijderen', verwijder),
    h('span', { class: 'sep' }),
    knop('exporteren', 'Scope exporteren', 'Scopebestand downloaden voor de Planningsapp', exporteer),
    knop('bijwerken', 'Scope bijwerken uit bestand…', 'Scope inlezen uit een scopebestand (scopelijst); daarna alleen-lezen', bijwerken),
    h('span', { class: 'hint' }, 'Nieuwe elementen komen als laatste onder hun bovenliggende element; codes verschuiven nooit.'));
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(toolbar, banner, wrapper);

  const magWijzigen = () => !vast();
  tabel = mountTabel(wrapper, {
    store, id: 'scope',
    rijen: () => store.get().elementen,
    rijKlasse: (e) => `n${e.niveau}`,
    kolommen: () => [
      { key: 'code', label: 'Code', soort: 'tekst', waarde: (e) => korteCode(store.get(), e.code) || e.code },
      { key: 'naam', label: 'Naam', soort: 'tekst', breedte: 420, tekst: (e) => inspring(e) + e.naam, waarde: (e) => e.naam,
        bewerkbaar: (e) => magWijzigen() && e.niveau > 1, zet: (e, v) => { e.naam = v; } },
      { key: 'niveau', label: 'Niveau', soort: 'tekst', waarde: (e) => NIVEAUS[e.niveau] },
      { key: 'fase', label: 'Fase', soort: 'keuze', keuzes: ['', ...FASE_CODES], waarde: (e) => (e.niveau === 4 ? e.fase : null),
        bewerkbaar: (e) => magWijzigen() && e.niveau === 4, zet: (e, v) => { e.fase = v; } },
      { key: 'afas', label: 'AFAS-activiteit', soort: 'tekst', breedte: 160, waarde: (e) => (e.niveau === 4 ? e.afasActiviteit : null),
        bewerkbaar: (e) => magWijzigen() && e.niveau === 4, zet: (e, v) => { e.afasActiviteit = v; } },
    ],
  });

  const render = whenVisible(view, () => {
    const sb = store.get().scopeBron;
    banner.hidden = !sb;
    // In het Projectportaal is de scope van het portaal; bijwerken uit een eigen scopebestand kan dan niet.
    const bijwerkKnop = toolbar.querySelector('[data-scope=bijwerken]');
    bijwerkKnop.hidden = inPortaal();
    bijwerkKnop.style.display = inPortaal() ? 'none' : '';
    if (sb && inPortaal()) banner.textContent = `Scope komt uit het Projectportaal (gekoppeld op ${sb.gekoppeldOp}). Werkdomeinen, werkpakketten en activiteiten wijzigen gaat via het portaal.`;
    else banner.textContent = sb ? `Scope komt uit ${sb.bestandsnaam} (gekoppeld op ${sb.gekoppeldOp}). Wijzigen gaat via de scopelijst; gebruik "Scope bijwerken uit bestand…".` : '';
    tabel.teken();
  });
  store.subscribe(render);
  render();
  registreer('scope', ({ activiteitId, elementId }) => {
    render();
    const i = store.get().elementen.findIndex((e) => e.id === (activiteitId || elementId));
    if (i >= 0) { tabel.kies(i, 1); tabel.wrap.focus(); }
  });
}
