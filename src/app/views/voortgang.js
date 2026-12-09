// Tabblad Voortgang invoeren: per activiteit de planning, % gereed per periode (van links naar rechts) en de verantwoording.
import { h, whenVisible, toast } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { korteCode, elementById, periodes, MAX_NIVEAU_ELEMENT } from '../../core/model.js';
import { procentTot } from '../../core/voortgang.js';
import { planningDatum, voorspeldeVoortgang } from '../../core/planning.js';
import { fmtProcent } from '../invoer.js';
import { registreer } from '../navigatie.js';
import { plaatsFilterBalk, zichtbareElementen, bijFilterWijziging } from '../portaalFilter.js';

export function mountVoortgang(view, store) {
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(h('div', { class: 'toolbar' }, h('span', { class: 'hint', style: { marginLeft: 0 } },
    'Vul % gereed in bij de periode; een lege periode neemt de laatst ingevulde waarde over (grijs). Afgesloten periodes zijn vergrendeld.')), wrapper);
  plaatsFilterBalk(view, wrapper);
  let eersteKeer = true;

  const rijen = () => {
    const p = store.get();
    const uit = [];
    const zichtbaar = zichtbareElementen(p); // filter uit het Projectportaal
    let wp = null;
    for (const e of p.elementen) {
      if (e.niveau !== MAX_NIVEAU_ELEMENT || (zichtbaar && !zichtbaar.has(e.id))) continue;
      const ouder = elementById(p, e.ouderId);
      if (ouder !== wp) { wp = ouder; uit.push({ groep: true, x: ouder }); }
      uit.push({ groep: false, x: e });
    }
    return uit;
  };

  function v(q, rij) {
    if (!q.voortgang[rij.x.id]) q.voortgang[rij.x.id] = { procent: {} };
    return q.voortgang[rij.x.id];
  }
  const lees = (rij) => store.get().voortgang[rij.x.id] || {};

  function kolommen() {
    const p = store.get();
    const dicht = new Set(p.periodestanden.map((s) => s.nr));
    const act = (r) => !r.groep;
    const datum = (key, label, veld, uitPlanning) => ({
      key, label, soort: 'datum', waarde: (r) => (r.groep ? null : lees(r)[veld] ?? null),
      bewerkbaar: (r) => act(r) && !(uitPlanning && planningDatum(p, r.x)),
      klasse: (r) => (uitPlanning && !r.groep && planningDatum(p, r.x) ? 'ro' : ''),
      zet: (r, w, q) => { v(q, r)[veld] = w; },
    });
    const tekst = (key, label, veld, breedte) => ({
      key, label, soort: 'tekst', breedte, waarde: (r) => (r.groep ? null : lees(r)[veld] ?? ''), bewerkbaar: act,
      zet: (r, w, q) => { v(q, r)[veld] = w; },
    });
    return [
      { key: 'code', label: 'Code', soort: 'tekst', waarde: (r) => korteCode(p, r.x.code) },
      { key: 'naam', label: 'Activiteit', soort: 'tekst', breedte: 300, waarde: (r) => r.x.naam },
      { key: 'fase', label: 'Fase', soort: 'tekst', waarde: (r) => (r.groep ? '' : r.x.fase) },
      datum('sg', 'Start gepland', 'startGepland', true),
      datum('eg', 'Eind gepland', 'eindGepland', true),
      datum('sw', 'Werkelijke start', 'startWerkelijk', false),
      datum('ev', 'Verwacht einde', 'eindVerwacht', false),
      { key: 'plan', label: '% volgens planning', titel: 'Gewogen gemiddelde % gereed van de taken in de gekoppelde planning (laatste voortgangsronde vóór de peildatum, ook als die ronde nog niet is afgesloten). Alleen ter informatie. Leeg na koppelen in een oudere versie: gebruik "Planning bijwerken…" op het tabblad Project.',
        soort: 'procent', waarde: (r) => (r.groep ? null : voorspeldeVoortgang(p, r.x, p.meta.peilperiode)) },
      ...periodes(p).map(({ nr }) => ({
        key: `p${nr}`, label: `P${nr}`, titel: `Periode ${nr}${dicht.has(nr) ? ' (afgesloten)' : ''}`, soort: 'procent',
        waarde: (r) => (r.groep ? null : lees(r).procent?.[nr] ?? null),
        tekst: (r) => {
          if (r.groep) return '';
          const eigen = lees(r).procent?.[nr];
          return fmtProcent(typeof eigen === 'number' ? eigen : procentTot(p, r.x.id, nr));
        },
        klasse: (r) => [!r.groep && typeof lees(r).procent?.[nr] !== 'number' ? 'vul' : '', nr === p.meta.peilperiode ? 'peilk' : ''].join(' '),
        bewerkbaar: (r) => act(r) && !dicht.has(nr),
        zet: (r, w, q) => {
          const pr = v(q, r).procent || (v(q, r).procent = {});
          if (w == null) { delete pr[nr]; return; }
          pr[nr] = w;
          const vorige = procentTot(q, r.x.id, nr - 1);
          if (w > 1) toast(`Let op: ${fmtProcent(w)} is boven 100%.`, 4000);
          else if (vorige != null && w < vorige) toast(`Let op: ${fmtProcent(w)} is lager dan de vorige stand (${fmtProcent(vorige)}).`, 4000);
        },
      })),
      tekst('bevinding', 'Bevindingen', 'bevinding', 260),
      tekst('maatregel', 'Beheersmaatregelen', 'maatregel', 260),
      tekst('toelichting', 'Toelichting', 'toelichting', 200),
      tekst('eigenaar', 'Eigenaar', 'eigenaar', 140),
    ];
  }

  const tabel = mountTabel(wrapper, { store, id: 'voortgang', rijen, kolommen, rijKlasse: (r) => (r.groep ? 'groep' : '') });
  const render = whenVisible(view, () => {
    tabel.teken();
    if (eersteKeer) {
      eersteKeer = false;
      const p = store.get();
      const kol = 8 + Math.max(0, p.meta.peilperiode - 1);
      tabel.kies(1, kol);
    }
  });
  store.subscribe(render);
  bijFilterWijziging(render);
  render();
  registreer('voortgang', ({ activiteitId }) => {
    eersteKeer = false;
    render();
    const i = rijen().findIndex((r) => !r.groep && r.x.id === activiteitId);
    if (i >= 0) { tabel.kies(i, 8 + Math.max(0, store.get().meta.peilperiode - 1)); tabel.wrap.focus(); }
  });
}
