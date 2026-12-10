// App state: settings, the program, sessions, body log.
// The program comes from, in order: the phone's edited copy, else a program loaded on this phone (program
// code or program file), else the file data/program.js (empty in the GitHub Pages copy).
import * as store from './store.js';
import shipped, { nameFixes } from '../data/program.js';
import { BACKUP_APP_ID, APP_VERSION } from './config.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
export function uid(prefix = 'x') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export const THEMES = ['terracotta', 'teal', 'plum'];
export const DEFAULT_SETTINGS = {
  unit: 'lb',
  weightStep: 5,
  defaultRest: 90,
  weeklyTarget: 6,
  lang: 'en',
  theme: 'terracotta',
  mode: 'auto',
  minimumAdvances: true,
  goal: 'asWritten'
};

export const GOALS = ['asWritten', 'heavier', 'lighter'];
export const ENERGIES = ['low', 'normal', 'high'];

export const state = {
  settings: { ...DEFAULT_SETTINGS },
  program: { name: '', isSample: true, days: [] },
  programCustom: false,
  base: null, // a program loaded on this phone (program code or file); replaces data/program.js

  seq: { lastDayId: null },
  sessions: [],
  body: [],
  active: null,
  flags: {},
  feedback: [],
  machine: {} // machine settings per exercise name: { [normalized name]: { seat, pad, other } }
};

// ---------- Machine settings (12/10/2026) ----------
// Up to three short fields per exercise, kept on the phone with the rest of the data and in the backup.
export const MACHINE_FIELDS = ['seat', 'pad', 'other'];
export const MACHINE_MAX = 24;
export const machineKey = (name) => String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Cleans a stored or imported machine-settings object; anything odd is dropped, never thrown.
export function normalizeMachine(m) {
  const out = {};
  if (!m || typeof m !== 'object' || Array.isArray(m)) return out;
  let n = 0;
  for (const k of Object.keys(m)) {
    if (n >= 1000) break;
    const key = machineKey(k);
    const v = m[k];
    if (!key || key.length > 120 || BAD_KEYS.has(key) || !v || typeof v !== 'object') continue;
    const row = {};
    for (const f of MACHINE_FIELDS) {
      const s = typeof v[f] === 'string' || typeof v[f] === 'number' ? String(v[f]).trim().slice(0, MACHINE_MAX) : '';
      if (s) row[f] = s;
    }
    if (Object.keys(row).length) { out[key] = row; n++; }
  }
  return out;
}

export const machineFor = (name) => {
  const k = machineKey(name);
  return Object.prototype.hasOwnProperty.call(state.machine, k) ? state.machine[k] : null;
};

// Sets one field ('seat' | 'pad' | 'other') for an exercise; a blank value removes it.
export function setMachine(name, field, value) {
  const k = machineKey(name);
  if (!k || BAD_KEYS.has(k) || !MACHINE_FIELDS.includes(field)) return;
  const v = String(value ?? '').trim().slice(0, MACHINE_MAX);
  const row = { ...(machineFor(name) || {}) };
  if (v) row[field] = v; else delete row[field];
  if (Object.keys(row).length) state.machine[k] = row; else delete state.machine[k];
  return save.machine();
}

const int = (v, lo, hi, d) => {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? d : Math.min(hi, Math.max(lo, n));
};

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : null; };

function normalizeStart(st) {
  if (!st || typeof st !== 'object') return null;
  const weight = num(st.weight);
  const reps = num(st.reps);
  if (weight == null && reps == null) return null;
  return { weight: weight ?? 0, reps: reps ?? 0, unit: st.unit === 'kg' ? 'kg' : 'lb' };
}

export function normalizeExercise(e = {}) {
  const swaps = Array.isArray(e.swaps) ? e.swaps : [];
  const reps = String(e.reps ?? '8-12').trim() || '8-12';
  // Older programs wrote time as '30-45s'; keep reading that.
  const time = ['sec', 'min'].includes(e.time) ? e.time : (/\d\s*s(ec|eg)?s?$/i.test(reps) ? 'sec' : '');
  const step = num(e.step);
  return {
    name: String(e.name ?? '').trim(),
    sets: int(e.sets, 1, 20, 3),
    reps,
    time,
    side: ['leg', 'side', 'arm'].includes(e.side) ? e.side : '',
    core: !!e.core,
    mark: String(e.mark ?? ''),
    start: normalizeStart(e.start),
    step: step > 0 ? step : null,
    rest: (e.rest === '' || e.rest == null) ? null : int(e.rest, 0, 900, null),
    notes: String(e.notes ?? ''),
    wristLoad: ['none', 'low', 'high'].includes(e.wristLoad) ? e.wristLoad : 'none',
    wristTip: String(e.wristTip ?? ''),
    priority: !!e.priority,
    group: String(e.group ?? ''),
    swaps: swaps
      .map((s) => (typeof s === 'string' ? { name: s, wristFriendly: false } : { name: String(s?.name ?? ''), wristFriendly: !!s?.wristFriendly }))
      .map((s) => ({ ...s, name: s.name.trim() }))
      .filter((s) => s.name)
  };
}

export function normalizeDay(d = {}, i = 0) {
  const m = d.minimum || {};
  const focus = Array.isArray(d.focus) ? d.focus : String(d.focus || '').split(',');
  const wd = parseInt(d.weekday, 10);
  return {
    id: String(d.id || uid('d')),
    weekday: wd >= 0 && wd <= 6 ? wd : null,
    rest: !!d.rest,
    title: String(d.title ?? `Day ${i + 1}`),
    focus: focus.map((f) => String(f).trim()).filter(Boolean),
    exercises: (Array.isArray(d.exercises) ? d.exercises : []).map(normalizeExercise),
    minimum: {
      title: String(m.title ?? ''),
      minutes: int(m.minutes, 5, 60, 15),
      exercises: (Array.isArray(m.exercises) ? m.exercises : []).map(normalizeExercise)
    }
  };
}

export function normalizeProgram(p = {}) {
  const days = (Array.isArray(p.days) ? p.days : []).map(normalizeDay);
  const seen = new Set();
  days.forEach((d) => { while (seen.has(d.id)) d.id = uid('d'); seen.add(d.id); });
  const goals = (Array.isArray(p.goals) ? p.goals : []).map((g) => String(g).trim()).filter(Boolean);
  return { name: String(p.name ?? ''), isSample: !!p.isSample, goals, coreNote: normalizeNote(p.coreNote), days };
}

// The program's own line for core exercises, { en, es } (either may be empty), or null for the app's default.
function normalizeNote(n) {
  const s = (v) => String(v ?? '').trim().slice(0, 300);
  if (typeof n === 'string') return s(n) ? { en: s(n), es: s(n) } : null;
  if (!n || typeof n !== 'object') return null;
  const out = { en: s(n.en), es: s(n.es) };
  return out.en || out.es ? out : null;
}

// The program before any edits on this phone: the loaded one if there is one, else the file.
export function shippedProgram() {
  return normalizeProgram(clone(state.base || shipped));
}

// True when data/program.js holds a program (the home server copy); false in the GitHub Pages copy.
export const hasBuiltInProgram = () => Array.isArray(shipped.days) && shipped.days.length > 0;

const bySession = (a, b) => a.startedAt - b.startedAt;

// Spelling fixes to the program file's exercise names (listed in data/program.js as nameFixes). They are
// applied to anything already saved on the phone (edited program, workouts, a workout in progress), so
// history and edits keep matching.
const NAME_FIXES = Array.isArray(nameFixes) ? nameFixes : [];
const fixName = (n) => {
  const k = String(n ?? '').trim().toLowerCase();
  const hit = NAME_FIXES.find(([from]) => from.toLowerCase() === k);
  return hit ? hit[1] : n;
};
function fixNames() {
  const out = { program: false, sessions: false, active: false };
  const fixEx = (e) => {
    let changed = false;
    for (const key of ['name', 'plannedName']) {
      if (e[key] != null) { const v = fixName(e[key]); if (v !== e[key]) { e[key] = v; changed = true; } }
    }
    for (const sw of e.swaps || []) { const v = fixName(sw.name); if (v !== sw.name) { sw.name = v; changed = true; } }
    return changed;
  };
  if (state.programCustom) {
    for (const d of state.program.days) {
      for (const e of [...d.exercises, ...d.minimum.exercises]) if (fixEx(e)) out.program = true;
    }
  }
  for (const s of state.sessions) for (const e of s.exercises) if (fixEx(e)) out.sessions = true;
  if (state.active) for (const e of state.active.exercises || []) if (fixEx(e)) out.active = true;
  return out;
}

// One-time updates for a phone that already has saved settings from an earlier version:
// English is the default language, the weekly target is 6, the weight step is 5 or 10.
async function applyUpdates() {
  const fixed = fixNames();
  if (fixed.program) await store.set('program', state.program);
  if (fixed.sessions) await store.set('sessions', state.sessions);
  if (fixed.active) await store.set('active', state.active);
  if (state.flags.update_2026_12_09b) return;
  const stored = store.get('settings', null);
  if (stored) {
    state.settings.lang = 'en';
    if (stored.weeklyTarget === 5) state.settings.weeklyTarget = 6;
    if (![5, 10].includes(state.settings.weightStep)) state.settings.weightStep = 5;
    await store.set('settings', state.settings);
  }
  state.flags.update_2026_12_09b = true;
  await store.set('flags', state.flags);
}

export async function loadState() {
  await store.init();
  state.settings = { ...DEFAULT_SETTINGS, ...store.get('settings', {}) };
  if (!THEMES.includes(state.settings.theme)) state.settings.theme = 'terracotta';
  const base = store.get('baseProgram', null);
  state.base = base && Array.isArray(base.days) ? base : null;
  const custom = store.get('program', null);
  state.programCustom = !!custom;
  state.program = custom ? normalizeProgram(custom) : shippedProgram();
  state.seq = store.get('seq', { lastDayId: null });
  state.sessions = store.get('sessions', []).sort(bySession);
  state.body = store.get('body', []);
  state.active = store.get('active', null);
  state.flags = store.get('flags', {});
  state.feedback = store.get('feedback', []);
  // New 12/10/2026: machine settings. A phone with no saved copy starts empty; nothing else changed shape.
  state.machine = normalizeMachine(store.get('machine', {}));
  if (!GOALS.includes(state.settings.goal)) state.settings.goal = 'asWritten';
  await applyUpdates();
}

export const save = {
  settings: () => store.set('settings', state.settings),
  program: () => { state.programCustom = true; return store.set('program', state.program); },
  seq: () => store.set('seq', state.seq),
  sessions: () => { state.sessions.sort(bySession); return store.set('sessions', state.sessions); },
  body: () => store.set('body', state.body),
  active: () => (state.active ? store.set('active', state.active) : store.del('active')),
  flags: () => store.set('flags', state.flags),
  feedback: () => store.set('feedback', state.feedback),
  machine: () => store.set('machine', state.machine)
};

export async function resetProgram() {
  await store.del('program');
  state.program = shippedProgram();
  state.programCustom = false;
}

// Puts a program (from a program code or file, already checked) on this phone. It replaces the program
// and any edits to it; workouts, body entries and settings stay.
export async function loadProgram(program) {
  state.base = normalizeProgram(clone(program));
  state.base.isSample = false;
  await store.set('baseProgram', state.base);
  await store.del('program');
  state.programCustom = false;
  state.program = shippedProgram();
  if (state.seq.lastDayId && !state.program.days.some((d) => d.id === state.seq.lastDayId)) {
    state.seq = { lastDayId: null };
    await store.set('seq', state.seq);
  }
}

export function storageBackend() { return store.backend; }

// ---------- Backup ----------
export function backupObject() {
  return {
    app: BACKUP_APP_ID,
    format: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    program: state.programCustom ? state.program : null,
    baseProgram: state.base,
    seq: state.seq,
    sessions: state.sessions,
    body: state.body,
    feedback: state.feedback,
    machineSettings: state.machine
  };
}

export function readBackup(data) {
  if (!data || typeof data !== 'object' || data.app !== BACKUP_APP_ID || !Array.isArray(data.sessions)) {
    throw new Error('not a backup');
  }
  return {
    exportedAt: data.exportedAt || null,
    sessions: data.sessions.filter((s) => s && typeof s === 'object' && Array.isArray(s.exercises) && Number.isFinite(s.startedAt)),
    body: Array.isArray(data.body) ? data.body.filter((b) => b && typeof b === 'object' && typeof b.date === 'string') : [],
    settings: data.settings && typeof data.settings === 'object' ? data.settings : {},
    program: data.program && typeof data.program === 'object' ? data.program : null,
    baseProgram: data.baseProgram && typeof data.baseProgram === 'object' && Array.isArray(data.baseProgram.days) && data.baseProgram.days.length ? data.baseProgram : null,
    seq: data.seq && typeof data.seq === 'object' ? { lastDayId: data.seq.lastDayId ?? null } : { lastDayId: null },
    feedback: Array.isArray(data.feedback) ? data.feedback.filter((f) => f && typeof f === 'object' && typeof f.text === 'string') : [],
    // null = an older backup without machine settings: the settings already on this phone stay.
    machineSettings: data.machineSettings && typeof data.machineSettings === 'object' ? normalizeMachine(data.machineSettings) : null
  };
}

export async function restoreBackup(b) {
  state.settings = { ...DEFAULT_SETTINGS, ...b.settings };
  if (!THEMES.includes(state.settings.theme)) state.settings.theme = 'terracotta';
  // A backup that carries a loaded program brings it back; one without (for example from the home
  // server copy) keeps the program already loaded on this phone.
  if (b.baseProgram) {
    state.base = normalizeProgram(clone(b.baseProgram));
    await store.set('baseProgram', state.base);
  }
  state.programCustom = !!b.program;
  state.program = b.program ? normalizeProgram(b.program) : shippedProgram();
  state.seq = b.seq;
  state.sessions = b.sessions.sort(bySession);
  state.body = b.body;
  state.feedback = b.feedback || [];
  if (b.machineSettings) state.machine = b.machineSettings;
  if (!GOALS.includes(state.settings.goal)) state.settings.goal = 'asWritten';
  fixNames();
  await Promise.all([
    save.feedback(),
    save.machine(),
    save.settings(),
    b.program ? store.set('program', state.program) : store.del('program'),
    save.seq(),
    save.sessions(),
    save.body()
  ]);
}
