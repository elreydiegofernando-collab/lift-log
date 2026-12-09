// Progress: history (with edit/delete), per-exercise chart, records, weekly consistency.
import { h, mount, confirmSheet, toast, go, segmented, pageHead, emptyState, field } from '../ui.js';
import { t, tn } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save } from '../state.js';
import { isLift, exerciseHistory, loggedExerciseNames, allRecords, weeklyHistory, streaks, sessionKind, dayKey, fromDayKey, weekStatus, weekStart, startFor, convertWeight, e1rm, norm, addDays } from '../logic.js';
import { fmtDate, fmtDay, fmtShortDate, fmtNum, fmtMinutes, fmtSets, fmtTime, fmtDuration, unitLabel, timeSuf, energyLabel, goalLabel, weekdayName, bwText } from '../format.js';
import { exName } from '../names.js';
import { lineChart, barChart } from '../charts.js';
import { weekStrip } from './week.js';

let tab = 'history';
let chartName = null;
let chartMetric = 'weight';
let editing = null;

export function renderProgress(el) {
  const draw = () => renderProgress(el);
  mount(el, 
    pageHead(t('progress')),
    segmented([['history', t('history')], ['charts', t('charts')], ['records', t('records')], ['weeks', t('weeks')]], tab,
      (v) => { tab = v; draw(); }, { label: t('progress'), className: 'seg-tabs' }),
    tab === 'history' ? historyTab() : tab === 'charts' ? chartsTab(draw) : tab === 'records' ? recordsTab() : weeksTab());
}

const countSets = (s) => s.exercises.reduce((n, e) => n + (e.skipped ? 0 : e.sets.length), 0);

function historyTab() {
  const list = [...state.sessions].reverse();
  if (!list.length) return emptyState(t('noSessionsYet'));
  return h('ul', { class: 'hist-list' }, list.map((s) => h('li', null,
    h('a', { class: 'hist-item', href: '#/history/' + s.id },
      h('span', { class: 'hist-date' },
        h('span', { class: 'hist-dow' }, fmtDate(s.startedAt, { weekday: 'short' })),
        h('span', { class: 'hist-dnum' }, fmtDate(s.startedAt, { day: 'numeric' })),
        h('span', { class: 'hist-mon' }, fmtDate(s.startedAt, { month: 'short' }))),
      h('span', { class: 'hist-main' },
        h('b', null, s.dayTitle),
        h('small', null, s.checkOff ? t('markedDoneShort') : [fmtMinutes((s.finishedAt || s.startedAt) - s.startedAt), tn('setsCount', countSets(s))].join(' · '))),
      sessionKind(s) === 'minimum' ? h('span', { class: 'tag tag-accent2' }, t('minimumTag')) : null,
      icon('next', 18)))));
}

// Exercises to chart: the program's (in program order) that have a starting point or a log, then anything else logged.
function progressNames() {
  const logged = loggedExerciseNames();
  const loggedKeys = new Set(logged.map(norm));
  const seen = new Map();
  for (const d of state.program.days) {
    for (const e of d.exercises) {
      const k = norm(e.name);
      if (e.name && !seen.has(k) && (e.start || loggedKeys.has(k))) seen.set(k, e.name);
    }
  }
  for (const n of logged) { const k = norm(n); if (!seen.has(k)) seen.set(k, n); }
  return [...seen.values()];
}

// The starting point first (it has no date), then one entry per workout.
function progressEntries(name) {
  const unit = state.settings.unit;
  const out = [];
  const st = startFor(name);
  if (st) {
    const w = convertWeight(st.weight || 0, st.unit || 'lb', unit);
    const set = { weight: w, reps: st.reps || 0 };
    out.push({ isStart: true, lift: true, sets: [set], heavy: set, e1rm: e1rm(w, set.reps), e1rmSet: set, bestReps: set.reps, weighted: w > 0, isTime: false, timeUnit: '' });
  }
  return out.concat(exerciseHistory(name));
}

function chartsTab(draw) {
  const names = progressNames();
  if (!names.length) return emptyState(t('noChartData'));
  if (!chartName || !names.includes(chartName)) chartName = names[0];
  const entries = progressEntries(chartName);
  const isTime = entries.some((x) => x.isTime);
  const timeUnit = (entries.find((x) => x.isTime) || {}).timeUnit || (isTime ? 'sec' : '');
  const weighted = !isTime && entries.some((x) => x.weighted);
  const metric = weighted ? chartMetric : 'reps';
  const u = unitLabel();
  const valueOf = (x) => (metric === 'e1rm' ? x.e1rm : metric === 'weight' ? (x.heavy ? x.heavy.weight : 0) : x.bestReps);
  const labelOf = (x) => (x.isStart ? t('startShort') : fmtShortDate(x.ts));
  // One step per entry (not by date), so the starting point needs no date.
  const points = entries.map((x, i) => ({ x: i, y: Math.round(valueOf(x) * 10) / 10 })).filter((p) => p.y > 0);
  const n = entries.length;
  const xTicks = n <= 1 ? [0] : n === 2 ? [0, 1] : [0, Math.round((n - 1) / 2), n - 1];
  const unitText = metric === 'reps' ? (timeUnit === 'min' ? t('minUnit') : isTime ? t('secondsShort') : t('repsShort')) : u;
  const select = h('select', { class: 'select', onchange: (e) => { chartName = e.target.value; draw(); } },
    names.map((nm) => h('option', { value: nm, selected: nm === chartName }, exName(nm))));
  const bestV = Math.max(...points.map((p) => p.y), 0);
  const bestText = (x) => (weighted && x.heavy && x.heavy.weight > 0
    ? `${fmtNum(x.heavy.weight, 2)} ${u} × ${x.heavy.reps}`
    : x.lift && !x.isTime ? `${bwText()} × ${x.bestReps}`
      : `${x.bestReps}${timeUnit ? timeSuf(timeUnit) : ` ${t('repsShort')}`}`);
  return h('div', null,
    field(t('exercise'), select),
    weighted ? segmented([['weight', t('bestSetTab')], ['e1rm', t('est1rm')]], metric, (v) => { chartMetric = v; draw(); }, { label: t('chartMetric') }) : null,
    h('section', { class: 'card chart-card' },
      h('div', { class: 'chart-head' },
        h('span', { class: 'chart-title' }, metric === 'e1rm' ? t('est1rmLong') : metric === 'weight' ? t('bestWeight') : (isTime ? t('longestHold') : t('mostReps'))),
        h('span', { class: 'chart-best' }, `${t('best')}: ${fmtNum(bestV, 1)} ${unitText}`)),
      lineChart({
        series: [{ points, cls: 'chart-line', dots: true, area: true }], fmtY: (v) => fmtNum(v, 0),
        fmtX: (x) => (entries[x] ? labelOf(entries[x]) : ''), xPad: 0.5, xTicks,
        label: `${chartName}: ${t('best')} ${fmtNum(bestV, 1)} ${unitText}`
      }),
      metric === 'e1rm' ? h('p', { class: 'fine' }, t('epleyNote')) : null),
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('bestSetEachTime')),
      h('ul', { class: 'sum-list best-list' }, [...entries].reverse().slice(0, 12).map((x) => h('li', null,
        h('span', { class: 'sum-name' }, x.isStart ? t('startingPoint') : fmtDay(x.ts)),
        h('span', { class: 'sum-sets' }, h('b', null, bestText(x)), x.isStart ? null : h('small', null, fmtSets(x.sets, x.timeUnit || x.isTime, undefined, x.lift))))))));
}

function recordsTab() {
  const recs = allRecords();
  if (!recs.length) return emptyState(t('noRecordsYet'));
  const u = unitLabel();
  return h('ul', { class: 'rec-list' }, recs.map((r) => h('li', { class: 'card rec' },
    h('div', { class: 'rec-name' }, exName(r.name)),
    r.weighted ? h('div', { class: 'rec-rows' },
      h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, t('bestSet')), h('span', { class: 'kv-v' }, `${fmtNum(r.best.weight, 2)} ${u} × ${r.best.reps}`, h('small', null, ` · ${t('est1rmShort')} ${fmtNum(r.best.e1rm, 0)} · ${fmtShortDate(r.best.ts)}`))),
      h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, t('heaviest')), h('span', { class: 'kv-v' }, `${fmtNum(r.heavy.weight, 2)} ${u} × ${r.heavy.reps}`, h('small', null, ` · ${fmtShortDate(r.heavy.ts)}`))))
      : h('div', { class: 'rec-rows' },
        h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, r.reps.isTime ? t('longestHold') : t('mostReps')), h('span', { class: 'kv-v' }, `${r.reps.reps}${timeSuf(r.reps.timeUnit || r.reps.isTime)}`, h('small', null, ` · ${fmtShortDate(r.reps.ts)}`)))))));
}

function weeksTab() {
  const target = state.settings.weeklyTarget;
  const { current, best } = streaks();
  const weeks = weeklyHistory(12);
  const ws = weekStatus();
  // Average over finished weeks since the first logged workout (empty weeks before that do not count).
  const first = state.sessions.length ? weekStart(new Date(state.sessions[0].startedAt)).getTime() : Infinity;
  const finished = weeks.slice(0, -1).filter((w) => w.start.getTime() >= first);
  const avg = finished.length ? finished.reduce((a, w) => a + w.credit, 0) / finished.length : ws.done;
  return h('div', null,
    h('div', { class: 'stat-grid' },
      h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, String(current)), h('span', { class: 'stat-k' }, tn('streakWeeks', current))),
      h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, String(best)), h('span', { class: 'stat-k' }, t('bestStreak'))),
      h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, fmtNum(ws.done, 1)), h('span', { class: 'stat-k' }, t('thisWeekOf', { target })))),
    h('section', { class: 'card chart-card' },
      h('div', { class: 'chart-head' }, h('span', { class: 'chart-title' }, t('sessionsPerWeek')), h('span', { class: 'chart-best' }, `${t('average')}: ${fmtNum(avg, 1)}`)),
      barChart({ bars: weeks, target, fmtX: fmtShortDate, label: t('sessionsPerWeek') }),
      h('p', { class: 'legend' },
        h('span', { class: 'sw sw-full' }), t('fullSession'),
        h('span', { class: 'sw sw-half' }), t('minimumHalf'),
        h('span', { class: 'sw sw-target' }), t('targetLine', { n: target }))),
    h('p', { class: 'fine' }, t('streakExplain', { n: target })),
    daysGrid());
}

// Which days were trained, the last 8 weeks (newest first), Monday to Sunday.
function daysGrid() {
  const ws = weekStart();
  const head = h('div', { class: 'wk-row wk-row-head', 'aria-hidden': 'true' }, h('span', { class: 'wk-row-l' }, ''),
    h('div', { class: 'wd-strip sm' }, [0, 1, 2, 3, 4, 5, 6].map((i) => h('span', { class: 'wd' }, h('span', { class: 'wd-l' }, weekdayName(addDays(ws, i).getDay(), 'narrow'))))));
  const rows = [];
  for (let i = 0; i < 8; i++) {
    const start = addDays(ws, -7 * i);
    rows.push(h('div', { class: 'wk-row' }, h('span', { class: 'wk-row-l' }, i === 0 ? t('thisWeek') : fmtShortDate(start)), weekStrip(start, { small: true })));
  }
  return h('section', { class: 'card' },
    h('h2', { class: 'card-title' }, t('daysTrained')),
    head, rows,
    h('p', { class: 'legend' }, h('span', { class: 'sw sw-full' }), t('fullSession'), h('span', { class: 'sw sw-half' }), t('minimumHalf')));
}

// ---------- Session detail, edit, delete ----------
export function renderSessionDetail(el, id) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) { go('#/progress'); return; }
  if (editing && editing.id !== id) editing = null;
  const draw = () => renderSessionDetail(el, id);
  const back = { href: '#/progress', label: t('progress') };
  if (editing) { mount(el, pageHead(t('editSession'), { back }), editView(editing, draw)); return; }

  const sets = countSets(s);
  mount(el, 
    pageHead(s.dayTitle, { back, eyebrow: `${fmtDay(s.startedAt)} · ${fmtTime(s.startedAt)}` }),
    h('div', { class: 'stat-grid' },
      h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, fmtDuration((s.finishedAt || s.startedAt) - s.startedAt)), h('span', { class: 'stat-k' }, t('time'))),
      h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, String(sets)), h('span', { class: 'stat-k' }, t('sets'))),
      h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, sessionKind(s) === 'minimum' ? t('minimumTag') : t('fullSession')), h('span', { class: 'stat-k' }, t('type')))),
    s.energy ? h('p', { class: 'fine' }, `${t('energy')}: ${energyLabel(s.energy)} · ${t('goal')}: ${goalLabel(s.goal)}`) : null,
    s.checkOff ? h('p', { class: 'fine' }, icon('check', 16), t('markedDoneShort')) : null,
    s.wristMode ? h('p', { class: 'fine' }, icon('wrist', 16), t('wristModeWasOn')) : null,
    s.combinedDayTitle ? h('p', { class: 'fine' }, t('combinedWith', { day: s.combinedDayTitle })) : null,
    s.exercises.map((e) => h('section', { class: 'card ex-detail' + (e.skipped ? ' skip' : '') },
      h('div', { class: 'ex-detail-head' },
        h('b', null, exName(e.name)),
        e.skipped ? h('span', { class: 'tag' }, t('skipped')) : null,
        e.swapped ? h('span', { class: 'tag' }, t('swappedFrom', { name: exName(e.plannedName) })) : null),
      e.sets.length ? h('ol', { class: 'set-lines' }, e.sets.map((x) => h('li', null,
        h('span', null, x.weight ? `${fmtNum(x.weight, 2)} ${s.unit} × ${x.reps}${timeSuf(e.timeUnit || e.isTime)}`
          : isLift(e) ? `${bwText()} × ${x.reps}`
            : `${x.reps}${e.isTime ? timeSuf(e.timeUnit || e.isTime) : ` ${t('repsShort')}`}`),
        x.note ? h('small', null, x.note) : null))) : null,
      e.note ? h('p', { class: 'fine' }, icon('note', 14), e.note) : null)),
    h('div', { class: 'btn-col' },
      h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => { editing = JSON.parse(JSON.stringify(s)); draw(); } }, icon('edit'), t('edit')),
      h('button', {
        class: 'btn btn-ghost danger-text', type: 'button',
        onclick: async () => {
          const ok = await confirmSheet({ title: t('deleteSessionTitle'), message: t('deleteSessionBody', { day: s.dayTitle, date: fmtDay(s.startedAt) }), confirmLabel: t('delete'), danger: true });
          if (!ok) return;
          state.sessions = state.sessions.filter((x) => x.id !== s.id);
          await save.sessions();
          toast(t('sessionDeleted'));
          go('#/progress');
        }
      }, icon('trash', 18), t('deleteSession'))));
}

// bw: a weight of 0 shows as "BW" (the empty field's hint) instead of "0"; the stored value stays 0.
function numInput(value, onInput, { decimal = true, label = '', bw = false } = {}) {
  const i = h('input', {
    class: 'num-input', type: 'number', inputmode: decimal ? 'decimal' : 'numeric', step: 'any', min: '0',
    value: bw && !(value > 0) ? '' : String(value ?? ''), placeholder: bw ? bwText() : null, 'aria-label': label
  });
  i.addEventListener('input', () => { const v = parseFloat(i.value); onInput(Number.isNaN(v) ? 0 : Math.max(0, v)); });
  return i;
}

function editView(e, draw) {
  const date = h('input', { class: 'text-input', type: 'date', value: dayKey(e.startedAt) });
  date.addEventListener('change', () => {
    if (!date.value) return;
    const d = fromDayKey(date.value);
    const old = new Date(e.startedAt);
    d.setHours(old.getHours(), old.getMinutes(), old.getSeconds(), 0);
    const delta = d.getTime() - e.startedAt;
    e.startedAt += delta;
    if (e.finishedAt) e.finishedAt += delta;
  });
  const title = h('input', { class: 'text-input', type: 'text', value: e.dayTitle });
  title.addEventListener('input', () => { e.dayTitle = title.value; });
  return h('div', null,
    field(t('date'), date),
    field(t('workoutName'), title),
    e.exercises.map((ex) => {
      // Shown in the chosen language; the saved name changes only if something is typed in the field.
      const name = h('input', { class: 'text-input', type: 'text', value: exName(ex.name), 'aria-label': t('exerciseName') });
      name.addEventListener('input', () => { ex.name = name.value; });
      const note = h('textarea', { class: 'text-input', rows: '2', placeholder: t('exerciseNote') });
      note.value = ex.note || '';
      note.addEventListener('input', () => { ex.note = note.value; });
      return h('section', { class: 'card ex-edit' },
        name,
        h('div', { class: 'set-edit-head', 'aria-hidden': 'true' }, h('span', null, '#'), h('span', null, `${t('weight')} (${e.unit})`), h('span', null, ex.timeUnit === 'min' ? t('minutes') : ex.isTime ? t('seconds') : t('reps')), h('span', null, '')),
        ex.sets.map((x, i) => {
          const setNote = h('input', { class: 'text-input set-note-input', type: 'text', value: x.note || '', placeholder: t('setNote'), 'aria-label': `${t('setN', { n: i + 1 })} ${t('setNote')}`, autocomplete: 'off' });
          setNote.addEventListener('input', () => { x.note = setNote.value; });
          return h('div', { class: 'set-edit-wrap' },
            h('div', { class: 'set-edit' },
              h('span', { class: 'set-edit-n' }, String(i + 1)),
              numInput(x.weight, (v) => { x.weight = v; }, { bw: true, label: `${t('setN', { n: i + 1 })} ${t('weight')}` }),
              numInput(x.reps, (v) => { x.reps = Math.round(v); }, { decimal: false, label: `${t('setN', { n: i + 1 })} ${t('reps')}` }),
              h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('removeSetN', { n: i + 1 }), onclick: () => { ex.sets.splice(i, 1); ex.skipped = !ex.sets.length; draw(); } }, icon('trash', 18))),
            setNote);
        }),
        h('button', {
          class: 'btn btn-ghost btn-sm', type: 'button',
          onclick: () => { const p = ex.sets[ex.sets.length - 1]; ex.sets.push({ weight: p ? p.weight : 0, reps: p ? p.reps : 10, note: '', done: true }); ex.skipped = false; draw(); }
        }, icon('plus', 18), t('addSet')),
        note);
    }),
    h('div', { class: 'btn-col sticky-actions' },
      h('button', {
        class: 'btn btn-primary btn-big', type: 'button',
        onclick: async () => {
          e.exercises.forEach((ex) => {
            ex.name = ex.name.trim() || ex.plannedName || t('untitled');
            ex.skipped = !ex.sets.length;
            ex.sets.forEach((x) => { x.note = String(x.note || '').trim(); });
          });
          e.dayTitle = e.dayTitle.trim() || e.baseDayTitle || t('untitledDay');
          const i = state.sessions.findIndex((x) => x.id === e.id);
          if (i >= 0) state.sessions[i] = e;
          editing = null;
          await save.sessions();
          toast(t('saved'));
          draw();
        }
      }, t('saveChanges')),
      h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => { editing = null; draw(); } }, t('cancel'))));
}
