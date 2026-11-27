// Tabblad Project: projectgegevens, periodetabel, fasen, functies met tarieven en koppelingen.
import { h, whenVisible } from '../ui.js';
import { mountTabel } from '../tabel.js';

export function mountProject(view, store) {
  const pad = h('div', { class: 'pad' });
  view.append(pad);
  const functiesBlok = h('div', { class: 'blok' });
  pad.append(h('h2', {}, 'Functies en tarieven'), functiesBlok);
  const functies = mountTabel(functiesBlok, {
    store, id: 'functies',
    rijen: () => store.get().functies,
    kolommen: [
      { key: 'id', label: 'Functie', soort: 'tekst', waarde: (f) => f.id },
      { key: 'naam', label: 'Omschrijving', soort: 'tekst', breedte: 420, waarde: (f) => f.naam, zet: (f, v) => { f.naam = v; } },
      { key: 'tarief', label: 'Tarief (€/uur)', soort: 'getal', dec: 2, waarde: (f) => f.tarief, zet: (f, v) => { f.tarief = v ?? 0; } },
    ],
  });
  const render = whenVisible(view, () => { functies.teken(); });
  store.subscribe(render);
  render();
}
