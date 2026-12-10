// Workout: one exercise at a time, big steppers, rest timer, swaps, wrist care, finish + summary.
import { h, mount, openSheet, confirmSheet, toast, go, debounce, energyChoices } from '../ui.js';
import { t, tn } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save, uid, MACHINE_FIELDS, MACHINE_MAX, machineFor, setMachine } from '../state.js';
import { sessionKind, norm, round, restFor, sessionPRs, weekStatus, isLift, stepFor, lastPerformance } from '../logic.js';
import { fmtSets, fmtNum, fmtClock, fmtDuration, fmtDay, unitLabel, planTextOf, timeSuf, energyLabel, goalLabel, sideText, bwText, coreNoteText } from '../format.js';
import { exportBackup } from './settings.js';
import { exName, exHow } from '../names.js';
import { prefill, refillAll, suggestFor, finishSession, discardActive, startRest, newSetFor } from '../session.js';
import { unlockAudio, keepAwake } from '../timer.js';

let root = null;
const saveSoon = debounce(() => save.active(), 400);

const firstUndone = (ex) => ex.sets.findIndex((s) => !s.done);
const openWork = (e) => !e.skipped && e.sets.some((s) => !s.done);

export function renderWorkout(el) {
  root = el;
  if (!state.active) { go('#/today'); return; }
  keepAwake();
  draw();
}

function draw() {
  const a = state.active;
  if (!a || !root) return;
  if (a.cur >= a.exercises.length) a.cur = Math.max(0, a.exercises.length - 1);
  const ex = a.exercises[a.cur];
  if (ex && (ex.sel == null || (ex.sel >= 0 && !ex.sets[ex.sel]))) ex.sel = firstUndone(ex);
  root.replaceChildren(header(a), ex ? exerciseView(a, ex) : h('p', { class: 'empty' }, t('noExercises')));
}

function header(a) {
  const sub = [a.type === 'minimum' ? t('minimumTag') : null, a.wristMode ? t('wristModeTag') : null].filter(Boolean);
  return h('header', { class: 'wk-head' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('backToToday'), onclick: () => go('#/today') }, icon('back')),
    h('div', { class: 'wk-head-mid' },
      h('div', { class: 'wk-title' }, a.dayTitle),
      h('div', { class: 'wk-sub' },
        icon('timer', 14),
        h('span', { class: 'elapsed', 'data-start': String(a.startedAt) }, fmtDuration(Date.now() - a.startedAt)),
        sub.length ? ' · ' + sub.join(' · ') : '')),
    h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: onFinish }, t('finish')));
}

function exerciseView(a, ex) {
  const kind = sessionKind(a);
  const { last, sug } = suggestFor(ex, kind, a);
  const lift = isLift(ex);
  // What was really done last time (not the starting point), set by set; none when there is no history.
  const prior = lastPerformance(ex.name, kind, { excludeId: a.id, start: null });
  const tags = [
    ex.group ? h('span', { class: 'tag' }, ex.group) : null,
    ex.core ? h('span', { class: 'tag tag-core' }, t('coreTag')) : null,
    ex.extraFrom ? h('span', { class: 'tag tag-accent2' }, t('extraFrom', { day: ex.extraFrom })) : null,
    ex.wristSwapped ? h('span', { class: 'tag tag-wrist' }, icon('wrist', 14), t('wristSwapTag')) : null,
    ex.swapped && !ex.wristSwapped ? h('span', { class: 'tag' }, t('swappedFrom', { name: exName(ex.plannedName) })) : null
  ].filter(Boolean);
  const lastLabel = last && last.start ? t('startingPoint') : last && last.skippedLow ? t('lastNormalDay') : t('lastTime');
  const lastValue = !last ? (lift ? t('noHistory') : t('nothingYet'))
    : last.start ? (last.sets[0].weight > 0 ? t('sugMain', { w: fmtNum(last.sets[0].weight, 2), u: unitLabel(), reps: last.sets[0].reps }) : t('sugBw', { reps: last.sets[0].reps }))
      : fmtSets(last.sets, ex.timeUnit || ex.isTime, undefined, lift);
  return h('div', { class: 'wk' },
    h('button', { class: 'wk-progress', type: 'button', onclick: openList, 'aria-label': t('exercises') },
      h('span', { class: 'wk-progress-text' }, t('exerciseNofM', { n: a.cur + 1, m: a.exercises.length })),
      h('span', { class: 'wk-pips', 'aria-hidden': 'true' }, a.exercises.map((e, i) => h('span', {
        class: 'pip' + (i === a.cur ? ' cur' : '') + (e.skipped ? ' skip' : !openWork(e) ? ' done' : '')
      }))),
      icon('list', 20)),
    kind === 'full' ? energyChip(a) : null,
    h('section', { class: 'card wk-card' + (ex.skipped ? ' is-skipped' : '') },
      tags.length ? h('div', { class: 'tags' }, tags) : null,
      h('h1', { class: 'wk-name' }, exName(ex.name) || t('untitled'), ex.mark ? h('span', { class: 'mark', title: t('markLabel') }, ' ' + ex.mark) : null),
      h('p', { class: 'wk-plan' }, ex.timeUnit === 'min' ? planTextOf(ex) : `${planTextOf(ex)} · ${t('restShort', { time: fmtClock(restFor(ex)) })}`),
      ex.wristLoad === 'high' ? h('button', { class: 'wrist-chip', type: 'button', onclick: () => openWrist(ex) },
        icon('wrist', 18), h('span', null, ex.wristTip ? t('wristTipShort') : t('wristCare')), icon('next', 16)) : null,
      ex.planNotes && !ex.swapped ? h('p', { class: 'wk-notes' }, exHow(ex.planNotes)) : null,
      ex.core ? h('p', { class: 'safety' }, icon('info', 18), h('span', null, coreNoteText())) : null,
      h('div', { class: 'wk-last' },
        h('div', { class: 'kv' }, h('span', { class: 'kv-k' }, lastLabel), h('span', { class: 'kv-v' }, lastValue)),
        prior ? lastSetsRow(ex, prior) : null,
        lift ? (sug ? suggestionView(ex, sug) : null) : asWrittenView(a, ex)),
      ex.note ? h('p', { class: 'wk-exnote' }, icon('note', 16), h('span', null, ex.note)) : null),
    machineBox(ex),
    ex.skipped ? skippedPanel(ex) : setsPanel(a, ex),
    h('div', { class: 'action-row' },
      h('button', { class: 'act', type: 'button', onclick: () => openSwap(ex) }, icon('swap'), h('span', null, t('swap'))),
      ex.skipped ? null : h('button', { class: 'act', type: 'button', onclick: () => skip(ex) }, icon('skip'), h('span', null, t('skip'))),
      h('button', { class: 'act', type: 'button', onclick: () => openExNote(ex) }, icon('note'), h('span', null, t('note'))),
      ex.plannedWristLoad === 'high' ? h('button', { class: 'act', type: 'button', onclick: () => openWrist(ex) }, icon('wrist'), h('span', null, t('wrist'))) : null),
    h('div', { class: 'nav-row' },
      h('button', { class: 'btn btn-secondary', type: 'button', disabled: a.cur === 0, onclick: () => moveTo(a.cur - 1) }, icon('back', 18), t('prev')),
      h('button', { class: 'btn btn-secondary', type: 'button', disabled: a.cur >= a.exercises.length - 1, onclick: () => moveTo(a.cur + 1) }, t('next'), icon('next', 18))));
}

// Last time's sets for this exercise, each as weight x reps (plain numbers).
function lastSetsRow(ex, prior) {
  const anyWeight = isLift(ex) && prior.sets.some((s) => s.weight > 0);
  return h('div', { class: 'kv' },
    h('span', { class: 'kv-k' }, t('lastBySet')),
    h('span', { class: 'last-sets' },
      prior.sets.map((s) => h('span', { class: 'set-pill' }, setShort(s, ex))),
      anyWeight ? h('span', { class: 'set-pill-unit' }, unitLabel()) : null));
}

// Machine settings (Seat, Pad, Other) saved per exercise. Hidden until one is added; edited right here.
let msOpenFor = null;
function machineBox(ex) {
  const cur = machineFor(ex.name) || {};
  const filled = MACHINE_FIELDS.filter((f) => cur[f]);
  const editing = msOpenFor === ex.id;
  const shown = editing ? MACHINE_FIELDS : filled;
  const label = { seat: t('msSeat'), pad: t('msPad'), other: t('msOther') };
  const openAdd = () => {
    msOpenFor = ex.id;
    draw();
    const inputs = root ? [...root.querySelectorAll('.ms-box input')] : [];
    try { (inputs.find((i) => !i.value) || inputs[0])?.focus(); } catch { /* ignore */ }
  };
  if (!shown.length) {
    return h('div', { class: 'ms-link' },
      h('button', { class: 'link-btn ms-add', type: 'button', onclick: openAdd }, icon('plus', 18), t('msAdd')));
  }
  return h('section', { class: 'card ms-box', 'aria-label': t('msTitle') },
    h('p', { class: 'ms-head' }, t('msTitle')),
    h('div', { class: 'ms-fields' }, shown.map((f) => {
      const input = h('input', {
        class: 'text-input', type: 'text', value: cur[f] || '', maxlength: String(MACHINE_MAX),
        autocomplete: 'off', enterkeyhint: 'done', 'aria-label': `${t('msTitle')}: ${label[f]}`
      });
      input.addEventListener('input', () => { setMachine(ex.name, f, input.value); });
      return h('label', { class: 'field ms-field' }, h('span', { class: 'field-label' }, label[f]), input);
    })),
    !editing && filled.length < MACHINE_FIELDS.length
      ? h('button', { class: 'link-btn ms-add', type: 'button', onclick: openAdd }, icon('plus', 18), t('msAddMore')) : null);
}

// Energy check-in for this workout; tap to change it (open sets refill from the new suggestion).
function energyChip(a) {
  return h('button', { class: 'energy-chip', type: 'button', onclick: openEnergy, 'aria-label': `${t('energy')}: ${energyLabel(a.energy)}. ${t('change')}` },
    h('span', { class: 'energy-dot e-' + (a.energy || 'normal'), 'aria-hidden': 'true' }),
    h('span', { class: 'energy-v' }, energyLabel(a.energy), a.goal && a.goal !== 'asWritten' ? h('small', null, ` · ${goalLabel(a.goal)}`) : null),
    h('span', { class: 'energy-change' }, t('change')));
}

function openEnergy() {
  const a = state.active;
  const close = openSheet({
    title: t('energyQuestion'),
    body: h('div', null,
      energyChoices((v) => {
        close();
        if (v === a.energy) return;
        a.energy = v;
        refillAll();
        save.active();
        draw();
        toast(t('energySet', { e: energyLabel(v) }));
      }, a.energy),
      h('p', { class: 'fine' }, t('energyRefillNote')))
  });
}

function reasonText(sug) {
  const v = { ...sug.vars, u: unitLabel() };
  switch (sug.reason) {
    case 'rsUpAll': return t('rsUpAll', v);
    case 'rsUpMost': return t('rsUpMost', v);
    case 'rsLow': return t('rsLow', v);
    case 'rsHeavier': return t('rsHeavier', v);
    case 'rsLighter': return t('rsLighter', v);
    case 'rsFinishSets': return t('rsFinishSets', v);
    case 'rsBodyweight': return t('rsBodyweight', v);
    default: return t('rsSame', v);
  }
}

function suggestionView(ex, sug) {
  const u = unitLabel();
  const same = sug.reps.every((r) => r === sug.reps[0]);
  const reps = same ? String(sug.reps[0]) : sug.reps.join(', ');
  const main = sug.weight > 0 ? t('sugMain', { w: fmtNum(sug.weight, 2), u, reps }) : t('sugBw', { reps });
  const fillWith = (w) => {
    ex.sets.forEach((s, i) => { if (!s.done) { s.weight = w; s.reps = sug.reps[Math.min(i, sug.reps.length - 1)]; s.prefill = w; } });
    save.active(); draw(); toast(t('targetApplied'));
  };
  const differs = ex.sets.some((s, i) => !s.done && (s.weight !== sug.weight || s.reps !== sug.reps[Math.min(i, sug.reps.length - 1)]));
  return h('div', { class: 'suggest-box' },
    h('div', { class: 'kv suggest' },
      h('span', { class: 'kv-k' }, t('suggested')),
      h('span', { class: 'kv-v sug-main' }, main, h('small', null, ` · ${t('sugRange', { lo: sug.lo, hi: sug.hi })}`))),
    h('p', { class: 'sug-reason' }, reasonText(sug)),
    (sug.lighter || differs) ? h('div', { class: 'sug-btns' },
      differs ? h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => fillWith(sug.weight) }, t('useSuggestion')) : null,
      sug.lighter ? h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => fillWith(sug.lighter) }, t('useLighter', { w: fmtNum(sug.lighter, 2), u })) : null) : null);
}

// Core, deep core, planks and timed items: never auto-increased; shown as written.
function asWrittenView(a, ex) {
  const low = a.energy === 'low' && sessionKind(a) === 'full';
  return h('div', { class: 'suggest-box' },
    h('div', { class: 'kv suggest' }, h('span', { class: 'kv-k' }, t('suggested')), h('span', { class: 'kv-v sug-main' }, t('asWrittenPlan', { plan: planTextOf(ex) }))),
    low ? h('p', { class: 'sug-reason' }, t('lowEasierLine')) : null,
    low && !ex.skipped ? h('div', { class: 'sug-btns' },
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => openSwap(ex) }, icon('swap', 18), t('easierVersion')),
      h('button', { class: 'btn btn-soft btn-sm', type: 'button', onclick: () => skip(ex) }, icon('skip', 18), t('skipToday'))) : null);
}

// bw: a weight of 0 shows as "BW" (the empty field's hint) instead of "0"; the stored value stays 0.
function stepper({ label, value, step, decimals, onChange, bw = false }) {
  const id = 'st' + Math.random().toString(36).slice(2, 8);
  const show = (v) => (v == null || Number.isNaN(v) || (bw && !(v > 0)) ? '' : String(round(v, 2)));
  const input = h('input', { id, class: 'stepper-input', type: 'number', inputmode: decimals ? 'decimal' : 'numeric', step: 'any', min: '0', value: show(value), placeholder: bw ? bwText() : null });
  const set = (v) => { const n = Math.max(0, round(v, decimals)); input.value = show(n); onChange(n); };
  input.addEventListener('input', () => {
    const v = parseFloat(input.value);
    if (!Number.isNaN(v)) onChange(Math.max(0, v));
    else if (bw && input.value === '') onChange(0); // an emptied weight field is bodyweight
  });
  input.addEventListener('focus', () => { try { input.select(); } catch { /* ignore */ } });
  return h('div', { class: 'stepper' },
    h('label', { class: 'stepper-label', for: id }, label),
    h('div', { class: 'stepper-row' },
      h('button', { class: 'step-btn', type: 'button', 'aria-label': `${t('decrease')}: ${label}`, onclick: () => set((parseFloat(input.value) || 0) - step) }, icon('minus', 28)),
      input,
      h('button', { class: 'step-btn', type: 'button', 'aria-label': `${t('increase')}: ${label}`, onclick: () => set((parseFloat(input.value) || 0) + step) }, icon('plus', 28))));
}

function setShort(s, ex) {
  const r = `${s.reps}${timeSuf(ex.timeUnit || ex.isTime)}`;
  return s.weight ? `${fmtNum(s.weight, 2)}×${r}` : isLift(ex) ? `${bwText()}×${r}` : r;
}

function setsPanel(a, ex) {
  const chips = h('div', { class: 'set-chips' },
    ex.sets.map((s, i) => h('button', {
      class: 'set-chip' + (s.done ? ' done' : '') + (i === ex.sel ? ' sel' : ''), type: 'button',
      'aria-label': `${t('setN', { n: i + 1 })}${s.done ? ': ' + setShort(s, ex) : ''}`,
      'aria-pressed': String(i === ex.sel),
      onclick: () => { ex.sel = i; draw(); }
    }, s.done ? [icon('check', 16), h('span', null, setShort(s, ex))] : h('span', null, String(i + 1)))),
    h('button', { class: 'set-chip add', type: 'button', 'aria-label': t('addSet'), onclick: () => { ex.sets.push(newSetFor(ex)); ex.sel = ex.sets.length - 1; save.active(); draw(); } }, icon('plus', 18)));

  if (ex.sel < 0 || !ex.sets[ex.sel]) {
    const nxt = nextOpenIndex(a);
    return h('section', { class: 'card set-panel' }, chips,
      h('p', { class: 'all-done' }, icon('check', 20), t('allSetsDone')),
      nxt != null
        ? h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => moveTo(nxt) }, t('nextExercise'), icon('next'))
        : h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: onFinish }, icon('check'), t('finishWorkout')));
  }

  const s = ex.sets[ex.sel];
  return h('section', { class: 'card set-panel' }, chips,
    h('div', { class: 'set-panel-head' },
      h('h2', null, t('setNofM', { n: ex.sel + 1, m: ex.sets.length })),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => openSetNote(s) }, icon('note', 18), s.note ? t('editNote') : t('addNote'))),
    s.note ? h('p', { class: 'set-note' }, s.note) : null,
    isLift(ex) ? stepper({ label: `${t('weight')} (${unitLabel()})`, value: s.weight, step: stepFor(ex), decimals: 2, bw: true, onChange: (v) => { s.weight = v; saveSoon(); } }) : null,
    stepper({
      label: ex.timeUnit === 'min' ? t('minutes') : ex.isTime ? t('seconds') : (ex.side ? `${t('reps')} (${sideLabel(ex)})` : t('reps')),
      value: s.reps, step: ex.isTime && ex.timeUnit !== 'min' ? 5 : 1, decimals: 0, onChange: (v) => { s.reps = v; saveSoon(); }
    }),
    h('button', { class: 'btn btn-primary btn-big btn-complete', type: 'button', onclick: () => completeSet(a, ex) }, icon('check'), s.done ? t('updateSet') : t('completeSet')),
    s.done
      ? h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => { s.done = false; save.active(); draw(); } }, t('markNotDone'))
      : (ex.sets.length > 1 ? h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => { ex.sets.splice(ex.sel, 1); ex.sel = firstUndone(ex); save.active(); draw(); } }, t('removeSet')) : null));
}

const sideLabel = (ex) => sideText(ex.side);

function skippedPanel(ex) {
  return h('section', { class: 'card set-panel' },
    h('p', { class: 'muted' }, t('skippedNote')),
    h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => { ex.skipped = false; ex.sel = firstUndone(ex); save.active(); draw(); } }, t('undoSkip')));
}

function nextOpenIndex(a) {
  for (let i = a.cur + 1; i < a.exercises.length; i++) if (openWork(a.exercises[i])) return i;
  for (let i = 0; i < a.cur; i++) if (openWork(a.exercises[i])) return i;
  return null;
}

function moveTo(i) {
  const a = state.active;
  if (i < 0 || i >= a.exercises.length) return;
  a.cur = i;
  msOpenFor = null;
  const ex = a.exercises[i];
  ex.sel = firstUndone(ex);
  save.active();
  draw();
  window.scrollTo(0, 0);
}

function completeSet(a, ex) {
  unlockAudio();
  const i = ex.sel;
  const s = ex.sets[i];
  const wasDone = s.done;
  s.weight = Number(s.weight) || 0;
  s.reps = Number(s.reps) || 0;
  s.done = true;
  s.at = Date.now();
  if (!wasDone && s.weight !== s.prefill) {
    ex.sets.forEach((x, j) => { if (j > i && !x.done) { x.weight = s.weight; x.prefill = s.weight; } });
  }
  ex.sel = firstUndone(ex);
  if (!wasDone) {
    const allDone = !a.exercises.some(openWork);
    // No rest timer after an item counted in minutes.
    if (!allDone && restFor(ex) > 0 && ex.timeUnit !== 'min') { startRest(restFor(ex)); document.body.classList.add('resting'); }
  }
  save.active();
  draw();
  // Bring the set panel up under the header so the next "Complete set" sits above the rest timer.
  const panel = root.querySelector('.set-panel');
  const head = root.querySelector('.wk-head');
  if (panel) {
    const top = panel.getBoundingClientRect().top + window.scrollY - (head ? head.offsetHeight : 0) - 8;
    if (top > window.scrollY) window.scrollTo({ top, behavior: 'smooth' });
  }
}

function skip(ex) {
  const a = state.active;
  ex.skipped = true;
  const nxt = nextOpenIndex(a);
  save.active();
  toast(t('skippedToast', { name: exName(ex.name) }));
  if (nxt != null) moveTo(nxt); else draw();
}

function openList() {
  const a = state.active;
  const close = openSheet({
    title: t('exercises'),
    body: h('ol', { class: 'jump-list' }, a.exercises.map((e, i) => {
      const d = e.sets.filter((s) => s.done).length;
      const status = e.skipped ? t('skipped') : (d === e.sets.length && d > 0 ? t('done') : `${d}/${e.sets.length}`);
      return h('li', null, h('button', {
        class: 'jump-item' + (i === a.cur ? ' current' : ''), type: 'button',
        onclick: () => { close(); moveTo(i); }
      },
      h('span', { class: 'jump-n' }, String(i + 1)),
      h('span', { class: 'jump-name' }, exName(e.name) || t('untitled'), e.extraFrom ? h('small', null, t('extraFrom', { day: e.extraFrom })) : null),
      h('span', { class: 'jump-status' + (e.skipped ? ' skip' : d === e.sets.length && d > 0 ? ' done' : '') }, status)));
    }))
  });
}

function doSwap(ex, name, { wristFriendly = false, original = false } = {}) {
  const a = state.active;
  const kind = sessionKind(a);
  if (!name || norm(name) === norm(ex.name)) return;
  let target = ex;
  const done = ex.sets.filter((s) => s.done).length;
  if (done > 0) {
    // Sets already done stay under the old name; the rest move to the new exercise.
    const remaining = Math.max(1, ex.sets.length - done);
    ex.sets = ex.sets.filter((s) => s.done);
    ex.sel = -1;
    target = JSON.parse(JSON.stringify(ex));
    target.id = uid('e');
    target.note = '';
    target.sets = Array.from({ length: remaining }, () => ({ weight: 0, reps: 0, done: false, note: '' }));
    a.exercises.splice(a.cur + 1, 0, target);
    a.cur += 1;
  }
  target.name = name;
  target.swapped = norm(name) !== norm(target.plannedName);
  target.wristSwapped = !original && wristFriendly && target.plannedWristLoad === 'high';
  target.wristLoad = (!original && wristFriendly) ? 'none' : target.plannedWristLoad;
  target.skipped = false;
  target.sel = 0;
  prefill(target, kind);
  save.active();
  draw();
  toast(t('swappedTo', { name: exName(name) }));
}

function openSwap(ex) {
  const input = h('input', { class: 'text-input', type: 'text', placeholder: t('swapPlaceholder'), autocomplete: 'off', enterkeyhint: 'done' });
  const options = (ex.swaps || []).filter((o) => o.name && norm(o.name) !== norm(ex.name));
  const use = () => { const v = input.value.trim(); if (!v) { input.focus(); return; } close(); doSwap(ex, v); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') use(); });
  const close = openSheet({
    title: t('swapExercise'),
    body: h('div', null,
      h('p', { class: 'muted' }, t('swapHelp')),
      options.length ? h('div', { class: 'option-list' }, options.map((o) => h('button', {
        class: 'option', type: 'button', onclick: () => { close(); doSwap(ex, o.name, { wristFriendly: o.wristFriendly }); }
      }, h('span', { class: 'option-text' }, h('b', null, exName(o.name))),
      o.wristFriendly ? h('span', { class: 'tag tag-wrist' }, icon('wrist', 14), t('wristFriendly')) : null))) : h('p', { class: 'fine' }, t('noSwapsListed')),
      ex.swapped ? h('button', { class: 'option', type: 'button', onclick: () => { close(); doSwap(ex, ex.plannedName, { original: true }); } },
        h('span', { class: 'option-text' }, h('b', null, t('backToOriginal', { name: exName(ex.plannedName) })))) : null,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('orTypeOne')), input),
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: use }, t('useThis')))
  });
}

function openWrist(ex) {
  const wf = (ex.swaps || []).filter((s) => s.name && s.wristFriendly && norm(s.name) !== norm(ex.name));
  const close = openSheet({
    title: t('wristCare'),
    body: h('div', null,
      h('p', { class: 'wrist-tip' }, icon('wrist', 20), h('span', null, ex.wristTip || t('wristGenericTip'))),
      wf.length ? h('p', { class: 'eyebrow' }, t('wristFriendlySwaps')) : null,
      wf.length ? h('div', { class: 'option-list' }, wf.map((o) => h('button', {
        class: 'option', type: 'button', onclick: () => { close(); doSwap(ex, o.name, { wristFriendly: true }); }
      }, h('span', { class: 'option-text' }, h('b', null, exName(o.name))), icon('swap', 18)))) : h('p', { class: 'fine' }, t('noWristSwaps')),
      h('p', { class: 'fine' }, t('wristGeneral')),
      h('p', { class: 'fine' }, t('notMedical')))
  });
}

function noteSheet(title, value, onSave) {
  const ta = h('textarea', { class: 'text-input', rows: '4', placeholder: t('notePlaceholder') });
  ta.value = value || '';
  const close = openSheet({
    title,
    body: h('div', null, ta,
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => { onSave(ta.value.trim()); close(); } }, t('saveNote')))
  });
  setTimeout(() => ta.focus(), 260);
}

function openSetNote(s) {
  noteSheet(t('setNote'), s.note, (v) => { s.note = v; save.active(); draw(); });
}
function openExNote(ex) {
  noteSheet(t('exerciseNote'), ex.note, (v) => { ex.note = v; save.active(); draw(); });
}

async function onFinish() {
  const a = state.active;
  saveSoon.flush();
  const doneSets = a.exercises.reduce((n, e) => n + (e.skipped ? 0 : e.sets.filter((s) => s.done).length), 0);
  const open = a.exercises.reduce((n, e) => n + (e.skipped ? 0 : e.sets.filter((s) => !s.done).length), 0);
  if (doneSets === 0) {
    const ok = await confirmSheet({ title: t('nothingLoggedTitle'), message: t('nothingLoggedBody'), confirmLabel: t('discardWorkout'), cancelLabel: t('keepGoing'), danger: true });
    if (ok) { discardActive(); go('#/today'); }
    return;
  }
  if (open > 0) {
    const ok = await confirmSheet({ title: t('finishTitle'), message: tn('finishOpenSets', open), confirmLabel: t('finishWorkout'), cancelLabel: t('keepGoing') });
    if (!ok) return;
  }
  const s = finishSession();
  go('#/summary/' + s.id);
}

// ---------- Summary ----------
function stat(label, value) {
  return h('div', { class: 'stat' }, h('span', { class: 'stat-v' }, value), h('span', { class: 'stat-k' }, label));
}

export function prLine(p, unit) {
  if (p.kind === 'weight') return t('prWeight', { name: exName(p.name), w: fmtNum(p.weight, 2), u: unit, reps: p.reps });
  if (p.kind === 'e1rm') return t('prE1rm', { name: exName(p.name), w: fmtNum(p.weight, 2), u: unit, reps: p.reps, e: fmtNum(p.value, 0) });
  if (p.kind === 'time') return t('prTime', { name: exName(p.name), n: p.value });
  return t('prReps', { name: exName(p.name), n: p.value });
}

export function renderSummary(el, id) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) { go('#/today'); return; }
  const done = s.exercises.filter((e) => !e.skipped);
  const sets = done.reduce((n, e) => n + e.sets.length, 0);
  const vol = done.filter((e) => !e.isTime).reduce((n, e) => n + e.sets.reduce((m, x) => m + (x.weight || 0) * (x.reps || 0), 0), 0);
  const prs = sessionPRs(s);
  const ws = weekStatus();
  mount(el, 
    h('header', { class: 'page-head center' },
      h('p', { class: 'eyebrow' }, s.type === 'minimum' ? t('minimumDone') : t('workoutDone')),
      h('h1', { class: 'display' }, s.dayTitle)),
    h('div', { class: 'stat-grid' },
      stat(t('time'), fmtDuration(s.finishedAt - s.startedAt)),
      stat(t('sets'), String(sets)),
      stat(t('volume'), vol ? `${fmtNum(vol, 0)} ${s.unit}` : '-')),
    h('p', { class: 'center muted' }, t('weekDone', { done: fmtNum(ws.done, 1), target: ws.target })),
    s.type === 'minimum' ? h('p', { class: 'card note-card' }, t('minimumSummaryNote')) : null,
    s.type !== 'minimum' ? (prs.length
      ? h('section', { class: 'card pr-card' },
        h('h2', { class: 'card-title' }, icon('star', 20), t('personalRecords')),
        h('ul', { class: 'pr-list' }, prs.map((p) => h('li', null, prLine(p, s.unit)))))
      : h('p', { class: 'center fine' }, t('noPrsThisTime'))) : null,
    h('section', { class: 'card' },
      h('ul', { class: 'sum-list' }, s.exercises.map((e) => h('li', { class: e.skipped ? 'skip' : '' },
        h('span', { class: 'sum-name' }, exName(e.name)),
        h('span', { class: 'sum-sets' }, e.skipped ? t('skipped') : fmtSets(e.sets, e.timeUnit || e.isTime, s.unit, isLift(e))))))),
    h('div', { class: 'summary-backup' },
      h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => { exportBackup(() => renderSummary(el, id)); } }, icon('download'), t('backupNow')),
      h('p', { class: 'fine center' }, state.flags.lastExport ? t('lastBackup', { date: fmtDay(state.flags.lastExport) }) : t('noBackupYet'))),
    h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => go('#/today') }, t('done')),
    h('a', { class: 'btn btn-ghost btn-block feedback-link', href: '#/feedback' }, icon('idea', 20), t('feedbackLink')));
}
