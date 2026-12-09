// A week as seven day cells (Monday first): filled = a workout that day, half = a minimum at home.
import { h } from '../ui.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { state } from '../state.js';
import { addDays, dayKey, sessionKind, dayForDate } from '../logic.js';
import { weekdayName } from '../format.js';

export function weekStrip(ws, { small = false } = {}) {
  const todayK = dayKey(new Date());
  const done = [];
  const cells = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const k = dayKey(d);
    const list = state.sessions.filter((s) => dayKey(s.startedAt) === k);
    const full = list.some((s) => sessionKind(s) === 'full');
    const half = !full && list.length > 0;
    const pd = dayForDate(d);
    if (full || half) done.push(weekdayName(d.getDay(), 'short'));
    cells.push(h('span', { class: 'wd' + (full ? ' full' : half ? ' half' : '') + (k === todayK ? ' today' : '') + (pd && pd.rest ? ' rest' : '') },
      small ? null : h('span', { class: 'wd-l' }, weekdayName(d.getDay(), 'narrow')),
      h('span', { class: 'wd-c' }, full ? icon('check', small ? 12 : 16) : null)));
  }
  return h('div', { class: 'wd-strip' + (small ? ' sm' : ''), role: 'img', 'aria-label': done.length ? t('daysDone', { days: done.join(', ') }) : t('noDaysDone') }, cells);
}
