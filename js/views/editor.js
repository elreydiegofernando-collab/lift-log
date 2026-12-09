// Program editor: days, exercises, minimum versions, weekly goals, suggested exercises.
// Edits save on the phone and override data/program.js (an app update never overwrites them).
import { h, mount, confirmSheet, toast, go, segmented, toggleRow, pageHead, field, debounce, emptyState, openSheet } from '../ui.js';
import { t, tn, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save, uid, resetProgram, normalizeExercise } from '../state.js';
import { norm } from '../logic.js';
import { planText, weekdayName, cap, coreNoteText } from '../format.js';
import LIBRARY from '../../data/suggestions.js';
import { exName } from '../names.js';

const saveSoon = debounce(() => { save.program(); flashSaved(); }, 350);

function flashSaved() {
  const el = document.querySelector('.save-status');
  if (!el) return;
  el.textContent = t('savedOnPhone');
  el.classList.add('on');
  clearTimeout(flashSaved.tm);
  flashSaved.tm = setTimeout(() => el.classList.remove('on'), 1400);
}

const saveNow = () => { saveSoon.flush(); };

function textInput(value, onInput, attrs = {}) {
  const i = h('input', { class: 'text-input', type: 'text', value: value ?? '', autocomplete: 'off', ...attrs });
  i.addEventListener('input', () => { onInput(i.value); saveSoon(); });
  return i;
}
function numberInput(value, onInput, attrs = {}) {
  const i = h('input', { class: 'text-input num', type: 'number', inputmode: 'numeric', step: '1', min: '0', value: value == null ? '' : String(value), ...attrs });
  i.addEventListener('input', () => { const v = parseInt(i.value, 10); onInput(Number.isNaN(v) ? null : v); saveSoon(); });
  return i;
}
function decimalInput(value, onInput, attrs = {}) {
  const i = h('input', { class: 'text-input num', type: 'number', inputmode: 'decimal', step: 'any', min: '0', value: value == null ? '' : String(value), ...attrs });
  i.addEventListener('input', () => { const v = parseFloat(i.value); onInput(Number.isNaN(v) ? null : Math.max(0, v)); saveSoon(); });
  return i;
}
function areaInput(value, onInput, attrs = {}) {
  const i = h('textarea', { class: 'text-input', rows: '2', ...attrs });
  i.value = value ?? '';
  i.addEventListener('input', () => { onInput(i.value); saveSoon(); });
  return i;
}

function moveItem(arr, i, d) {
  const j = i + d;
  if (j < 0 || j >= arr.length) return false;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  return true;
}

function rowControls({ onUp, onDown, onDelete, upDisabled, downDisabled, name }) {
  return h('span', { class: 'row-ctrl' },
    h('button', { class: 'icon-btn', type: 'button', disabled: upDisabled, 'aria-label': t('moveUp', { name }), onclick: onUp }, icon('up', 20)),
    h('button', { class: 'icon-btn', type: 'button', disabled: downDisabled, 'aria-label': t('moveDown', { name }), onclick: onDown }, icon('down', 20)),
    h('button', { class: 'icon-btn danger-text', type: 'button', 'aria-label': t('deleteName', { name }), onclick: onDelete }, icon('trash', 20)));
}

const statusLine = () => h('p', { class: 'save-status', 'aria-live': 'polite' }, t('autoSaves'));

// ---------- Program overview ----------
export function renderProgramEditor(el) {
  const draw = () => renderProgramEditor(el);
  const p = state.program;
  mount(el,
    pageHead(t('program'), { back: { href: '#/settings', label: t('settings') } }),
    statusLine(),
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('daysInOrder')),
      h('p', { class: 'fine' }, t('daysOrderHelp')),
      p.days.length ? h('ol', { class: 'edit-list' }, p.days.map((d, i) => h('li', { class: 'edit-item' },
        h('a', { class: 'edit-main', href: `#/program/day/${encodeURIComponent(d.id)}` },
          h('span', { class: 'edit-n' }, String(i + 1)),
          h('span', { class: 'edit-text' },
            d.weekday != null ? h('small', { class: 'opt-eyebrow' }, weekdayName(d.weekday)) : null,
            h('b', null, d.title || t('untitledDay')),
            h('small', null, d.rest ? t('restDay') : `${tn('exerciseCount', d.exercises.length)}${d.minimum.exercises.length ? ` · ${t('minimumShort')} ${tn('exerciseCount', d.minimum.exercises.length)}` : ''}`))),
        rowControls({
          name: d.title,
          upDisabled: i === 0, downDisabled: i === p.days.length - 1,
          onUp: () => { if (moveItem(p.days, i, -1)) { saveNow(); draw(); } },
          onDown: () => { if (moveItem(p.days, i, 1)) { saveNow(); draw(); } },
          onDelete: async () => { if (await deleteDay(d)) draw(); }
        })))) : emptyState(t('noDaysBody')),
      h('button', {
        class: 'btn btn-secondary btn-big', type: 'button',
        onclick: () => {
          const d = { id: uid('d'), weekday: null, rest: false, title: t('newDayTitle', { n: p.days.length + 1 }), focus: [], exercises: [], minimum: { title: '', minutes: 15, exercises: [] } };
          p.days.push(d);
          saveNow();
          go(`#/program/day/${encodeURIComponent(d.id)}`);
        }
      }, icon('plus'), t('addDay'))),
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, icon('star', 20), t('weeklyGoals')),
      field(t('goalsField'), areaInput((p.goals || []).join('\n'), (v) => { p.goals = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { rows: '6' }), t('goalsHint'))),
    h('section', { class: 'card' },
      field(t('programName'), textInput(p.name, (v) => { p.name = v; }, { placeholder: t('myProgram') })),
      toggleRow({ label: t('isSampleLabel'), sub: t('isSampleSub'), checked: p.isSample, onChange: (v) => { p.isSample = v; saveNow(); } })),
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('resetProgram')),
      h('p', { class: 'fine' }, t('resetProgramSub')),
      h('button', {
        class: 'btn btn-ghost danger-text btn-block', type: 'button', disabled: !state.programCustom,
        onclick: async () => {
          const ok = await confirmSheet({ title: t('resetTitle'), message: t('resetBody'), confirmLabel: t('resetConfirm'), danger: true });
          if (!ok) return;
          await resetProgram();
          toast(t('resetDone'));
          draw();
        }
      }, t('resetProgram'))));
}

async function deleteDay(d) {
  const p = state.program;
  const ok = await confirmSheet({ title: t('deleteDayTitle'), message: t('deleteDayBody', { day: d.title || t('untitledDay') }), confirmLabel: t('delete'), danger: true });
  if (!ok) return false;
  const i = p.days.indexOf(d);
  if (i < 0) return false;
  // Keep the sequence pointing at the same "next" day.
  if (state.seq.lastDayId === d.id) { state.seq.lastDayId = i > 0 ? p.days[i - 1].id : null; save.seq(); }
  p.days.splice(i, 1);
  saveNow();
  toast(t('deleted'));
  return true;
}

// ---------- Day ----------
const findDay = (id) => state.program.days.find((d) => d.id === decodeURIComponent(id));

function exerciseList(day, listKey, list, draw) {
  return list.length ? h('ol', { class: 'edit-list' }, list.map((e, i) => h('li', { class: 'edit-item' },
    h('a', { class: 'edit-main', href: `#/program/day/${encodeURIComponent(day.id)}/${listKey}/${i}` },
      h('span', { class: 'edit-n' }, String(i + 1)),
      h('span', { class: 'edit-text' },
        h('b', null, exName(e.name) || t('untitled'), e.mark ? ` ${e.mark}` : ''),
        h('small', null, planText(e), e.core ? ` · ${t('coreShort')}` : '', e.priority ? ` · ${t('priorityShort')}` : '', e.wristLoad === 'high' ? h('span', { class: 'inline-ic' }, icon('wrist', 14), t('wristHeavyShort')) : ''))),
    rowControls({
      name: exName(e.name),
      upDisabled: i === 0, downDisabled: i === list.length - 1,
      onUp: () => { if (moveItem(list, i, -1)) { saveNow(); draw(); } },
      onDown: () => { if (moveItem(list, i, 1)) { saveNow(); draw(); } },
      onDelete: async () => {
        const ok = await confirmSheet({ title: t('deleteExerciseTitle'), message: exName(e.name) || t('untitled'), confirmLabel: t('delete'), danger: true });
        if (!ok) return;
        list.splice(i, 1); saveNow(); draw();
      }
    })))) : h('p', { class: 'fine' }, t('noExercisesYet'));
}

function addExercise(day, listKey, list) {
  const e = normalizeExercise({ name: '', sets: 3, reps: listKey === 'min' ? '12–15' : '8–12', rest: listKey === 'min' ? 30 : null });
  list.push(e);
  saveNow();
  go(`#/program/day/${encodeURIComponent(day.id)}/${listKey}/${list.length - 1}`);
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

export function renderDayEditor(el, id) {
  const day = findDay(id);
  if (!day) { go('#/program'); return; }
  const draw = () => renderDayEditor(el, id);
  const wdSel = h('select', { class: 'select', 'aria-label': t('weekdayLabel'), onchange: (ev) => { const v = ev.target.value; day.weekday = v === '' ? null : parseInt(v, 10); saveNow(); } },
    h('option', { value: '', selected: day.weekday == null }, t('weekdayNone')),
    WEEKDAYS.map((n) => h('option', { value: String(n), selected: day.weekday === n }, weekdayName(n))));
  mount(el,
    pageHead(day.title || t('untitledDay'), { back: { href: '#/program', label: t('program') }, eyebrow: day.weekday != null ? weekdayName(day.weekday) : null }),
    statusLine(),
    h('section', { class: 'card' },
      field(t('dayTitle'), textInput(day.title, (v) => { day.title = v; })),
      field(t('weekdayLabel'), wdSel),
      toggleRow({ label: t('restDayLabel'), sub: t('restDaySub'), checked: day.rest, onChange: (v) => { day.rest = v; saveNow(); draw(); } })),
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('exercises')),
      exerciseList(day, 'ex', day.exercises, draw),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => addExercise(day, 'ex', day.exercises) }, icon('plus'), t('addExercise')),
        h('button', { class: 'btn btn-soft btn-big', type: 'button', onclick: () => openLibrary(day, day.exercises, draw) }, icon('library'), t('suggestedExercises')))),
    h('details', { class: 'card more-card', open: day.minimum.exercises.length ? true : null },
      h('summary', null, h('span', { class: 'card-title' }, icon('home', 20), t('minimumVersion'))),
      h('p', { class: 'fine' }, t('minimumEditorHelp')),
      field(t('minimumTitle'), textInput(day.minimum.title, (v) => { day.minimum.title = v; }, { placeholder: day.title || t('minimumTitlePh') })),
      field(t('minutes'), numberInput(day.minimum.minutes, (v) => { day.minimum.minutes = Math.min(60, Math.max(5, v || 15)); })),
      exerciseList(day, 'min', day.minimum.exercises, draw),
      h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => addExercise(day, 'min', day.minimum.exercises) }, icon('plus'), t('addExercise'))),
    h('details', { class: 'card more-card' },
      h('summary', null, h('span', { class: 'card-title' }, t('moreOptions'))),
      field(t('focus'), textInput(day.focus.join(', '), (v) => { day.focus = v.split(',').map((s) => s.trim()).filter(Boolean); }), t('focusHint'))),
    h('button', {
      class: 'btn btn-ghost danger-text btn-block', type: 'button',
      onclick: async () => { if (await deleteDay(day)) go('#/program'); }
    }, icon('trash', 18), t('deleteDay')));
}

// ---------- Suggested exercises (optional; nothing is added without a tap) ----------
function openLibrary(day, list, draw) {
  const lang = getLang() === 'es' ? 'es' : 'en';
  // already on the day under either language's name
  const has = (it) => list.some((e) => [it.en.name, it.es.name].some((n) => norm(n) === norm(e.name)));
  const item = (it) => {
    const txt = it[lang] || it.en;
    const plan = { sets: it.sets, reps: it.reps, time: it.time || '', side: it.side || '' };
    const btn = h('button', { class: 'btn btn-primary btn-sm lib-add', type: 'button' }, icon('plus', 18), t('add'));
    const mark = () => { btn.disabled = true; btn.className = 'btn btn-secondary btn-sm lib-add'; btn.replaceChildren(icon('check', 18), t('added')); };
    if (has(it)) mark();
    btn.addEventListener('click', () => {
      if (has(it)) return;
      list.push(normalizeExercise({ name: txt.name, sets: it.sets, reps: it.reps, time: it.time, side: it.side, core: it.core, notes: txt.how }));
      saveNow();
      mark();
      toast(t('addedTo', { name: txt.name, day: day.title || t('untitledDay') }));
    });
    return h('li', { class: 'lib-item' },
      h('div', { class: 'lib-text' },
        h('b', null, txt.name),
        h('small', { class: 'lib-plan' }, planText(plan), it.core ? ` · ${t('coreShort')}` : ''),
        h('span', { class: 'lib-how' }, txt.how)),
      btn);
  };
  openSheet({
    title: t('suggestedExercises'),
    className: 'sheet-tall',
    onClose: () => draw(),
    body: h('div', null,
      h('p', { class: 'muted' }, t('libraryHelp', { day: day.title || t('untitledDay') })),
      LIBRARY.map((g) => h('section', { class: 'lib-group' },
        h('h3', { class: 'lib-title' }, (g.label && (g.label[lang] || g.label.en)) || ''),
        g.id === 'core' ? h('p', { class: 'safety' }, icon('info', 18), h('span', null, coreNoteText())) : null,
        h('ul', { class: 'lib-list' }, g.items.map(item)))))
  });
}

// ---------- Exercise ----------
const hasHistory = (name) => state.sessions.some((s) => s.exercises.some((x) => norm(x.name) === norm(name)));

async function offerHistoryMove(oldName, newName) {
  if (!oldName || !newName || norm(oldName) === norm(newName) || !hasHistory(oldName)) return;
  const ok = await confirmSheet({
    title: t('moveHistoryTitle'),
    message: t('moveHistoryBody', { old: oldName, name: newName }),
    confirmLabel: t('moveHistory'),
    cancelLabel: t('keepSeparate')
  });
  if (!ok) return;
  for (const s of state.sessions) {
    for (const x of s.exercises) {
      if (norm(x.name) === norm(oldName)) x.name = newName;
      if (norm(x.plannedName) === norm(oldName)) x.plannedName = newName;
    }
  }
  await save.sessions();
  toast(t('historyMoved'));
}

export function renderExerciseEditor(el, id, listKey, index) {
  const day = findDay(id);
  const list = day ? (listKey === 'min' ? day.minimum.exercises : day.exercises) : null;
  const e = list ? list[parseInt(index, 10)] : null;
  if (!e) { go(day ? `#/program/day/${encodeURIComponent(day.id)}` : '#/program'); return; }
  const draw = () => renderExerciseEditor(el, id, listKey, index);
  const dayHref = `#/program/day/${encodeURIComponent(day.id)}`;
  const lift = !e.core && !e.time;
  const u = state.settings.unit;

  // Renaming: offer to move the history logged under the old name.
  let known = e.name;
  // Shown in the chosen language; the saved name changes only if something is typed in the field.
  const nameInput = textInput(exName(e.name), (v) => { e.name = v; }, { placeholder: t('exerciseNamePh') });
  nameInput.addEventListener('change', async () => {
    const was = known;
    known = e.name.trim();
    await offerHistoryMove(was, known);
  });

  const swapRows = h('div', { class: 'swap-rows' }, e.swaps.map((s, i) => h('div', { class: 'swap-row' },
    textInput(exName(s.name), (v) => { s.name = v; }, { placeholder: t('swapName'), 'aria-label': t('swapN', { n: i + 1 }) }),
    h('div', { class: 'swap-row-ctrl' },
      h('label', { class: 'check' },
        (() => { const c = h('input', { type: 'checkbox', checked: s.wristFriendly }); c.addEventListener('change', () => { s.wristFriendly = c.checked; saveNow(); }); return c; })(),
        icon('wrist', 16), t('wristFriendly')),
      h('button', { class: 'icon-btn danger-text', type: 'button', 'aria-label': t('removeSwap', { name: exName(s.name) }), onclick: () => { e.swaps.splice(i, 1); saveNow(); draw(); } }, icon('trash', 18))))));

  const tipField = field(t('wristTip'), areaInput(e.wristTip, (v) => { e.wristTip = v; }, { placeholder: t('wristTipPh') }));
  tipField.hidden = e.wristLoad === 'none';

  const st = e.start || null;
  const setStart = (k, v) => {
    const cur = e.start || { weight: 0, reps: 0, unit: u };
    cur[k] = v ?? 0;
    e.start = cur.weight > 0 || cur.reps > 0 ? cur : null;
  };
  const rangeLabel = e.time === 'min' ? t('minutesRangeLabel') : e.time === 'sec' ? t('secondsRangeLabel') : t('repsLabel');

  mount(el,
    pageHead(exName(e.name) || t('untitled'), { back: { href: dayHref, label: day.title || t('untitledDay') }, eyebrow: listKey === 'min' ? t('minimumVersion') : t('exercise') }),
    statusLine(),
    h('section', { class: 'card' },
      field(t('exerciseName'), nameInput),
      h('div', { class: 'grid-2' },
        field(t('setsLabel'), numberInput(e.sets, (v) => { e.sets = Math.min(20, Math.max(1, v || 1)); })),
        field(rangeLabel, textInput(e.reps, (v) => { e.reps = v.trim() || '8–12'; }, { placeholder: e.time ? '20–30' : '8–12' }), t('rangeHint'))),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('countedIn')),
        segmented([['', t('countReps')], ['sec', t('countSeconds')], ['min', t('countMinutes')]], e.time, (v) => { e.time = v; saveNow(); draw(); }, { label: t('countedIn') })),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('perSide')),
        segmented([['', t('sideNone')], ['leg', cap(t('eachLeg'))], ['side', cap(t('eachSide'))], ['arm', cap(t('eachArm'))]], e.side, (v) => { e.side = v; saveNow(); draw(); }, { label: t('perSide'), className: 'seg-grid' })),
      toggleRow({ label: t('coreLabel'), sub: t('coreSub'), checked: e.core, onChange: (v) => { e.core = v; saveNow(); draw(); } }),
      field(t('notesLabel'), areaInput(e.notes, (v) => { e.notes = v; }, { placeholder: t('notesPh') })),
      field(t('markLabel'), textInput(e.mark, (v) => { e.mark = v.trim(); }), t('markHint'))),
    lift ? h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('weightsTitle')),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('stepForThis')),
        segmented([[5, `5 ${u}`], [10, `10 ${u}`]], e.step || state.settings.weightStep, (v) => { e.step = v; saveNow(); draw(); }, { label: t('stepForThis'), className: 'seg-sm' }),
        h('small', { class: 'field-hint' }, t('stepForThisHint', { u }))),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('startingPoint')),
        h('div', { class: 'grid-2' },
          field(`${t('weight')} (${st ? st.unit : u})`, decimalInput(st ? st.weight : null, (v) => setStart('weight', v))),
          field(t('reps'), numberInput(st ? st.reps : null, (v) => setStart('reps', v)))),
        h('small', { class: 'field-hint' }, t('startingPointHint')))) : null,
    h('details', { class: 'card more-card' },
      h('summary', null, h('span', { class: 'card-title' }, t('moreOptions'))),
      field(t('restLabel'), numberInput(e.rest, (v) => { e.rest = v; }, { placeholder: String(state.settings.defaultRest) }), t('restHint', { n: state.settings.defaultRest })),
      field(t('groupLabel'), textInput(e.group, (v) => { e.group = v; }, { placeholder: t('groupPh') })),
      listKey === 'ex' ? toggleRow({ label: t('priorityLabel'), sub: t('prioritySub'), checked: e.priority, onChange: (v) => { e.priority = v; saveNow(); } }) : null,
      h('h3', { class: 'sub-title' }, icon('swap', 18), t('swaps')),
      h('p', { class: 'fine' }, t('swapsHelp')),
      swapRows,
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { e.swaps.push({ name: '', wristFriendly: false }); saveNow(); draw(); } }, icon('plus', 18), t('addSwap')),
      h('h3', { class: 'sub-title' }, icon('wrist', 18), t('wristLoad')),
      segmented([['none', t('wl_none')], ['low', t('wl_low')], ['high', t('wl_high')]], e.wristLoad, (v) => { e.wristLoad = v; saveNow(); draw(); }, { label: t('wristLoad') }),
      h('p', { class: 'fine' }, t('wristLoadHelp')),
      tipField),
    h('div', { class: 'btn-col' },
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => { e.swaps = e.swaps.filter((s) => s.name.trim()); saveNow(); go(dayHref); } }, icon('check'), t('done')),
      h('button', {
        class: 'btn btn-ghost danger-text', type: 'button',
        onclick: async () => {
          const ok = await confirmSheet({ title: t('deleteExerciseTitle'), message: exName(e.name) || t('untitled'), confirmLabel: t('delete'), danger: true });
          if (!ok) return;
          list.splice(list.indexOf(e), 1); saveNow(); go(dayHref);
        }
      }, icon('trash', 18), t('deleteExercise'))));
}
