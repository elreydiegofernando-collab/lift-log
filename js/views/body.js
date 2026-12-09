// Body log: body weight and optional measurements, with a 7-day average trend.
import { h, mount, confirmSheet, toast, segmented, pageHead, emptyState, field } from '../ui.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save, uid } from '../state.js';
import { dayKey, fromDayKey, convertWeight, convertLength, rollingAverage } from '../logic.js';
import { fmtDay, fmtShortDate, fmtNum, unitLabel, lengthUnit } from '../format.js';
import { lineChart } from '../charts.js';

const MEASURES = ['waist', 'hips', 'glutes', 'thigh'];
let metric = 'weight';
let formDate = null;
let showMeasures = false;

const valueIn = (entry, key) => {
  const v = entry[key];
  if (v == null || v === '') return null;
  return key === 'weight' ? convertWeight(v, entry.wUnit, unitLabel()) : convertLength(v, entry.lUnit, lengthUnit());
};

export function renderBody(el) {
  const draw = () => renderBody(el);
  const entries = [...state.body].sort((a, b) => a.date.localeCompare(b.date));
  const date = formDate || dayKey(new Date());
  const existing = state.body.find((b) => b.date === date);
  const u = unitLabel();
  const lu = lengthUnit();

  const dateInput = h('input', { class: 'text-input', type: 'date', value: date, max: dayKey(new Date()) });
  dateInput.addEventListener('change', () => { formDate = dateInput.value || null; draw(); });
  const mk = (key, unit) => {
    const v = existing ? valueIn(existing, key) : null;
    return h('input', { class: 'text-input num', type: 'number', inputmode: 'decimal', step: 'any', min: '0', value: v == null ? '' : String(v), 'data-key': key, placeholder: unit, 'aria-label': `${t('m_' + key)} (${unit})` });
  };
  const wInput = mk('weight', u);
  const mInputs = MEASURES.map((k) => [k, mk(k, lu)]);
  const hasMeasures = existing && MEASURES.some((k) => existing[k] != null && existing[k] !== '');

  const onSave = async () => {
    const read = (inp) => { const v = parseFloat(inp.value); return Number.isNaN(v) || v <= 0 ? null : v; };
    const rec = { weight: read(wInput) };
    mInputs.forEach(([k, inp]) => { rec[k] = read(inp); });
    if (Object.values(rec).every((v) => v == null)) { toast(t('bodyNothing')); wInput.focus(); return; }
    let e = state.body.find((b) => b.date === date);
    if (!e) { e = { id: uid('b'), date }; state.body.push(e); }
    Object.assign(e, rec, { wUnit: u, lUnit: lu });
    await save.body();
    formDate = null;
    toast(t('bodySaved'));
    draw();
  };

  const available = ['weight', ...MEASURES].filter((k) => entries.some((e) => valueIn(e, k) != null));
  if (!available.includes(metric)) metric = available[0] || 'weight';
  const points = entries.map((e) => ({ x: fromDayKey(e.date).getTime(), y: valueIn(e, metric) })).filter((p) => p.y != null);
  const avg = rollingAverage(points, 7).map((p) => ({ ...p, y: Math.round(p.y * 10) / 10 }));
  const unitNow = metric === 'weight' ? u : lu;
  const last = points[points.length - 1];

  const formCard = h('section', { class: 'card', id: 'body-form' },
    h('h2', { class: 'card-title' }, existing ? t('bodyEdit') : t('bodyLog')),
    h('div', { class: 'grid-2' },
      field(t('date'), dateInput),
      field(`${t('m_weight')} (${u})`, wInput)),
    h('details', { class: 'measures', open: showMeasures || hasMeasures, ontoggle: (ev) => { showMeasures = ev.target.open; } },
      h('summary', null, t('addMeasurements'), h('small', null, t('optional'))),
      h('div', { class: 'measure-grid' }, mInputs.map(([k, inp]) => field(`${t('m_' + k)} (${lu})`, inp)))),
    h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: onSave }, existing ? t('saveChanges') : t('save')));

  mount(el,
    pageHead(t('body')),
    points.length ? null : formCard,
    points.length ? h('section', { class: 'card chart-card' },
      available.length > 1 ? segmented(available.map((k) => [k, t('m_' + k)]), metric, (v) => { metric = v; draw(); }, { label: t('chartMetric'), className: 'seg-wrap' }) : null,
      h('div', { class: 'chart-head' },
        h('span', { class: 'chart-title' }, `${t('m_' + metric)} (${unitNow})`),
        last ? h('span', { class: 'chart-best' }, `${t('latest')}: ${fmtNum(last.y, 1)}`) : null),
      lineChart({
        series: [{ points, cls: 'chart-line faint', dots: true }, { points: avg, cls: 'chart-avg' }],
        fmtY: (v) => fmtNum(v, 1), fmtX: fmtShortDate, label: `${t('m_' + metric)} ${t('trend')}`
      }),
      h('p', { class: 'legend' }, h('span', { class: 'sw sw-dot' }), t('dailyEntry'), h('span', { class: 'sw sw-avg' }), t('sevenDayAvg'))) : null,
    points.length ? formCard : null,
    entries.length ? h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('entries')),
      h('ul', { class: 'body-list' }, [...entries].reverse().map((e) => {
        const parts = [];
        const w = valueIn(e, 'weight');
        if (w != null) parts.push(`${fmtNum(w, 1)} ${u}`);
        MEASURES.forEach((k) => { const v = valueIn(e, k); if (v != null) parts.push(`${t('m_' + k)} ${fmtNum(v, 1)}`); });
        return h('li', null,
          h('button', { class: 'body-item', type: 'button', onclick: () => { formDate = e.date; showMeasures = true; draw(); document.getElementById('body-form')?.scrollIntoView({ block: 'start' }); } },
            h('b', null, fmtDay(fromDayKey(e.date))), h('small', null, parts.join(' · '))),
          h('button', {
            class: 'icon-btn', type: 'button', 'aria-label': t('deleteEntry'),
            onclick: async () => {
              if (!(await confirmSheet({ title: t('deleteEntryTitle'), message: fmtDay(fromDayKey(e.date)), confirmLabel: t('delete'), danger: true }))) return;
              state.body = state.body.filter((b) => b.id !== e.id);
              await save.body();
              draw();
            }
          }, icon('trash', 18)));
      }))) : emptyState(t('bodyEmpty')));
}
