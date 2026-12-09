// App shell: startup, routing, tab bar, rest timer bar, service worker, install hint.
import { state, save, loadState } from './state.js';
import { t, setLang } from './i18n.js';
import { h, app, openSheet, closeAllSheets, closeTopSheet, go, toast, isIos, isStandalone } from './ui.js';
import { icon } from './icons.js';
import { applyTheme } from './theme.js';
import { beep, buzz, releaseAwake } from './timer.js';
import { fmtClock, fmtDuration, fmtTime } from './format.js';
import { APP_NAME } from './config.js';
import { renderToday } from './views/today.js';
import { renderWorkout, renderSummary } from './views/workout.js';
import { renderProgress, renderSessionDetail } from './views/progress.js';
import { renderBody } from './views/body.js';
import { renderSettings } from './views/settings.js';
import { renderProgramEditor, renderDayEditor, renderExerciseEditor } from './views/editor.js';
import { renderFeedback } from './views/feedbackView.js';
import { flushFeedback, hasUnsent } from './feedback.js';
import { renderLoad } from './views/loadView.js';

const main = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
const restbar = document.getElementById('restbar');

const ROUTES = [
  [/^#\/today$/, renderToday, 'today'],
  [/^#\/workout$/, renderWorkout, null],
  [/^#\/summary\/([^/]+)$/, renderSummary, null],
  [/^#\/progress$/, renderProgress, 'progress'],
  [/^#\/history\/([^/]+)$/, renderSessionDetail, 'progress'],
  [/^#\/body$/, renderBody, 'body'],
  [/^#\/settings$/, renderSettings, 'settings'],
  [/^#\/program$/, renderProgramEditor, 'settings'],
  [/^#\/program\/day\/([^/]+)$/, renderDayEditor, 'settings'],
  [/^#\/program\/day\/([^/]+)\/(ex|min)\/(\d+)$/, renderExerciseEditor, 'settings'],
  [/^#\/feedback$/, renderFeedback, 'settings'],
  [/^#\/load$/, renderLoad, () => (state.program.days.length ? 'settings' : 'today')]
];

const TABS = [
  ['today', '#/today', 'today'],
  ['progress', '#/progress', 'progress'],
  ['body', '#/body', 'body'],
  ['settings', '#/settings', 'settings']
];

let current = null;

function route() {
  const hash = location.hash || '#/today';
  closeAllSheets();
  if (hash !== '#/workout') releaseAwake();
  for (const [re, fn, tab] of ROUTES) {
    const m = hash.match(re);
    if (!m) continue;
    current = () => fn(main, ...m.slice(1));
    const tabName = typeof tab === 'function' ? tab() : tab;
    document.body.classList.toggle('no-tabbar', !tabName);
    document.body.dataset.route = hash.split('/')[1] || 'today';
    setActiveTab(tabName);
    current();
    window.scrollTo(0, 0);
    return;
  }
  location.replace('#/today');
}

function setActiveTab(tab) {
  tabbar.querySelectorAll('a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function buildTabbar() {
  tabbar.setAttribute('aria-label', t('mainNav'));
  tabbar.replaceChildren(h('div', { class: 'tabbar-inner' }, TABS.map(([key, href, ic]) =>
    h('a', { class: 'tab', href, 'data-tab': key }, icon(ic, 24), h('span', null, t('tab_' + key))))));
}

// ---------- Rest timer bar (global, so it keeps running on any screen) ----------
let restDoneTimer = 0;
function buildRestbar() {
  restbar.replaceChildren(
    h('div', { class: 'rest-fill' }),
    h('div', { class: 'rest-inner' },
      h('span', { class: 'rest-label' }, icon('timer', 20), h('span', { class: 'rest-title' }, t('rest'))),
      h('span', { class: 'rest-time', role: 'timer' }, '0:00'),
      h('button', { class: 'rest-btn', type: 'button', 'aria-label': t('restMinus'), onclick: () => adjustRest(-15) }, '-15'),
      h('button', { class: 'rest-btn', type: 'button', 'aria-label': t('restPlus'), onclick: () => adjustRest(15) }, '+15'),
      h('button', { class: 'rest-btn rest-skip', type: 'button', 'aria-label': t('skipRestLabel'), onclick: skipRest }, t('skipRest'))));
}
function adjustRest(d) {
  const r = state.active?.rest;
  if (!r) return;
  r.endsAt += d * 1000;
  r.total = Math.max(1, r.total + d);
  save.active();
  tick();
}
function skipRest() {
  if (state.active) { state.active.rest = null; save.active(); }
  hideRest();
}
function hideRest() {
  restbar.hidden = true;
  restbar.classList.remove('done');
  document.body.classList.remove('resting');
}

function tick() {
  const now = Date.now();
  document.querySelectorAll('.elapsed').forEach((el) => { el.textContent = fmtDuration(now - Number(el.dataset.start)); });
  const r = state.active?.rest;
  if (!r) {
    if (!restbar.hidden && !restbar.classList.contains('done')) hideRest();
    return;
  }
  const left = r.endsAt - now;
  if (left <= 0) {
    state.active.rest = null;
    save.active();
    if (left > -5000) { // only alert if it just ended (not when reopening the app much later)
      beep();
      buzz();
      restbar.classList.add('done');
      restbar.hidden = false;
      restbar.querySelector('.rest-title').textContent = t('restOver');
      restbar.querySelector('.rest-time').textContent = '';
      clearTimeout(restDoneTimer);
      restDoneTimer = setTimeout(hideRest, 4000);
    } else hideRest();
    return;
  }
  if (restbar.hidden || restbar.classList.contains('done')) {
    restbar.classList.remove('done');
    restbar.querySelector('.rest-title').textContent = t('rest');
    restbar.hidden = false;
    document.body.classList.add('resting');
  }
  restbar.querySelector('.rest-time').textContent = fmtClock(Math.ceil(left / 1000));
  restbar.querySelector('.rest-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, left / (r.total * 1000)))})`;
}

// ---------- Service worker ----------
let updateRequested = false;
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = () => { if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting); };
    offer();
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'installed') offer(); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => { /* offline support unavailable; the app still works */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updateRequested) location.reload(); });
}

function showUpdate(worker) {
  const bar = document.getElementById('update');
  bar.replaceChildren(
    h('span', null, t('updateReady')),
    h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => { updateRequested = true; worker.postMessage('skipWaiting'); } }, t('reload')));
  bar.hidden = false;
}

// ---------- Prompts ----------
function resumePrompt() {
  const a = state.active;
  if (!a || location.hash === '#/workout') return;
  const close = openSheet({
    title: t('resumeTitle'),
    body: h('div', null,
      h('p', { class: 'sheet-msg' }, t('resumeBody', { day: a.dayTitle, time: fmtTime(a.startedAt) })),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => { close(); go('#/workout'); } }, icon('play'), t('resume')),
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => close() }, t('notNow'))))
  });
}

function iosHint() {
  // With no program yet, the first screen already shows these steps.
  if (!isIos() || isStandalone() || state.flags.iosHintShown || !state.program.days.length) return;
  const close = openSheet({
    title: t('iosHintTitle'),
    body: h('div', null,
      h('ol', { class: 'steps' },
        h('li', null, icon('share', 20), h('span', null, t('iosStep1'))),
        h('li', null, icon('plus', 20), h('span', null, t('iosStep2'))),
        h('li', null, icon('check', 20), h('span', null, t('iosStep3')))),
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => close() }, t('gotIt'))),
    onClose: () => { state.flags.iosHintShown = true; save.flags(); }
  });
}

// ---------- Start ----------
async function start() {
  await loadState();
  setLang(state.settings.lang);
  applyTheme();
  document.title = APP_NAME;
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', APP_NAME);
  buildTabbar();
  buildRestbar();
  app.refresh = () => { if (current) current(); };
  app.chrome = () => { buildTabbar(); buildRestbar(); route(); };
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTopSheet(); });
  if (!location.hash) location.replace('#/today');
  route();
  setInterval(tick, 250);
  tick();
  registerSW();
  // Home server copy: feedback saved while away from home goes out now (quietly; it stays queued if this
  // fails). The GitHub Pages copy never sends anything (js/edition.js).
  if (hasUnsent()) flushFeedback().catch(() => {});
  if (state.active) resumePrompt();
  else iosHint();
}

start().catch((err) => {
  console.error(err);
  main.replaceChildren(h('div', { class: 'empty' }, h('p', null, t('startError'))));
  toast(String(err && err.message || err));
});
