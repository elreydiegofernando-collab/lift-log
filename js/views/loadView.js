// Getting a program onto the phone, and the first screen when there is none yet.
// On an iPhone the Home Screen app keeps its own storage, apart from Safari, and a tapped link opens Safari,
// so the program is loaded inside the app: paste a program code, or choose a program file.
import { h, mount, toast, pageHead, openSheet, goThen, pickFile, isIos, isStandalone } from '../ui.js';
import { t, tn } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save, loadProgram } from '../state.js';
import { decodeProgramCode, readProgramFile, programCounts } from '../programCode.js';
import { weekdayName } from '../format.js';
import { exportBackup, chooseBackup } from './settings.js';
import { APP_NAME } from '../config.js';

const ERRORS = {
  empty: 'pcEmpty', notCode: 'pcNotCode', broken: 'pcBroken', notProgram: 'pcNotProgram', noDays: 'pcNoDays',
  oldPhone: 'pcOldPhone', newer: 'pcNewer', isBackup: 'pcIsBackup', fileBad: 'pfBad'
};
const errorText = (e) => t(ERRORS[e && e.code] || 'pcBroken');
const inSafariOnIphone = () => isIos() && !isStandalone();

let draft = '';

// ---------- First screen (no program yet) ----------
export function renderWelcome(el) {
  const safari = inSafariOnIphone();
  mount(el,
    h('header', { class: 'page-head' },
      h('p', { class: 'eyebrow' }, APP_NAME),
      h('h1', { class: 'display' }, t('welcomeTitle'))),
    h('p', { class: 'lead' }, t('welcomeLead')),
    safari ? installCard() : null,
    loadCard(safari),
    h('p', { class: 'fine with-ic' }, icon('info', 18), h('span', null, t('welcomeBackupNote'))));
}

function installCard() {
  return h('section', { class: 'card install-card', 'aria-labelledby': 'install-title' },
    h('p', { class: 'eyebrow' }, t('stepN', { n: 1 })),
    h('h2', { class: 'display-3', id: 'install-title' }, t('installTitle')),
    h('ol', { class: 'steps' },
      h('li', null, icon('info', 20), h('span', null, t('installStep1'))),
      h('li', null, icon('share', 20), h('span', null, t('installStep2'))),
      h('li', null, icon('plus', 20), h('span', null, t('installStep3'))),
      h('li', null, icon('home', 20), h('span', null, t('installStep4')))),
    h('p', { class: 'fine' }, t('installWhy')));
}

function loadCard(safari) {
  return h('section', { class: 'card load-card', 'aria-labelledby': 'load-title' },
    safari ? h('p', { class: 'eyebrow' }, t('stepN', { n: 2 })) : null,
    h('h2', { class: 'display-3', id: 'load-title' }, t('loadTitle')),
    h('p', { class: safari ? 'warn-line' : 'muted' }, safari ? t('loadHelpSafari') : t('loadHelp')),
    h('div', { class: 'btn-col' },
      h('a', { class: 'btn btn-primary btn-big', href: '#/load' }, icon('note'), t('pcButton')),
      h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: chooseProgramFile }, icon('upload'), t('pfChoose'))),
    h('div', { class: 'link-row' },
      h('button', { class: 'link-btn', type: 'button', onclick: () => chooseBackup() }, t('restoreBackupLink')),
      h('a', { class: 'link-btn', href: '#/program' }, t('buildOwnLink'))));
}

// ---------- Load screen ----------
export function renderLoad(el) {
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const showErr = (e) => { err.textContent = errorText(e); err.hidden = false; };
  const ta = h('textarea', {
    class: 'text-input code-input', rows: '4', placeholder: t('pcPlaceholder'), 'aria-label': t('pcLabel'),
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false'
  });
  ta.value = draft;
  ta.addEventListener('input', () => { draft = ta.value; err.hidden = true; });

  const tryCode = async () => {
    err.hidden = true;
    try {
      confirmLoad(await decodeProgramCode(ta.value));
    } catch (e) {
      showErr(e);
    }
  };
  const canRead = !!(navigator.clipboard && navigator.clipboard.readText);
  const onPaste = async () => {
    try {
      const s = await navigator.clipboard.readText();
      if (s) { ta.value = s; draft = s; err.hidden = true; }
    } catch {
      toast(t('pcPasteHint'), 3500);
      ta.focus();
    }
  };
  const back = state.program.days.length ? { href: '#/settings', label: t('settings') } : { href: '#/today', label: t('tab_today') };

  mount(el,
    pageHead(t('loadTitle'), { back }),
    inSafariOnIphone() ? h('p', { class: 'warn-line card-like' }, icon('info', 18), h('span', null, t('loadHelpSafari'))) : null,
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('pcTitle')),
      h('p', { class: 'fine' }, t('pcHelp')),
      ta,
      err,
      h('div', { class: 'btn-col' },
        canRead ? h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: onPaste }, icon('note'), t('pcPaste')) : null,
        h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: tryCode }, icon('check'), t('pcLoad')))),
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('pfTitle')),
      h('p', { class: 'fine' }, t('pfHelp')),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: chooseProgramFile }, icon('upload'), t('pfChoose')))));
}

// From a tap: the file picker opens only for a tap, so nothing is awaited before it.
export function chooseProgramFile() {
  pickFile('.json,application/json,text/plain').then(async (file) => {
    try {
      confirmLoad(await readProgramFile(file));
    } catch (e) {
      const close = openSheet({
        title: t('pcFileErrTitle'),
        body: h('div', null,
          h('p', { class: 'sheet-msg' }, errorText(e)),
          h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => close() }, t('ok')))
      });
    }
  });
}

// Shows what was found, then loads it on Confirm.
function confirmLoad(p) {
  const c = programCounts(p);
  const replacing = state.program.days.length > 0;
  const close = openSheet({
    title: t('pcFoundTitle'),
    body: h('div', null,
      h('p', { class: 'sheet-msg' }, `${tn('dayCount', c.days)} · ${tn('exerciseCount', c.exercises)}`),
      h('ol', { class: 'found-list' }, p.days.map((d) => h('li', null,
        h('span', { class: 'option-text' },
          d.weekday != null ? h('small', { class: 'opt-eyebrow' }, weekdayName(d.weekday)) : null,
          h('b', null, d.title || t('untitledDay')),
          h('small', null, d.rest ? t('restDay') : d.exercises.length ? tn('exerciseCount', d.exercises.length) : t('noExercisesYet')))))),
      replacing ? h('p', { class: 'fine' }, t('pcReplaces')) : null,
      h('div', { class: 'btn-col' },
        h('button', {
          class: 'btn btn-primary btn-big', type: 'button',
          onclick: async () => {
            close();
            await loadProgram(p);
            draft = '';
            // The first time, the keep-safe note says "Program loaded." (a toast would cover its buttons).
            if (state.flags.safetyNoteShown) toast(t('pcLoaded'));
            goThen('#/today', () => showSafetyNote({ loaded: true }));
          }
        }, icon('check'), t('pcConfirm')),
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => close() }, t('cancel'))))
  });
}

// Said once, plainly, after a program is loaded: use the Home Screen app, and export now and then.
export function showSafetyNote({ loaded = false } = {}) {
  if (state.flags.safetyNoteShown) return;
  const safari = inSafariOnIphone();
  const close = openSheet({
    title: t('safeTitle'),
    body: h('div', null,
      h('p', { class: 'sheet-msg' }, loaded ? `${t('pcLoaded')} ${t('safeIntro')}` : t('safeIntro')),
      h('ol', { class: 'steps' },
        h('li', null, icon('home', 20), h('span', null, t('safeHome'))),
        h('li', null, icon('download', 20), h('span', null, t('safeBackup')))),
      safari ? h('p', { class: 'warn-line' }, t('safeInSafari')) : null,
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => { exportBackup(); } }, icon('download'), t('safeExport')),
        h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => close() }, t('gotIt')))),
    onClose: () => { state.flags.safetyNoteShown = true; save.flags(); }
  });
}
