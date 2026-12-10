// Today: the next workout in the sequence, this week's days, the catch-up card, the weekly goals.
import { h, mount, openSheet, confirmSheet, go, toggleRow, app, toast, energyChoices } from '../ui.js';
import { t, tn } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save } from '../state.js';
import { weekStatus, nextDayIndex, followingIndex, priorityLifts, dayKey, estimateMinutes, dayForDate } from '../logic.js';
import { fmtDate, fmtNum, fmtTime, cap, planText, weekdayName, goalLabel } from '../format.js';
import { startSession, discardActive, logCheckOff } from '../session.js';
import { weekStrip } from './week.js';
import { APP_NAME } from '../config.js';
import { exName } from '../names.js';
import { renderWelcome } from './loadView.js';
import { exportBackup } from './settings.js';

// Folded cards stay as the user left them while the app is open; they start folded on every fresh load.
let catchUpOpen = false;
let goalsOpen = false;
const BACKUP_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

const dayLabel = (day, idx) => (day.weekday != null ? weekdayName(day.weekday) : t('dayOf', { n: idx + 1, total: state.program.days.length }));
const dayHref = (day) => `#/program/day/${encodeURIComponent(day.id)}`;

export function renderToday(el) {
  const days = state.program.days;
  // No program yet (the GitHub Pages copy opens this way): the first screen, with Load your program.
  if (!days.length && !state.active) { renderWelcome(el); return; }
  const ws = weekStatus();
  const nextIdx = nextDayIndex();
  const day = nextIdx >= 0 ? days[nextIdx] : null;
  const todayKey = dayKey(new Date());
  const dismissed = state.flags.catchUpDismissed === todayKey;
  const showCatchUp = !state.active && day && ws.behind && !ws.doneToday && !dismissed;
  const todayPlan = dayForDate();

  mount(el,
    h('header', { class: 'page-head' },
      h('p', { class: 'eyebrow' }, APP_NAME),
      h('h1', { class: 'display' }, cap(fmtDate(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' })))),
    state.program.isSample ? h('a', { class: 'banner', href: '#/program' },
      h('span', { class: 'banner-text' }, h('strong', null, t('sampleBanner')), h('small', null, t('sampleBannerSub'))),
      icon('next', 18)) : null,
    state.active ? resumeCard() : null,
    !state.active && todayPlan && todayPlan.rest ? restCard(todayPlan) : null,
    // The day's workout comes first; the catch-up card is one folded line below it.
    day ? nextCard(day, nextIdx, !!state.active) : emptyProgramCard(),
    state.active ? null : backupReminder(),
    showCatchUp ? catchUpCard(ws, nextIdx) : null,
    !state.active && day && ws.behind && !ws.doneToday && dismissed ? h('div', { class: 'rolling' },
      h('span', null, t('rollingForward')),
      h('button', { class: 'link-btn', type: 'button', onclick: () => { delete state.flags.catchUpDismissed; save.flags(); app.refresh(); } }, t('showOptions'))) : null,
    weekCard(ws),
    goalsCard()
  );
}

// A gentle reminder when the last backup is more than 7 days old, or there is none.
function backupReminder() {
  const last = state.flags.lastExport;
  const age = Number.isFinite(last) ? Date.now() - last : Infinity;
  if (age <= BACKUP_DAYS * DAY_MS) return null;
  const text = age === Infinity ? t('backupRemindNever') : t('backupRemindOld', { n: Math.floor(age / DAY_MS) });
  return h('section', { class: 'card backup-nudge', 'aria-label': t('backup') },
    h('p', { class: 'backup-nudge-text' }, icon('download', 20), h('span', null, text)),
    h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: () => { exportBackup(() => app.refresh()); } }, t('backupNow')));
}

// One tap: start today's workout at the chosen energy with the goal chosen in Settings.
function quickStart(idx, energy) {
  if (state.active) { go('#/workout'); return; }
  startSession(idx, 'full', { energy });
  go('#/workout');
}

function restCard(d) {
  return h('section', { class: 'card rest-card' },
    h('p', { class: 'eyebrow' }, `${t('todayWord')} · ${weekdayName(d.weekday)}`),
    h('h2', { class: 'display-2 with-ic' }, icon('moon', 24), d.title || t('restDay')),
    h('p', { class: 'muted' }, t('restDayLine')));
}

function weekCard(ws) {
  const hasHalf = ws.list.some((s) => s.type === 'minimum');
  const left = ws.remaining <= 0
    ? t('weekTargetHit')
    : `${tn('sessionsToGo', ws.remaining, { n: fmtNum(ws.remaining, 1) })} · ${tn('daysLeft', ws.available)}`;
  return h('section', { class: 'card week-card', 'aria-label': t('thisWeek') },
    h('div', { class: 'week-top' },
      h('h2', { class: 'card-title' }, t('thisWeek')),
      h('span', { class: 'week-count' }, t('weekDone', { done: fmtNum(ws.done, 1), target: ws.target }))),
    weekStrip(ws.ws),
    h('p', { class: 'week-left' }, left),
    hasHalf ? h('p', { class: 'legend' }, h('span', { class: 'dot dot-half sm' }), t('halfDotLegend')) : null);
}

function choice({ title, sub, badge, primary, disabled, onclick }) {
  return h('button', { class: 'choice' + (primary ? ' primary' : ''), type: 'button', disabled, onclick },
    h('span', { class: 'choice-text' },
      h('span', { class: 'choice-title' }, title, badge ? h('span', { class: 'tag tag-accent' }, badge) : null),
      h('small', null, sub)),
    icon('next', 18));
}

function catchUpCard(ws, nextIdx) {
  const days = state.program.days;
  const day = days[nextIdx];
  const fIdx = followingIndex(nextIdx);
  const extras = fIdx != null ? priorityLifts(days[fIdx]) : [];
  return h('details', {
    class: 'card catchup fold', open: catchUpOpen ? true : null,
    ontoggle: (ev) => { catchUpOpen = ev.target.open; }
  },
  h('summary', null,
    h('span', { class: 'fold-main' }, `${tn('daysLeft', ws.available)}, ${tn('sessionsToGo', ws.remaining, { n: fmtNum(ws.remaining, 1) })}`),
    h('span', { class: 'fold-hint' }, t('showOptions'))),
  h('div', { class: 'fold-body' },
    h('p', { class: 'muted' }, t('catchUpBody', { remaining: fmtNum(ws.remaining, 1), days: ws.available })),
    h('div', { class: 'choice-list' },
      choice({
        title: t('rollForwardTitle'), sub: t('rollForwardSub', { day: day.title }), badge: t('recommended'), primary: true,
        onclick: () => { state.flags.catchUpDismissed = dayKey(new Date()); save.flags(); app.refresh(); }
      }),
      choice({
        title: t('combineTitle'),
        sub: extras.length ? tn('combineSub', extras.length, { day: days[fIdx].title }) : t('combineNone'),
        disabled: !extras.length,
        onclick: () => openStartSheet(nextIdx, 'full', { combine: true })
      }),
      choice({
        title: t('minimumChoiceTitle'), sub: t('minimumChoiceSub', { n: day.minimum.minutes }),
        disabled: !day.minimum.exercises.length,
        onclick: () => openStartSheet(nextIdx, 'minimum')
      }))));
}

function previewList(items) {
  return h('ol', { class: 'preview-list' }, items.map((e) => h('li', null,
    h('span', { class: 'pv-name' }, exName(e.name) || t('untitled'), e.mark ? h('span', { class: 'mark' }, ' ' + e.mark) : null),
    e.wristLoad === 'high' ? h('span', { class: 'pv-wrist', title: t('wristHeavy') }, icon('wrist', 16)) : null,
    h('span', { class: 'pv-sets' }, planText(e)))));
}

function nextCard(day, idx, hasActive) {
  const empty = !day.exercises.length;
  // A day with a wrist-heavy exercise keeps the longer start sheet (it holds the wrist switch).
  const wristDay = day.exercises.some((e) => e.wristLoad === 'high');
  return h('section', { class: 'card next-card' },
    h('p', { class: 'eyebrow' }, `${t('upNext')} · ${dayLabel(day, idx)}`),
    h('h2', { class: 'display-2' }, day.title || t('untitledDay')),
    day.focus.length ? h('div', { class: 'tags' }, day.focus.map((f) => h('span', { class: 'tag' }, f))) : null,
    empty ? h('p', { class: 'muted' }, t('noExercisesDay')) : null,
    hasActive ? null : (empty
      ? h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => markDone(idx) }, icon('check'), t('markDone')),
        h('a', { class: 'btn btn-secondary btn-big', href: dayHref(day) }, icon('plus'), t('addExercises')))
      : h('div', { class: 'btn-col' },
        wristDay
          ? h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => openStartSheet(idx, 'full') }, icon('play'), t('startWorkout'))
          : h('button', { class: 'btn btn-primary btn-big btn-two start-btn', type: 'button', onclick: () => quickStart(idx, 'normal') },
            icon('play'),
            h('span', { class: 'two' }, h('span', null, t('startNow')), h('small', null, t('startNormalSub', { g: goalLabel(state.settings.goal) })))),
        wristDay ? null : h('div', { class: 'start-energy' },
          h('p', { class: 'fine' }, t('startOrPick')),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => quickStart(idx, 'low') },
              h('span', { class: 'energy-dot e-low', 'aria-hidden': 'true' }), t('energyLow')),
            h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => quickStart(idx, 'high') },
              h('span', { class: 'energy-dot e-high', 'aria-hidden': 'true' }), t('energyHigh')))),
        day.minimum.exercises.length ? h('button', { class: 'btn btn-secondary btn-big btn-two', type: 'button', onclick: () => openStartSheet(idx, 'minimum') },
          icon('home'),
          h('span', { class: 'two' }, h('span', null, t('cantMakeGym')), h('small', null, t('minimumSub', { n: day.minimum.minutes })))) : null)),
    empty ? null : h('div', { class: 'next-list' },
      h('p', { class: 'fine' }, `${tn('exerciseCount', day.exercises.length)} · ${t('aboutMinutes', { n: estimateMinutes(day.exercises) })}`),
      previewList(day.exercises)),
    hasActive ? null : h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: openDayPicker }, t('pickDifferentDay')));
}

async function markDone(idx) {
  const day = state.program.days[idx];
  const ok = await confirmSheet({ title: t('markDoneTitle', { day: day.title || t('untitledDay') }), message: t('markDoneBody'), confirmLabel: t('markDone') });
  if (!ok) return;
  logCheckOff(idx);
  toast(t('markedDone'));
  app.refresh();
}

function goalsCard() {
  const goals = state.program.goals || [];
  if (!goals.length) return null;
  // Starts folded on every fresh load (one line, tap to open).
  return h('details', {
    class: 'card goals-card', open: goalsOpen ? true : null,
    ontoggle: (ev) => { goalsOpen = ev.target.open; }
  },
  h('summary', null, h('span', { class: 'card-title' }, icon('star', 20), t('weeklyGoals'))),
  h('ul', { class: 'goals-list' }, goals.map((g) => h('li', null, g))));
}

function emptyProgramCard() {
  return h('section', { class: 'card' },
    h('h2', { class: 'card-title' }, t('noDaysTitle')),
    h('p', { class: 'muted' }, t('noDaysBody')),
    h('a', { class: 'btn btn-primary btn-big', href: '#/program' }, t('editProgram')));
}

function resumeCard() {
  const a = state.active;
  const done = a.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  return h('section', { class: 'card resume-card' },
    h('p', { class: 'eyebrow' }, t('inProgress')),
    h('h2', { class: 'display-2' }, a.dayTitle),
    h('p', { class: 'muted' }, `${t('startedAt', { time: fmtTime(a.startedAt) })} · ${tn('setsLogged', done)}`),
    h('div', { class: 'btn-col' },
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => go('#/workout') }, icon('play'), t('resume')),
      h('button', {
        class: 'btn btn-ghost', type: 'button',
        onclick: async () => {
          const ok = await confirmSheet({ title: t('discardTitle'), message: t('discardBody'), confirmLabel: t('discardWorkout'), cancelLabel: t('keepIt'), danger: true });
          if (ok) { discardActive(); app.refresh(); }
        }
      }, t('discardWorkout'))));
}

function openDayPicker() {
  const days = state.program.days;
  const nextIdx = nextDayIndex();
  const pick = (i) => {
    const d = days[i];
    if (d.exercises.length) openStartSheet(i, 'full');
    else openEmptyDaySheet(i);
  };
  const close = openSheet({
    title: t('pickDay'),
    body: h('div', null,
      h('p', { class: 'muted' }, t('pickDayHelp')),
      h('div', { class: 'option-list' }, days.map((d, i) => h('div', { class: 'day-pick' },
        h('button', { class: 'option grow', type: 'button', disabled: d.rest, onclick: () => { close(); pick(i); } },
          h('span', { class: 'option-text' },
            d.weekday != null ? h('small', { class: 'opt-eyebrow' }, weekdayName(d.weekday)) : null,
            h('b', null, d.title || t('untitledDay')),
            h('small', null, d.rest ? t('restDay') : d.exercises.length ? tn('exerciseCount', d.exercises.length) : t('noExercisesYet'))),
          i === nextIdx ? h('span', { class: 'tag tag-accent' }, t('upNext')) : null),
        d.minimum.exercises.length ? h('button', {
          class: 'btn btn-secondary btn-mini', type: 'button',
          'aria-label': t('minimumFor', { day: d.title }), onclick: () => { close(); openStartSheet(i, 'minimum'); }
        }, icon('home', 18), t('minimumShort')) : null))))
  });
}

function openEmptyDaySheet(i) {
  const d = state.program.days[i];
  const close = openSheet({
    title: d.title || t('untitledDay'),
    body: h('div', null,
      h('p', { class: 'muted' }, t('noExercisesDay')),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => { close(); logCheckOff(i); toast(t('markedDone')); app.refresh(); } }, icon('check'), t('markDone')),
        h('a', { class: 'btn btn-secondary btn-big', href: dayHref(d), onclick: () => close() }, icon('plus'), t('addExercises'))))
  });
}

export function openStartSheet(idx, kind, { combine = false } = {}) {
  const days = state.program.days;
  const day = days[idx];
  const list = kind === 'minimum' ? day.minimum.exercises : day.exercises;
  const fIdx = combine ? followingIndex(idx) : null;
  const extras = fIdx != null ? priorityLifts(days[fIdx]) : [];
  const heavy = kind === 'full' ? [...list, ...extras].filter((e) => e.wristLoad === 'high') : [];
  const swappable = heavy.filter((e) => e.swaps.some((s) => s.wristFriendly)).length;
  let wrist = false;
  const begin = (energy) => { close(); startSession(idx, kind, { wrist, combineWith: fIdx, energy }); go('#/workout'); };
  const close = openSheet({
    title: kind === 'minimum' ? t('minimumAtHome') : t('readyTitle'),
    body: h('div', null,
      h('p', { class: 'eyebrow' }, kind === 'minimum' ? t('minimumEyebrow', { n: day.minimum.minutes }) : dayLabel(day, idx)),
      h('h3', { class: 'display-3' }, kind === 'minimum' ? (day.minimum.title || day.title) : day.title),
      kind === 'minimum' ? h('p', { class: 'muted' }, t('minimumExplain')) : null,
      previewList(list),
      extras.length ? h('div', { class: 'extra-box' },
        h('p', { class: 'eyebrow' }, t('plusFrom', { day: days[fIdx].title })),
        previewList(extras),
        h('p', { class: 'fine' }, t('combineSkipNote', { day: days[fIdx].title }))) : null,
      heavy.length ? toggleRow({
        label: t('wristBadToday'),
        sub: swappable ? tn('wristWillSwap', swappable) : t('wristNoSwaps'),
        checked: false,
        onChange: (v) => { wrist = v; }
      }) : null,
      kind === 'minimum'
        ? h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => begin('normal') }, icon('play'), t('startMinimum'))
        : h('div', { class: 'checkin' },
          h('h4', { class: 'checkin-q' }, t('energyQuestion')),
          h('p', { class: 'fine' }, t('energyTapToStart')),
          energyChoices(begin),
          h('p', { class: 'fine goal-line' }, t('goalLine', { g: goalLabel(state.settings.goal) }), ' ',
            h('a', { href: '#/settings', onclick: () => close() }, t('change')))))
  });
}
