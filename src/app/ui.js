// Overgenomen uit planningsapp/src/app/ui.js.
// Kleine DOM-hulpmiddelen: elementen maken, meldingen en dialogen.
import { isIsoDate } from '../core/dates.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

/**
 * Tekent alleen als het tabblad van el zichtbaar is; anders bij het openen van dat tabblad.
 * @returns {() => void} aan te roepen bij elke wijziging
 */
export function whenVisible(el, render) {
  let dirty = false;
  // Zichtbaar als alle omringende (sub)weergaven open staan.
  const visible = () => {
    for (let v = el.closest('.view'); v; v = v.parentElement?.closest('.view')) if (!v.classList.contains('on')) return false;
    return true;
  };
  const run = () => { if (visible()) { dirty = false; render(); } else dirty = true; };
  document.addEventListener('viewshown', () => { if (dirty && visible()) run(); });
  return run;
}

let toastTimer;
export function toast(msg, ms = 3200) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** Toon een dialoog; buttons: [{label, value, primary}]; resolve met value of null bij sluiten. */
export function dialog(title, body, buttons = [{ label: 'Sluiten', value: null }]) {
  const d = document.getElementById('dialog');
  d.replaceChildren(
    h('div', { class: 'd-head' }, title),
    h('div', { class: 'd-body' }, body),
    h('div', { class: 'd-foot' }, buttons.map((b) => h('button', {
      class: `btn${b.primary ? ' primary' : ''}${b.danger ? ' danger' : ''}`,
      onclick: () => {
        if (b.validate && !b.validate()) return;
        d.returnValue = '';
        d.close();
        d._resolve?.(b.value);
      },
    }, b.label))),
  );
  return new Promise((resolve) => {
    d._resolve = resolve;
    // Eén <dialog> voor alles: een vertraagd close-event van de vorige dialoog mag de nieuwe (al geopende) niet afsluiten.
    d.onclose = () => { if (d.open) return; const r = d._resolve; d._resolve = null; r?.(null); };
    d.showModal();
    d.querySelector('input,select,textarea')?.focus();
  });
}

export async function confirmDialog(title, text, okLabel = 'Doorgaan') {
  return (await dialog(title, h('p', {}, text), [
    { label: 'Annuleren', value: false }, { label: okLabel, value: true, primary: true },
  ])) === true;
}

export async function promptDialog(title, label, initial = '', { required = false } = {}) {
  const input = h('input', { value: initial });
  const field = h('label', {}, label, input);
  const res = await dialog(title, field, [
    { label: 'Annuleren', value: null },
    { label: 'OK', value: 'ok', primary: true, validate: () => !required || input.value.trim() !== '' || (input.focus(), toast('Dit veld is verplicht.'), false) },
  ]);
  return res === 'ok' ? input.value.trim() : null;
}

export function fmtDate(iso) {
  if (!iso) return '';
  return `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
}

/** Accepteert dd-mm-jjjj, d-m-jj, jjjj-mm-dd; undefined bij een ongeldige datum of een jaar buiten 2000–2100. */
export function parseDateInput(s) {
  const r = parseDateLoose(s);
  if (r === null || r === undefined) return r;
  return isIsoDate(r) && r >= '2000-01-01' && r <= '2100-12-31' ? r : undefined;
}

function parseDateLoose(s) {
  const t = String(s || '').trim();
  if (!t) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(t);
  if (m) {
    if (m[3].length === 2 && +m[3] >= 80) return undefined;
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return undefined;
}
