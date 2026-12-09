// Starting, saving and finishing a workout session.
import { state, save, uid } from './state.js';
import { lastPerformance, parseReps, priorityLifts, sessionKind, isLift, recommend, norm } from './logic.js';
import { releaseAwake } from './timer.js';

const blankSet = () => ({ weight: 0, reps: 0, done: false, note: '' });

// The starting point counts only while the exercise is the planned one (a swap has its own history).
export const startOf = (ex) => (ex.start && norm(ex.name) === norm(ex.plannedName) ? ex.start : null);

// Context for suggestions: the workout's energy check-in and goal.
const ctxOf = (a) => ({ energy: a?.energy || 'normal', goal: a?.goal || state.settings.goal || 'asWritten', id: a?.id || null });

// The suggestion for one exercise in a workout (lifting exercises in full sessions only).
export function suggestFor(ex, kind, a = state.active) {
  if (kind !== 'full' || !isLift(ex)) return { last: lastPerformance(ex.name, kind, { excludeId: a?.id, start: startOf(ex) }), sug: null };
  const c = ctxOf(a);
  // On a normal or high-energy day, progress from the last workout that was not a Low-energy one.
  const last = lastPerformance(ex.name, kind, { excludeId: c.id, start: startOf(ex), skipLow: c.energy !== 'low' });
  return { last, sug: recommend(ex, last, c) };
}

// Fill the not-yet-done sets: lifting from the suggestion; core and timed items as written.
export function prefill(ex, kind, a = state.active) {
  const r = parseReps(ex.reps);
  const asWritten = r.min ?? 10;
  if (!isLift(ex)) {
    ex.sets.forEach((s) => { if (!s.done) { s.weight = 0; s.reps = asWritten; s.prefill = 0; } });
    return;
  }
  const { last, sug } = suggestFor(ex, kind, a);
  ex.sets.forEach((s, i) => {
    if (s.done) return;
    if (sug) {
      s.weight = sug.weight;
      s.reps = sug.reps[Math.min(i, sug.reps.length - 1)];
    } else {
      const src = last ? (last.sets[i] || last.sets[last.sets.length - 1]) : null;
      s.weight = src ? src.weight : 0;
      s.reps = src ? src.reps : asWritten;
    }
    s.prefill = s.weight;
  });
}

// After the energy check-in changes mid-workout: refill the sets not done yet.
export function refillAll() {
  const a = state.active;
  if (!a) return;
  const kind = sessionKind(a);
  a.exercises.forEach((ex) => { if (!ex.skipped) prefill(ex, kind, a); });
}

export function makeExercise(plan, kind, { wrist = false, extraFrom = null, ctx = null } = {}) {
  let name = plan.name;
  let wristSwapped = false;
  if (wrist && plan.wristLoad === 'high') {
    const wf = plan.swaps.find((s) => s.wristFriendly && s.name.trim());
    if (wf) { name = wf.name; wristSwapped = true; }
  }
  const ex = {
    id: uid('e'),
    name,
    plannedName: plan.name,
    swapped: name !== plan.name,
    wristSwapped,
    skipped: false,
    note: '',
    planNotes: plan.notes,
    reps: plan.reps,
    isTime: !!plan.time,
    timeUnit: plan.time || '',
    side: plan.side || '',
    core: !!plan.core,
    mark: plan.mark || '',
    step: plan.step || null,
    start: plan.start || null,
    planSets: plan.sets,
    rest: plan.rest,
    wristLoad: wristSwapped ? 'none' : plan.wristLoad,
    plannedWristLoad: plan.wristLoad,
    wristTip: plan.wristTip,
    swaps: plan.swaps,
    group: plan.group,
    priority: plan.priority,
    extraFrom,
    sel: 0,
    sets: Array.from({ length: plan.sets }, blankSet)
  };
  prefill(ex, kind, ctx);
  return ex;
}

export function startSession(dayIdx, kind, { wrist = false, combineWith = null, energy = 'normal' } = {}) {
  const days = state.program.days;
  const day = days[dayIdx];
  const id = uid('s');
  const ctx = { id, energy, goal: state.settings.goal || 'asWritten' };
  const plans = kind === 'minimum' ? day.minimum.exercises : day.exercises;
  const exercises = plans.map((p) => makeExercise(p, kind, { wrist, ctx }));
  let combined = null;
  if (kind === 'full' && combineWith != null && days[combineWith]) {
    combined = days[combineWith];
    priorityLifts(combined).forEach((p) => exercises.push(makeExercise(p, kind, { wrist, extraFrom: combined.title, ctx })));
  }
  state.active = {
    id,
    dayId: day.id,
    dayTitle: kind === 'minimum' ? (day.minimum.title || day.title) : day.title,
    baseDayTitle: day.title,
    type: kind,
    startedAt: Date.now(),
    unit: state.settings.unit,
    wristMode: !!wrist,
    energy,
    goal: ctx.goal,
    combinedDayId: combined ? combined.id : null,
    combinedDayTitle: combined ? combined.title : null,
    exercises,
    cur: 0,
    rest: null
  };
  save.active();
  return state.active;
}

// A day with no exercises (a class, a walk, a rest day done your own way): one tap logs it as done.
export function logCheckOff(dayIdx) {
  const day = state.program.days[dayIdx];
  const now = Date.now();
  const session = {
    id: uid('s'), dayId: day.id, dayTitle: day.title, baseDayTitle: day.title,
    type: 'full', checkOff: true, startedAt: now, finishedAt: now, unit: state.settings.unit, exercises: []
  };
  state.sessions.push(session);
  state.seq.lastDayId = day.id;
  save.sessions();
  save.seq();
  return session;
}

export function newSetFor(ex) {
  const prev = ex.sets[ex.sets.length - 1];
  const s = blankSet();
  if (prev) { s.weight = prev.weight; s.reps = prev.reps; s.prefill = prev.weight; }
  return s;
}

export function startRest(sec) {
  if (!state.active || !(sec > 0)) return;
  state.active.rest = { endsAt: Date.now() + sec * 1000, total: sec };
}

// Keep only completed sets; anything with no completed sets counts as skipped.
export function finishSession() {
  const a = state.active;
  const session = {
    id: a.id,
    dayId: a.dayId,
    dayTitle: a.dayTitle,
    baseDayTitle: a.baseDayTitle,
    type: a.type,
    startedAt: a.startedAt,
    finishedAt: Date.now(),
    unit: a.unit,
    wristMode: a.wristMode,
    energy: a.energy || null,
    goal: a.goal || 'asWritten',
    combinedDayId: a.combinedDayId,
    combinedDayTitle: a.combinedDayTitle,
    exercises: a.exercises.map((e) => {
      const sets = e.skipped ? [] : e.sets.filter((s) => s.done).map((s) => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0, note: s.note || '', done: true }));
      return {
        name: e.name,
        plannedName: e.plannedName,
        swapped: e.swapped,
        wristSwapped: e.wristSwapped,
        skipped: e.skipped || !sets.length,
        note: e.note || '',
        reps: e.reps,
        isTime: e.isTime,
        timeUnit: e.timeUnit || (e.isTime ? 'sec' : ''),
        side: e.side || '',
        core: !!e.core,
        planSets: e.planSets,
        group: e.group,
        extraFrom: e.extraFrom,
        sets
      };
    })
  };
  state.sessions.push(session);
  if (sessionKind(session) === 'full') state.seq.lastDayId = a.combinedDayId || a.dayId;
  else if (state.settings.minimumAdvances) state.seq.lastDayId = a.dayId;
  state.active = null;
  save.sessions();
  save.seq();
  save.active();
  releaseAwake();
  return session;
}

export function discardActive() {
  state.active = null;
  save.active();
  releaseAwake();
}
