// Generieke bewerkbare tabel: Excel-achtig selecteren, typen, Enter/Tab/pijltjes, Escape, Delete en plakken.
// Elke wijziging (ook een geplakt blok) is één store.mutate, dus één stap ongedaan maken.
import { h, toast, fmtDate, parseDateInput } from './ui.js';
import { parseGetal, parseProcent, fmtGetal, fmtEuro, fmtProcent } from './invoer.js';

/**
 * @typedef {{key:string, label:string, titel?:string, breedte?:number, soort:'tekst'|'getal'|'euro'|'procent'|'datum'|'keuze'|'berekend',
 *   dec?:number, keuzes?:string[]|((rij:any)=>Array<string|{waarde:string,label:string}>), waarde:(rij:any)=>any,
 *   zet?:(rij:any, waarde:any, p:any)=>void, bewerkbaar?:(rij:any)=>boolean, klasse?:(rij:any)=>string, tekst?:(rij:any)=>string}} Kolom
 */

const NUM = new Set(['getal', 'euro', 'procent']);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ESC[ch]);

export function toonWaarde(k, rij) {
  if (k.tekst) return k.tekst(rij);
  const v = k.waarde(rij);
  if (v == null || v === '') return '';
  switch (k.soort) {
    case 'getal': return fmtGetal(v, k.dec ?? 0);
    case 'euro': return fmtEuro(v);
    case 'procent': return fmtProcent(v);
    case 'datum': return fmtDate(v);
    case 'keuze': {
      const opt = keuzes(k, rij).find((o) => o.waarde === v);
      return opt ? opt.label : String(v);
    }
    default: return String(v);
  }
}

function keuzes(k, rij) {
  const lijst = typeof k.keuzes === 'function' ? k.keuzes(rij) : (k.keuzes || []);
  return lijst.map((o) => (typeof o === 'string' ? { waarde: o, label: o || '—' } : o));
}

/** Tekst naar waarde voor een kolom; undefined = ongeldig. */
export function leesInvoer(k, tekst, rij) {
  const t = String(tekst ?? '').trim();
  switch (k.soort) {
    case 'getal': case 'euro': return parseGetal(t);
    case 'procent': return parseProcent(t);
    case 'datum': return parseDateInput(t);
    case 'keuze': {
      if (!t) return '';
      const opts = keuzes(k, rij);
      const hit = opts.find((o) => o.waarde.toLowerCase() === t.toLowerCase() || o.label.toLowerCase() === t.toLowerCase());
      return hit ? hit.waarde : undefined;
    }
    default: return t;
  }
}

const magBewerken = (k, rij) => k.soort !== 'berekend' && !!k.zet && (k.bewerkbaar ? k.bewerkbaar(rij) : true);

/**
 * voorPlakken(kolommen, breedte): optionele controle vóór het plakken; geeft een melding terug om het plakken te weigeren.
 * @param {HTMLElement} container
 * @param {{store:any, id?:string, kolommen:Kolom[]|(()=>Kolom[]), rijen:()=>any[], rijKlasse?:(rij:any)=>string, label?:string,
 *   leeg?:string, onSelectie?:(rij:any)=>void}} opt
 */
export function mountTabel(container, opt) {
  const { store } = opt;
  const wrap = h('div', { class: 'tabel-wrap', tabindex: 0, id: opt.id });
  container.append(wrap);
  let sel = { r: 0, c: 0 };
  let editor = null;
  let rijen = [], kolommen = [];
  const kols = () => (typeof opt.kolommen === 'function' ? opt.kolommen() : opt.kolommen);

  function wijzig(label, fn) {
    try { store.mutate(label, fn); } catch (e) { toast(e.message, 5000); }
  }

  function teken() {
    rijen = opt.rijen();
    kolommen = kols();
    sel.r = Math.max(0, Math.min(sel.r, rijen.length - 1));
    sel.c = Math.max(0, Math.min(sel.c, kolommen.length - 1));
    const thead = h('thead', {}, h('tr', {}, kolommen.map((k) => h('th', {
      class: NUM.has(k.soort) ? 'num' : '', title: k.titel || k.label,
      style: k.breedte ? { minWidth: `${k.breedte}px`, maxWidth: `${Math.max(k.breedte, 60)}px` } : null,
    }, k.label))));
    const table = h('table', { class: 'tb' }, thead, h('tbody'));
    if (!rijen.length && opt.leeg) wrap.replaceChildren(table, h('p', { class: 'leeg-tab' }, opt.leeg));
    else wrap.replaceChildren(table);
    venster = null;
    tekenRijen(true);
    const eerste = wrap.querySelector('tbody td:nth-child(1)');
    if (eerste) wrap.style.setProperty('--k1', `${eerste.offsetWidth}px`);
    editor = null;
  }

  const td = (r, c) => wrap.querySelector(`td[data-r="${r}"][data-c="${c}"]`);

  // Lange lijsten (urenlijst): alleen de rijen in beeld plus een marge tekenen; lege rijen boven en onder houden de schuifbalk goed.
  const MARGE = 30, VIRTUEEL_VANAF = 200;
  let RIJ = 29; // wordt na het eerste tekenen gemeten
  let venster = null;
  function tekenRijen(forceer = false) {
    const tbody = wrap.querySelector('tbody');
    if (!tbody) return;
    const n = rijen.length;
    let van = 0, tot = n;
    if (n > VIRTUEEL_VANAF) {
      const top = Math.floor(wrap.scrollTop / RIJ);
      van = Math.max(0, top - MARGE);
      tot = Math.min(n, top + Math.ceil((wrap.clientHeight || 900) / RIJ) + MARGE);
      if (!forceer && venster && van >= venster.van && tot <= venster.tot) return;
      van = Math.max(0, van - MARGE);
      tot = Math.min(n, tot + MARGE);
    }
    venster = { van, tot };
    const delen = [];
    if (van > 0) delen.push(`<tr class="vul-rij" style="height:${van * RIJ}px"></tr>`);
    for (let r = van; r < tot; r++) {
      const rij = rijen[r];
      delen.push(`<tr class="${esc(opt.rijKlasse?.(rij) || '')}">`);
      kolommen.forEach((k, c) => {
        const cls = [NUM.has(k.soort) ? 'num' : '', magBewerken(k, rij) ? '' : 'ro', k.klasse?.(rij) || '', r === sel.r && c === sel.c ? 'sel' : ''].filter(Boolean).join(' ');
        const tekst = toonWaarde(k, rij);
        delen.push(`<td class="${esc(cls)}" data-k="${esc(k.key)}" data-r="${r}" data-c="${c}"${tekst.length > 30 ? ` title="${esc(tekst)}"` : ''}>${esc(tekst)}</td>`);
      });
      delen.push('</tr>');
    }
    if (tot < n) delen.push(`<tr class="vul-rij" style="height:${(n - tot) * RIJ}px"></tr>`);
    tbody.innerHTML = delen.join('');
    const echte = tbody.querySelector('tr:not(.vul-rij)');
    if (echte && echte.offsetHeight) RIJ = echte.offsetHeight;
  }
  let scrollGepland = false;
  wrap.addEventListener('scroll', () => {
    if (editor || scrollGepland || rijen.length <= VIRTUEEL_VANAF) return;
    scrollGepland = true;
    requestAnimationFrame(() => { scrollGepland = false; tekenRijen(); });
  });

  function kies(r, c, { scroll = true } = {}) {
    td(sel.r, sel.c)?.classList.remove('sel');
    sel = { r: Math.max(0, Math.min(r, rijen.length - 1)), c: Math.max(0, Math.min(c, kolommen.length - 1)) };
    if (venster && (sel.r < venster.van || sel.r >= venster.tot)) {
      wrap.scrollTop = Math.max(0, sel.r * RIJ - wrap.clientHeight / 2);
      tekenRijen(true);
    }
    const cel = td(sel.r, sel.c);
    cel?.classList.add('sel');
    if (scroll) cel?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    opt.onSelectie?.(rijen[sel.r]);
  }

  function zetWaarde(r, c, tekst) {
    const rij = rijen[r], k = kolommen[c];
    if (!rij || !k || !magBewerken(k, rij)) return false;
    const v = leesInvoer(k, tekst, rij);
    if (v === undefined) { toast(`Ongeldige waarde: "${tekst}" (${k.label}).`, 4000); return false; }
    const oud = k.waarde(rij);
    if ((oud ?? null) === (v ?? null) || (oud === '' && v === null)) return true;
    wijzig(`${k.key}`, (p) => k.zet(rij, v, p));
    return true;
  }

  function startEdit(begin) {
    const rij = rijen[sel.r], k = kolommen[sel.c];
    if (!rij || !k) return;
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    if (!magBewerken(k, rij)) { toast(`${k.label} is hier niet te bewerken.`); return; }
    const cel = td(sel.r, sel.c);
    let input;
    if (k.soort === 'keuze') {
      const opts = keuzes(k, rij);
      const letter = begin && opts.find((o) => o.label.toLowerCase().startsWith(begin.toLowerCase()));
      const gekozen = letter ? letter.waarde : (k.waarde(rij) ?? '');
      input = h('select', {}, opts.map((o) => h('option', { value: o.waarde, selected: o.waarde === gekozen }, o.label)));
      // Pijltjes in een gesloten keuzelijst geven al 'change': dan pas vastleggen bij Enter/Tab/verlaten. Een muiskeuze legt direct vast.
      let toetsenbord = false;
      input.addEventListener('keydown', () => { toetsenbord = true; });
      input.addEventListener('change', () => { if (!toetsenbord) stopEdit(true); });
    } else {
      const huidig = k.waarde(rij);
      const start = begin ?? (huidig == null ? '' : k.soort === 'procent' ? `${fmtGetal(huidig * 100, 2).replace(/0+$/, '').replace(/,$/, '')}%`
        : k.soort === 'datum' ? fmtDate(huidig) : NUM.has(k.soort) ? String(huidig).replace('.', ',') : String(huidig));
      input = h('input', { value: start });
    }
    cel.classList.add('editing');
    cel.replaceChildren(input);
    editor = { input, r: sel.r, c: sel.c };
    input.focus();
    if (input.select && begin == null) input.select();
    else if (input.setSelectionRange) input.setSelectionRange(input.value.length, input.value.length);
  }

  function stopEdit(opslaan, stap) {
    if (!editor) return;
    const { input, r, c } = editor;
    editor = null;
    const rij = rijen[r], k = kolommen[c];
    if (opslaan) {
      const ok = zetWaarde(r, c, input.value);
      if (!ok) { teken(); kies(r, c); wrap.focus(); return; }
    }
    if (editor === null) {
      const cel = td(r, c);
      if (cel && cel.contains(input)) { cel.classList.remove('editing'); cel.textContent = toonWaarde(k, rij); }
    }
    wrap.focus();
    if (stap) kies(r + stap[0], c + stap[1]);
  }

  wrap.addEventListener('mousedown', (e) => {
    const cel = e.target.closest('td[data-r]');
    if (!cel || (editor && editor.input.contains(e.target))) return;
    if (editor) stopEdit(true);
    kies(+cel.dataset.r, +cel.dataset.c, { scroll: false });
    e.preventDefault();
    wrap.focus();
    // Keuzelijst: direct openen bij aanklikken.
    const k = kolommen[sel.c], rij = rijen[sel.r];
    if (k?.soort === 'keuze' && rij && magBewerken(k, rij) && !store.isReadOnly()) {
      startEdit();
      try { editor?.input.showPicker?.(); } catch { /* niet ondersteund: de lijst staat open voor het toetsenbord */ }
    }
  });
  wrap.addEventListener('dblclick', (e) => { if (!editor && e.target.closest('td[data-r]')) startEdit(); });

  wrap.addEventListener('keydown', (e) => {
    if (editor) {
      if (e.key === 'Enter') { e.preventDefault(); stopEdit(true, [1, 0]); }
      else if (e.key === 'Tab') { e.preventDefault(); stopEdit(true, [0, e.shiftKey ? -1 : 1]); }
      else if (e.key === 'Escape') { e.preventDefault(); stopEdit(false); }
      return;
    }
    const nav = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (nav) { e.preventDefault(); kies(sel.r + nav[0], sel.c + nav[1]); }
    else if (e.key === 'Tab') { e.preventDefault(); kies(sel.r, sel.c + (e.shiftKey ? -1 : 1)); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const k = kolommen[sel.c], rij = rijen[sel.r];
      if (k && rij && magBewerken(k, rij) && !store.isReadOnly()) zetWaarde(sel.r, sel.c, '');
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      startEdit(e.key);
    }
  });
  wrap.addEventListener('focusout', (e) => { if (editor && !wrap.contains(e.relatedTarget)) stopEdit(true); });

  wrap.addEventListener('paste', (e) => {
    if (editor) return;
    const tekst = e.clipboardData?.getData('text/plain');
    if (!tekst) return;
    e.preventDefault();
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    const blok = tekst.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
    const breedte = Math.max(...blok.map((r) => r.length));
    const bezwaar = opt.voorPlakken?.(kolommen.slice(sel.c, sel.c + breedte), breedte);
    if (bezwaar) { toast(bezwaar, 7000); return; }
    const wijzigingen = [];
    const fouten = [];
    let overgeslagen = 0;
    blok.forEach((regel, i) => regel.forEach((v, j) => {
      const r = sel.r + i, c = sel.c + j;
      const rij = rijen[r], k = kolommen[c];
      if (!rij || !k) { if (v !== '') overgeslagen++; return; }
      if (!magBewerken(k, rij)) { if (v !== '' || k.soort !== 'berekend') overgeslagen++; return; }
      const w = leesInvoer(k, v, rij);
      if (w === undefined) fouten.push(`"${v}" (${k.label})`);
      else wijzigingen.push([k, rij, w]);
    }));
    if (wijzigingen.length) wijzig('plakken', (p) => { for (const [k, rij, w] of wijzigingen) k.zet(rij, w, p); });
    const n = wijzigingen.length;
    const delen = [`${n} cel${n === 1 ? '' : 'len'} geplakt`];
    if (overgeslagen) delen.push(`${overgeslagen} overgeslagen (niet te bewerken of buiten de tabel)`);
    if (fouten.length) delen.push(`niet geplakt, ongeldige waarde: ${fouten.slice(0, 3).join(', ')}${fouten.length > 3 ? ' …' : ''}`);
    toast(`${delen.join('; ')}.`, fouten.length || overgeslagen ? 6000 : 3200);
  });

  return { teken, wrap, selectie: () => rijen[sel.r], kies };
}
