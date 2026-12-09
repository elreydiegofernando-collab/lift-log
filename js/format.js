import { locale, t, getLang } from './i18n.js';
import { state } from './state.js';

const pad = (n) => String(n).padStart(2, '0');

export function fmtNum(n, max = 1) {
  if (n == null || Number.isNaN(n)) return '-';
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: max }).format(n);
}
export function fmtDate(ts, opts) {
  return new Intl.DateTimeFormat(locale(), opts).format(new Date(ts));
}
export const fmtDay = (ts) => fmtDate(ts, { weekday: 'short', month: 'short', day: 'numeric' });
export const fmtShortDate = (ts) => fmtDate(ts, { month: 'short', day: 'numeric' });
export const cap = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);
export const fmtTime = (ts) => fmtDate(ts, { hour: 'numeric', minute: '2-digit' });

export function fmtClock(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
export function fmtDuration(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(sec / 3600);
  const mm = Math.floor((sec % 3600) / 60);
  const ss = sec % 60;
  return hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${mm}:${pad(ss)}`;
}
export function fmtMinutes(ms) {
  return t('minutesShort', { n: Math.max(1, Math.round(ms / 60000)) });
}
export const unitLabel = () => state.settings.unit;
export const lengthUnit = () => (state.settings.unit === 'kg' ? 'cm' : 'in');

// Ranges show with an en dash, as written: '8-12' -> '8–12'.
export const dash = (r) => String(r ?? '').replace(/(\d)\s*-\s*(\d)/g, '$1–$2');

// Suffix after a logged time value: 's' for seconds, ' min' for minutes, '' for reps.
export const timeSuf = (timeUnit) => (timeUnit === 'min' ? ' min' : timeUnit === 'sec' || timeUnit === true ? 's' : '');

export const energyLabel = (e) => (e === 'low' ? t('energyLow') : e === 'high' ? t('energyHigh') : t('energyNormal'));
export const goalLabel = (g) => (g === 'heavier' ? t('goalHeavier') : g === 'lighter' ? t('goalLighter') : t('goalAsWritten'));

export function sideText(side) {
  return side === 'leg' ? t('eachLeg') : side === 'side' ? t('eachSide') : side === 'arm' ? t('eachArm') : '';
}

// The plan as written: "4 × 8–12", "3 × 10 each leg", "3 × 20–30 sec each side", "10–15 min".
// Takes a program exercise ({ sets, reps, time, side }).
export function planText(ex) {
  const unit = ex.time === 'min' ? ` ${t('minUnit')}` : ex.time === 'sec' ? ` ${t('secUnit')}` : '';
  const side = sideText(ex.side);
  const core = `${dash(ex.reps)}${unit}${side ? ' ' + side : ''}`;
  return ex.time && ex.sets === 1 ? core : `${ex.sets} × ${core}`;
}
// Same for an exercise inside a workout (session copy of the plan).
export const planTextOf = (ex) => planText({ sets: ex.planSets, reps: ex.reps, time: ex.timeUnit || (ex.isTime ? 'sec' : ''), side: ex.side });

// Day-of-week name: 0 Sunday .. 6 Saturday (Jan 4, 2026 was a Sunday).
export function weekdayName(n, style = 'long') {
  if (n == null) return '';
  return cap(fmtDate(new Date(2026, 0, 4 + n, 12), { weekday: style }));
}

// A bodyweight set is stored as weight 0 and shown as "BW" (lifting exercises only; core and timed
// items have no weight to show).
export const bwText = () => t('bw');

// The line shown on every core exercise: the program's own words if it has them, else the app's short default.
export function coreNoteText() {
  const n = state.program && state.program.coreNote;
  const want = getLang() === 'es' ? 'es' : 'en';
  return (n && (n[want] || n.en || n.es)) || t('coreSafety');
}

// "3 × 10 @ 95 lb", "10, 9, 8 @ 95 lb", "95×10, BW×8 lb", "3 × 10 @ BW", "3 × 30s", "1 × 12 min"
// The second argument is the time unit ('sec' | 'min' | ''), or true for seconds (older callers).
// lift = true when the exercise is a lifting exercise, so a weight of 0 reads "BW".
export function fmtSets(sets, timeUnit, unit = state.settings.unit, lift = false) {
  if (!sets || !sets.length) return '';
  const rs = timeSuf(timeUnit);
  const w0 = sets[0].weight || 0;
  const sameW = sets.every((s) => (s.weight || 0) === w0);
  const sameR = sets.every((s) => s.reps === sets[0].reps);
  const at = (w) => (w ? ` @ ${fmtNum(w, 2)} ${unit}` : lift ? ` @ ${bwText()}` : '');
  if (sameW && sameR) return `${sets.length} × ${sets[0].reps}${rs}${at(w0)}`;
  if (sameW) return `${sets.map((s) => s.reps + rs).join(', ')}${at(w0)}`;
  return sets.map((s) => (s.weight ? `${fmtNum(s.weight, 2)}×${s.reps}${rs}` : lift ? `${bwText()}×${s.reps}${rs}` : `${s.reps}${rs}`)).join(', ') + ` ${unit}`;
}
