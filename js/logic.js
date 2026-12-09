// Pure-ish logic: dates, the workout sequence, the week, progression, records.
import { state } from './state.js';

export const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

export function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
export function weekStart(d = new Date()) { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export function dayKey(d) { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; }
export function fromDayKey(k) { const [y, m, dd] = String(k).split('-').map(Number); return new Date(y, (m || 1) - 1, dd || 1, 12); }
export const norm = (s) => String(s || '').trim().toLowerCase();
export const round = (v, d = 2) => { const f = 10 ** d; return Math.round(v * f) / f; };

// ---------- Reps ----------
// '8-12' -> {min 8, max 12}; '30-45s' -> time; '10' -> {10, 10}
export function parseReps(str) {
  const s = String(str || '').trim().toLowerCase();
  const isTime = /\d\s*(s|sec|secs|seg|segs|seconds|segundos)\b/.test(s) || /\d\s*s$/.test(s);
  const nums = (s.match(/\d+(\.\d+)?/g) || []).map(Number);
  const min = nums.length ? nums[0] : null;
  const max = nums.length > 1 ? nums[1] : min;
  return { min, max, isTime };
}

// ---------- Units ----------
const LB = 0.45359237;
export function convertWeight(w, from, to) {
  if (!w || !from || !to || from === to) return w;
  const kg = from === 'kg' ? w : w * LB;
  const out = to === 'kg' ? kg : kg / LB;
  return Math.round(out * 2) / 2;
}
export function convertLength(v, from, to) {
  if (!v || !from || !to || from === to) return v;
  const cm = from === 'cm' ? v : v * 2.54;
  return round(to === 'cm' ? cm : cm / 2.54, 1);
}

// ---------- Sessions ----------
export const sessionKind = (s) => (s && s.type === 'minimum' ? 'minimum' : 'full');
export const credit = (s) => (sessionKind(s) === 'minimum' ? 0.5 : 1);

export function sessionsInWeek(ws) {
  const a = ws.getTime();
  const b = addDays(ws, 7).getTime();
  return state.sessions.filter((s) => s.startedAt >= a && s.startedAt < b);
}

export function weekStatus(now = new Date()) {
  const ws = weekStart(now);
  const list = sessionsInWeek(ws);
  const done = list.reduce((n, s) => n + credit(s), 0);
  const target = state.settings.weeklyTarget;
  const daysLeftInclToday = 7 - ((now.getDay() + 6) % 7);
  const todayKey = dayKey(now);
  const doneToday = list.some((s) => dayKey(s.startedAt) === todayKey);
  // Rest days in the program (by day of the week) are not counted as days left to train.
  let restLeft = 0;
  for (let i = doneToday ? 1 : 0; i < daysLeftInclToday; i++) {
    const pd = dayForDate(addDays(startOfDay(now), i));
    if (pd && pd.rest) restLeft += 1;
  }
  const available = Math.max(0, daysLeftInclToday - (doneToday ? 1 : 0) - restLeft);
  const remaining = Math.max(0, target - done);
  return { ws, list, done, target, remaining, available, doneToday, behind: remaining > 0 && remaining > available };
}

// ---------- Sequence ----------
// The next workout is the day after the last one done, in program order. Missing a calendar day loses nothing.
// Rest days (day.rest) are skipped. Before anything is logged, start with today's day of the week.
function firstWorkoutFrom(start) {
  const days = state.program.days;
  const n = days.length;
  for (let k = 0; k < n; k++) {
    const idx = (start + k) % n;
    if (!days[idx].rest) return idx;
  }
  return start % n;
}
export function nextDayIndex() {
  const days = state.program.days;
  if (!days.length) return -1;
  const i = days.findIndex((d) => d.id === state.seq.lastDayId);
  if (i >= 0) return firstWorkoutFrom(i + 1);
  const wd = new Date().getDay();
  const j = days.findIndex((d) => d.weekday === wd);
  return firstWorkoutFrom(j >= 0 ? j : 0);
}
export function followingIndex(i) {
  const n = state.program.days.length;
  if (n < 2 || i < 0) return null;
  const j = firstWorkoutFrom(i + 1);
  return j === i ? null : j;
}
// The program day for a calendar date (by its day of the week), if the program names weekdays.
export function dayForDate(d = new Date()) {
  const wd = new Date(d).getDay();
  return state.program.days.find((x) => x.weekday === wd) || null;
}
export function priorityLifts(day) {
  return (day?.exercises || []).filter((e) => e.priority).slice(0, 3);
}
export function restFor(ex) {
  return ex.rest == null ? state.settings.defaultRest : ex.rest;
}
export function estimateMinutes(exercises) {
  const sec = exercises.reduce((n, e) => n + (e.time === 'min' ? e.sets * (parseReps(e.reps).min || 10) * 60 : e.sets * (40 + restFor(e))), 0);
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}

// ---------- Progression ----------
// Lifting = not core and not timed. Only lifting exercises get weight suggestions.
export const isLift = (ex) => !!ex && !ex.core && !ex.time && !ex.isTime;
export function stepFor(ex) {
  return ex && ex.step > 0 ? ex.step : state.settings.weightStep;
}

// The starting point (the last result before the app) for an exercise name, from the program.
export function startFor(name) {
  const key = norm(name);
  for (const d of state.program.days) {
    for (const e of d.exercises) if (norm(e.name) === key && e.start) return e.start;
  }
  return null;
}

// skipLow: pass over workouts logged on Low energy (a light day does not reset the progression),
// unless nothing else is logged for this exercise.
export function lastPerformance(name, kind, { excludeId = null, start = undefined, skipLow = false } = {}) {
  const latest = findLast(name, kind, { excludeId, start });
  if (skipLow && latest && latest.session && latest.session.energy === 'low') {
    const strong = findLast(name, kind, { excludeId, onlyStrong: true });
    if (strong) return { ...strong, skippedLow: true };
  }
  return latest;
}

function findLast(name, kind, { excludeId = null, start = undefined, onlyStrong = false } = {}) {
  const key = norm(name);
  const unit = state.settings.unit;
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (s.id === excludeId || sessionKind(s) !== kind) continue;
    if (onlyStrong && s.energy === 'low') continue;
    for (const ex of s.exercises) {
      if (norm(ex.name) !== key || ex.skipped) continue;
      const sets = ex.sets.filter((x) => x.done !== false).map((x) => ({ weight: convertWeight(x.weight || 0, s.unit, unit), reps: x.reps || 0 }));
      if (sets.length) return { session: s, ex, sets, goal: s.goal || 'asWritten' };
    }
  }
  if (onlyStrong) return null;
  // Nothing logged yet: fall back to the starting point (full sessions only).
  const st = start === undefined ? startFor(name) : start;
  if (kind === 'full' && st && (st.weight > 0 || st.reps > 0)) {
    return { start: true, sets: [{ weight: convertWeight(st.weight || 0, st.unit || 'lb', unit), reps: st.reps || 0 }], goal: 'asWritten' };
  }
  return null;
}

// The rep range a goal asks for.
export function goalRange(ex, goal) {
  if (goal === 'heavier') return { lo: 6, hi: 8 };
  if (goal === 'lighter') return { lo: 12, hi: 15 };
  const r = parseReps(ex.reps);
  const lo = r.min ?? 8;
  return { lo, hi: r.max ?? lo };
}

// Suggested weight and reps for a lifting exercise. The rules are written down in README.md.
//   normal: double progression. Every planned set at the top of the range last time -> add one weight step,
//           aim for the bottom of the range. Otherwise same weight, one more rep per set (up to the top).
//   high:   the same, but the step is added when most sets (more than half) reached the top.
//   low:    same weight (or about 10% lighter, rounded to a real step, offered as an option),
//           aim for the bottom of the range; one fewer set is fine.
//   goal heavier: range 6-8; the first time under this goal, add one step.
//   goal lighter: range 12-15; the first time under this goal, take off one step.
// Returns { weight, reps: [per set], lo, hi, reason, vars, lighter, step } or null.
export function recommend(ex, last, { energy = 'normal', goal = 'asWritten' } = {}) {
  if (!last || !isLift(ex) || !last.sets.length) return null;
  const n = Math.max(1, ex.planSets || ex.sets?.length || 3);
  const { lo, hi } = goalRange(ex, goal);
  const step = stepFor(ex);
  const W = Math.max(0, ...last.sets.map((s) => s.weight || 0));
  const work = last.sets.filter((s) => (s.weight || 0) === W);
  const repsAt = (i) => (work[i] || work[work.length - 1]).reps || 0;
  const fill = (r) => Array.from({ length: n }, () => r);
  const base = { lo, hi, step, lighter: null };
  if (W <= 0) {
    // A lift logged without weight: aim for one more rep.
    return { ...base, weight: 0, reps: Array.from({ length: n }, (_, i) => Math.min(hi, repsAt(i) + 1)), reason: 'rsBodyweight', vars: {} };
  }
  if (energy === 'low') {
    const k = Math.max(1, Math.round((W * 0.1) / step));
    const lighter = round(W - k * step);
    return { ...base, weight: W, reps: fill(lo), lighter: lighter > 0 ? lighter : null, reason: 'rsLow', vars: { lo } };
  }
  const lastGoal = last.goal || 'asWritten';
  if (goal === 'heavier' && lastGoal !== 'heavier') {
    return { ...base, weight: round(W + step), reps: fill(lo), reason: 'rsHeavier', vars: { step, lo, hi } };
  }
  if (goal === 'lighter' && lastGoal !== 'lighter') {
    return { ...base, weight: Math.max(0, round(W - step)), reps: fill(lo), reason: 'rsLighter', vars: { step, lo, hi } };
  }
  // A starting point is one set; it stands for every set.
  const atTop = last.start ? (repsAt(0) >= hi ? n : 0) : work.filter((s) => (s.reps || 0) >= hi).length;
  const need = energy === 'high' ? Math.floor(n / 2) + 1 : n;
  if (atTop >= need) {
    return { ...base, weight: round(W + step), reps: fill(lo), reason: atTop >= n ? 'rsUpAll' : 'rsUpMost', vars: { hi, step } };
  }
  const reps = Array.from({ length: n }, (_, i) => Math.min(hi, repsAt(i) + 1));
  return { ...base, weight: W, reps, reason: reps.every((r) => r >= hi) ? 'rsFinishSets' : 'rsSame', vars: { hi } };
}

export function e1rm(w, r) {
  if (!w || !r) return 0;
  return r <= 1 ? w : w * (1 + r / 30);
}

// One entry per full session that has this exercise, weights in the current unit.
export function exerciseHistory(name) {
  const key = norm(name);
  const unit = state.settings.unit;
  const out = [];
  for (const s of state.sessions) {
    if (sessionKind(s) !== 'full') continue;
    const exs = s.exercises.filter((e) => norm(e.name) === key && !e.skipped);
    const sets = exs.flatMap((e) => e.sets.filter((x) => x.done !== false).map((x) => ({ weight: convertWeight(x.weight || 0, s.unit, unit), reps: x.reps || 0 })));
    if (!sets.length) continue;
    const isTime = exs.some((e) => e.isTime);
    const timeUnit = (exs.find((e) => e.isTime) || {}).timeUnit || (isTime ? 'sec' : '');
    let bestE = 0; let bestESet = null; let heavy = null; let bestReps = 0;
    for (const x of sets) {
      const e = e1rm(x.weight, x.reps);
      if (e > bestE) { bestE = e; bestESet = x; }
      if (!heavy || x.weight > heavy.weight || (x.weight === heavy.weight && x.reps > heavy.reps)) heavy = x;
      if (x.reps > bestReps) bestReps = x.reps;
    }
    out.push({ session: s, ts: s.startedAt, sets, isTime, timeUnit, lift: exs.every(isLift), weighted: !isTime && heavy.weight > 0, e1rm: isTime ? 0 : bestE, e1rmSet: bestESet, heavy, bestReps });
  }
  return out;
}

export function sessionPRs(session) {
  if (sessionKind(session) !== 'full') return [];
  const names = [...new Set(session.exercises.filter((e) => !e.skipped && e.sets.length).map((e) => e.name))];
  const prs = [];
  for (const name of names) {
    const hist = exerciseHistory(name);
    const cur = hist.find((x) => x.session.id === session.id);
    if (!cur) continue;
    const prev = hist.filter((x) => x.session.id !== session.id && x.ts < session.startedAt);
    const st = startFor(name);
    if (st && st.weight > 0 && cur.weighted) {
      const w = convertWeight(st.weight, st.unit || 'lb', state.settings.unit);
      prev.push({ heavy: { weight: w, reps: st.reps }, e1rm: e1rm(w, st.reps), bestReps: st.reps });
    }
    if (!prev.length) continue; // a first time is not a record
    if (!cur.weighted) {
      const pb = Math.max(...prev.map((p) => p.bestReps));
      if (cur.bestReps > pb) prs.push({ name, kind: cur.isTime ? 'time' : 'reps', value: cur.bestReps });
      continue;
    }
    const ph = Math.max(...prev.map((p) => p.heavy?.weight || 0));
    const pe = Math.max(...prev.map((p) => p.e1rm));
    if (cur.heavy.weight > ph) prs.push({ name, kind: 'weight', weight: cur.heavy.weight, reps: cur.heavy.reps });
    else if (cur.e1rm > pe + 0.05) prs.push({ name, kind: 'e1rm', weight: cur.e1rmSet.weight, reps: cur.e1rmSet.reps, value: cur.e1rm });
  }
  return prs;
}

// Exercise names from full sessions, most recently done first.
export function loggedExerciseNames() {
  const seen = new Map();
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (sessionKind(s) !== 'full') continue;
    for (const e of s.exercises) {
      if (e.skipped || !e.sets.length) continue;
      const k = norm(e.name);
      if (!seen.has(k)) seen.set(k, e.name);
    }
  }
  return [...seen.values()];
}

export function allRecords() {
  return loggedExerciseNames().map((name) => {
    const hist = exerciseHistory(name);
    let best = null; let heavy = null; let reps = null;
    for (const x of hist) {
      if (x.weighted && (!best || x.e1rm > best.e1rm)) best = { ...x.e1rmSet, e1rm: x.e1rm, ts: x.ts };
      if (x.weighted && (!heavy || x.heavy.weight > heavy.weight)) heavy = { ...x.heavy, ts: x.ts };
      if (!reps || x.bestReps > reps.reps) reps = { reps: x.bestReps, ts: x.ts, isTime: x.isTime, timeUnit: x.timeUnit };
    }
    return { name, best, heavy, reps, weighted: !!best, count: hist.length };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Consistency ----------
export function weeklyHistory(n = 12) {
  const ws = weekStart();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = addDays(ws, -7 * i);
    const list = sessionsInWeek(start);
    const half = list.filter((s) => sessionKind(s) === 'minimum').length;
    out.push({ start, full: list.length - half, half, credit: list.reduce((a, s) => a + credit(s), 0) });
  }
  return out;
}

export function streaks() {
  const target = state.settings.weeklyTarget;
  if (!state.sessions.length) return { current: 0, best: 0 };
  const now = weekStart();
  let d = weekStart(new Date(Math.min(state.sessions[0].startedAt, now.getTime())));
  const hits = [];
  while (d.getTime() <= now.getTime()) {
    hits.push(sessionsInWeek(d).reduce((a, s) => a + credit(s), 0) >= target);
    d = addDays(d, 7);
  }
  let best = 0; let run = 0;
  for (const hit of hits) { run = hit ? run + 1 : 0; best = Math.max(best, run); }
  let current = 0;
  let i = hits.length - 1;
  if (!hits[i]) i -= 1; // the current week is still in progress; it does not break the streak
  for (; i >= 0 && hits[i]; i--) current += 1;
  return { current, best };
}

// ---------- Body ----------
export function rollingAverage(points, days = 7) {
  return points.map((p) => {
    const win = points.filter((q) => q.x <= p.x && Math.round((p.x - q.x) / DAY) <= days - 1);
    return { x: p.x, y: win.reduce((a, q) => a + q.y, 0) / win.length };
  });
}
