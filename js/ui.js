// DOM helpers, sheets (in-page dialogs), toasts, small shared controls.
import { t } from './i18n.js';
import { icon } from './icons.js';

// Hooks filled in by app.js (keeps views free of circular imports).
export const app = { refresh() {}, chrome() {} };

const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'htmlFor', 'textContent']);

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const k of Object.keys(props)) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (PROPS.has(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  appendKids(el, kids);
  return el;
}

function appendKids(el, kids) {
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false || c === true) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

// Replace an element's content; skips null/false and flattens arrays (unlike replaceChildren).
export function mount(el, ...kids) {
  el.replaceChildren();
  appendKids(el, kids);
  return el;
}

export function go(hash) {
  if (location.hash === hash) app.refresh();
  else location.hash = hash;
}

// Go to a screen, then run fn once it is drawn (a sheet opened before the move would be closed by it).
export function goThen(hash, fn) {
  if (location.hash === hash) { app.refresh(); fn(); return; }
  const once = () => { window.removeEventListener('hashchange', once); setTimeout(fn, 0); };
  window.addEventListener('hashchange', once);
  location.hash = hash;
}

// iPhone or iPad (iPads can report themselves as a Mac with a touch screen).
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Opened from the Home Screen icon (not in a Safari tab).
export const isStandalone = () => navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

// ---------- Sheets ----------
const stack = [];

export function openSheet({ title, body, onClose, className = '' }) {
  const root = document.getElementById('sheet-root');
  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    const i = stack.indexOf(close);
    if (i >= 0) stack.splice(i, 1);
    setTimeout(() => wrap.remove(), 220);
    if (onClose) onClose(result);
  };
  const titleId = 'sh' + Math.random().toString(36).slice(2, 8);
  const panel = h('div', { class: 'sheet ' + className, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': title ? titleId : null },
    h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
    title ? h('div', { class: 'sheet-head' },
      h('h2', { class: 'sheet-title', id: titleId }, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('close'), onclick: () => close() }, icon('close'))) : null,
    h('div', { class: 'sheet-body' }, body));
  const backdrop = h('div', { class: 'sheet-backdrop', onclick: () => close() });
  const wrap = h('div', { class: 'sheet-wrap' }, backdrop, panel);
  root.append(wrap);
  stack.push(close);
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  return close;
}

export function closeAllSheets() { [...stack].reverse().forEach((c) => c()); }
export function closeTopSheet() { const c = stack[stack.length - 1]; if (c) { c(); return true; } return false; }

export function confirmSheet({ title, message, confirmLabel, cancelLabel, danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const close = openSheet({
      title,
      body: h('div', null,
        message ? h('p', { class: 'sheet-msg' }, message) : null,
        h('div', { class: 'btn-col' },
          h('button', { class: 'btn btn-big ' + (danger ? 'btn-danger' : 'btn-primary'), type: 'button', onclick: () => { result = true; close(); } }, confirmLabel || t('ok')),
          h('button', { class: 'btn btn-big btn-secondary', type: 'button', onclick: () => close() }, cancelLabel || t('cancel')))),
      onClose: () => resolve(result)
    });
  });
}

// ---------- Toast ----------
let toastTimer = 0;
export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- Controls ----------
export function segmented(options, value, onChange, { label = '', className = '' } = {}) {
  return h('div', { class: 'seg ' + className, role: 'radiogroup', 'aria-label': label },
    options.map(([v, text]) => h('button', {
      class: 'seg-btn', type: 'button', role: 'radio', 'aria-checked': String(v === value),
      onclick: () => { if (v !== value) onChange(v); }
    }, text)));
}

export function toggleRow({ label, sub, checked, onChange }) {
  const input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: !!checked });
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'toggle-row' },
    h('span', { class: 'toggle-text' }, h('span', { class: 'toggle-label' }, label), sub ? h('small', null, sub) : null),
    input);
}

export function field(label, control, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('small', { class: 'field-hint' }, hint) : null);
}

export function pageHead(title, { eyebrow, back } = {}) {
  return h('header', { class: 'page-head' + (back ? ' with-back' : '') },
    back ? h('a', { class: 'back-link', href: back.href }, icon('back', 20), back.label) : null,
    eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
    h('h1', { class: 'display' }, title));
}

// The daily check-in: three big buttons. onPick gets 'low' | 'normal' | 'high'.
export function energyChoices(onPick, current = null) {
  const opt = (v, title, sub) => h('button', {
    class: 'energy-opt' + (v === 'normal' ? ' primary' : '') + (current === v ? ' current' : ''), type: 'button',
    'aria-pressed': current ? String(current === v) : null, onclick: () => onPick(v)
  },
  h('span', { class: 'energy-dot e-' + v, 'aria-hidden': 'true' }),
  h('span', { class: 'choice-text' }, h('span', { class: 'choice-title' }, title), h('small', null, sub)),
  icon('next', 18));
  return h('div', { class: 'energy-list' },
    opt('low', t('energyLow'), t('energyLowSub')),
    opt('normal', t('energyNormal'), t('energyNormalSub')),
    opt('high', t('energyHigh'), t('energyHighSub')));
}

export function emptyState(text, action) {
  return h('div', { class: 'empty' }, h('p', null, text), action || null);
}

// Copy text to the clipboard. Returns true when it worked.
export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* try the older way */ }
  try {
    const ta = h('textarea', { class: 'visually-hidden', readonly: true });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch {
    return false;
  }
}

// Open the phone's file picker from a tap. Resolves with the chosen File (never resolves if the picker is
// closed without a file).
export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: accept || null, class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      input.remove();
      if (f) resolve(f);
    });
    input.addEventListener('cancel', () => input.remove());
    document.body.append(input);
    input.click();
  });
}

export function debounce(fn, ms) {
  let tm = 0;
  const d = (...args) => { clearTimeout(tm); tm = setTimeout(() => fn(...args), ms); };
  d.flush = (...args) => { clearTimeout(tm); fn(...args); };
  return d;
}
