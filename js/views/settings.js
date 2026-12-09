// Settings: units, steps, rest, target, language, theme, program, backup, about.
import { h, mount, confirmSheet, toast, segmented, toggleRow, pageHead, field, app, pickFile, isIos } from '../ui.js';
import { t, tn, setLang } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save, THEMES, GOALS, backupObject, readBackup, restoreBackup, storageBackend } from '../state.js';
import { dayKey } from '../logic.js';
import { fmtDay, fmtShortDate } from '../format.js';
import { applyTheme } from '../theme.js';
import { APP_NAME, APP_VERSION } from '../config.js';

const SWATCH = {
  terracotta: ['#A64A32', '#F6F0EA', '#5F6A38'],
  teal: ['#0D625F', '#EDF3F2', '#94601F'],
  plum: ['#642A66', '#F4EFF3', '#B8892B']
};

function row(label, control, sub) {
  return h('div', { class: 'set-row' },
    h('div', { class: 'set-row-text' }, h('span', { class: 'set-row-label' }, label), sub ? h('small', null, sub) : null),
    control);
}

function section(title, ...kids) {
  return h('section', { class: 'card settings-card' }, h('h2', { class: 'card-title' }, title), ...kids);
}

export function renderSettings(el) {
  const draw = () => renderSettings(el);
  const st = state.settings;
  const set = (k, v, opts = {}) => {
    st[k] = v;
    save.settings();
    if (opts.theme) applyTheme();
    if (opts.lang) { setLang(v); app.chrome(); }
    draw();
  };

  const restSel = h('select', { class: 'select compact', 'aria-label': t('defaultRest'), onchange: (e) => set('defaultRest', parseInt(e.target.value, 10)) },
    [30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map((s) => h('option', { value: String(s), selected: s === st.defaultRest }, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)));
  const targetSel = h('select', { class: 'select compact', 'aria-label': t('weeklyTarget'), onchange: (e) => set('weeklyTarget', parseInt(e.target.value, 10)) },
    [1, 2, 3, 4, 5, 6, 7].map((n) => h('option', { value: String(n), selected: n === st.weeklyTarget }, String(n))));

  const days = state.program.days;
  mount(el, 
    pageHead(t('settings')),

    section(t('training'),
      h('div', { class: 'set-row stack' },
        h('div', { class: 'set-row-text' }, h('span', { class: 'set-row-label' }, t('goal')), h('small', null, t('goalSub'))),
        h('div', { class: 'goal-list', role: 'radiogroup', 'aria-label': t('goal') }, GOALS.map((g) => h('button', {
          class: 'option goal-opt' + (st.goal === g ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(st.goal === g),
          onclick: () => set('goal', g)
        },
        h('span', { class: 'fb-radio', 'aria-hidden': 'true' }),
        h('span', { class: 'option-text' },
          h('b', null, g === 'heavier' ? t('goalHeavier') : g === 'lighter' ? t('goalLighter') : t('goalAsWritten')),
          h('small', null, g === 'heavier' ? t('goalHeavierSub') : g === 'lighter' ? t('goalLighterSub') : t('goalAsWrittenSub'))))))),
      row(t('units'), segmented([['lb', 'lb'], ['kg', 'kg']], st.unit, (v) => set('unit', v), { label: t('units'), className: 'seg-sm' })),
      row(t('weightStep'), segmented([[5, '5'], [10, '10']], st.weightStep, (v) => set('weightStep', v), { label: t('weightStep'), className: 'seg-sm' }), t('weightStepSub', { u: st.unit })),
      row(t('defaultRest'), restSel, t('defaultRestSub')),
      row(t('weeklyTarget'), targetSel, t('weeklyTargetSub')),
      toggleRow({ label: t('minimumAdvances'), sub: t('minimumAdvancesSub'), checked: st.minimumAdvances, onChange: (v) => set('minimumAdvances', v) })),

    section(t('program'),
      h('a', { class: 'option', href: '#/program' },
        h('span', { class: 'option-text' },
          h('b', null, state.program.name || t('myProgram')),
          h('small', null, `${tn('dayCount', days.length)}${state.program.isSample ? ' · ' + t('sampleTag') : ''}${state.programCustom ? ' · ' + t('editedOnPhone') : ''}`)),
        icon('next', 18)),
      h('a', { class: 'option', href: '#/load' },
        icon('upload', 22),
        h('span', { class: 'option-text' }, h('b', null, t('loadAnother')), h('small', null, t('loadAnotherSub'))),
        icon('next', 18))),

    section(t('feedbackTitle'),
      h('a', { class: 'option', href: '#/feedback' },
        icon('idea', 22),
        h('span', { class: 'option-text' }, h('b', null, t('feedbackLink')), h('small', null, t('feedbackSub'))),
        icon('next', 18))),

    section(t('lookAndLanguage'),
      row(t('language'), segmented([['en', 'English'], ['es', 'Español']], st.lang, (v) => set('lang', v, { lang: true }), { label: t('language'), className: 'seg-sm' })),
      h('div', { class: 'set-row stack' },
        h('span', { class: 'set-row-label' }, t('theme')),
        h('div', { class: 'theme-grid', role: 'radiogroup', 'aria-label': t('theme') }, THEMES.map((th) => h('button', {
          class: 'theme-btn', type: 'button', role: 'radio', 'aria-checked': String(st.theme === th),
          onclick: () => set('theme', th, { theme: true })
        },
        h('span', { class: 'theme-sw', 'aria-hidden': 'true' }, SWATCH[th].map((c) => h('span', { style: `background:${c}` }))),
        h('span', null, t('theme_' + th)))))),
      row(t('appearance'), segmented([['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]], st.mode, (v) => set('mode', v, { theme: true }), { label: t('appearance'), className: 'seg-sm' }))),

    section(t('backup'),
      h('p', { class: 'fine' }, t('backupExplain')),
      state.flags.lastExport ? h('p', { class: 'fine' }, t('lastBackup', { date: fmtDay(state.flags.lastExport) })) : h('p', { class: 'fine' }, t('noBackupYet')),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => exportBackup(draw) }, icon('download'), t('exportBackup')),
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => chooseBackup(draw) }, icon('upload'), t('importBackup')))),

    section(t('about'),
      h('p', null, h('b', null, APP_NAME), ` · ${t('version')} ${APP_VERSION}`),
      h('p', { class: 'fine' }, t('aboutPrivacy')),
      h('p', { class: 'fine' }, t('aboutStorage', { where: storageBackend() === 'indexeddb' ? 'IndexedDB' : storageBackend() === 'localstorage' ? 'localStorage' : t('memoryOnly') })),
      h('p', { class: 'fine' }, tn('aboutCounts', state.sessions.length, { body: state.body.length })),
      h('p', { class: 'fine strong' }, t('notMedical'))));
}

// Call straight from a tap: on an iPhone the share sheet opens only for a tap.
export async function exportBackup(after) {
  const data = JSON.stringify(backupObject(), null, 1);
  const name = `${APP_NAME.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-backup-${dayKey(new Date())}.json`;
  const blob = new Blob([data], { type: 'application/json' });
  let shared = false;
  // On iPhone the share sheet is the dependable way to save a file (Files, AirDrop, email to yourself).
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (isIos() && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      shared = true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  if (!shared) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  state.flags.lastExport = Date.now();
  await save.flags();
  toast(t('backupSaved'));
  if (after) after();
}

// Pick a backup file and import it (from Settings, or "Restore a backup" on the first screen).
export function chooseBackup(after) {
  pickFile('.json,application/json').then((file) => importBackupFile(file, after));
}

export async function importBackupFile(file, after) {
  if (!file) return;
  let b;
  try {
    b = readBackup(JSON.parse(await file.text()));
  } catch {
    toast(t('importBad'), 3500);
    return;
  }
  const ok = await confirmSheet({
    title: t('importTitle'),
    message: t('importBody', { date: b.exportedAt ? fmtShortDate(b.exportedAt) : '?', sessions: b.sessions.length, body: b.body.length }),
    confirmLabel: t('importConfirm'),
    danger: true
  });
  if (!ok) return;
  await restoreBackup(b);
  setLang(state.settings.lang);
  applyTheme();
  app.chrome();
  toast(t('importDone'));
  if (after) after();
}
