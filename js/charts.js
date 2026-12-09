// Tiny inline-SVG charts (no library). Colors come from CSS classes and theme variables.
const NS = 'http://www.w3.org/2000/svg';
const DAY = 86400000;

function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
  for (const c of kids.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

function niceTicks(min, max, count = 4) {
  if (min === max) { const d = Math.abs(min) * 0.1 || 1; min -= d; max += d; }
  const step0 = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const n = step0 / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi: hi === lo ? lo + step : hi, ticks };
}

// series: [{ points: [{x, y}], cls, dots, area }]
// xPad widens a single-point chart; xTicks (optional) picks which x values get a label.
export function lineChart({ series, fmtY = (v) => String(v), fmtX, label = '', height = 210, xPad = 3 * DAY, xTicks = null }) {
  const all = series.flatMap((se) => se.points);
  const W = 340; const H = height; const L = 42; const R = 14; const T = 14; const B = 28;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': label });
  if (!all.length) return svg;
  let xmin = Math.min(...all.map((p) => p.x));
  let xmax = Math.max(...all.map((p) => p.x));
  if (xmin === xmax) { xmin -= xPad; xmax += xPad; }
  const { lo, hi, ticks } = niceTicks(Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y)));
  const X = (x) => L + ((x - xmin) / (xmax - xmin)) * (W - L - R);
  const Y = (y) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
  ticks.forEach((v) => {
    svg.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'chart-grid' }));
    svg.append(s('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'chart-tick' }, fmtY(v)));
  });
  const xs = xTicks ? [...xTicks] : [xmin, xmax];
  if (!xTicks && all.length > 2) xs.splice(1, 0, (xmin + xmax) / 2);
  xs.forEach((x, i) => svg.append(s('text', {
    x: X(x), y: H - 8, class: 'chart-tick',
    'text-anchor': xs.length === 1 ? 'middle' : i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle'
  }, fmtX(x))));
  series.forEach((se) => {
    const pts = [...se.points].sort((a, b) => a.x - b.x);
    if (!pts.length) return;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');
    if (se.area && pts.length > 1) {
      svg.append(s('path', { d: `${d} L${X(pts[pts.length - 1].x).toFixed(1)} ${H - B} L${X(pts[0].x).toFixed(1)} ${H - B} Z`, class: 'chart-area' }));
    }
    if (pts.length > 1) svg.append(s('path', { d, class: se.cls || 'chart-line' }));
    if (se.dots || pts.length === 1) {
      const r = pts.length > 40 ? 2.5 : 4;
      pts.forEach((p) => svg.append(s('circle', { cx: X(p.x).toFixed(1), cy: Y(p.y).toFixed(1), r, class: 'chart-pt' })));
    }
  });
  return svg;
}

// bars: [{ start, full, half }]; half counts as 0.5 each.
export function barChart({ bars, target, fmtX, label = '' }) {
  const W = 340; const H = 180; const L = 26; const R = 8; const T = 12; const B = 26;
  const maxV = Math.max(target, ...bars.map((b) => b.full + b.half * 0.5), 1);
  const top = Math.ceil(maxV);
  const bw = (W - L - R) / bars.length;
  const Y = (v) => T + (1 - v / top) * (H - T - B);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': label });
  const stepY = top > 8 ? 2 : 1;
  for (let v = 0; v <= top; v += stepY) {
    svg.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'chart-grid' }));
    svg.append(s('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'chart-tick' }, String(v)));
  }
  bars.forEach((b, i) => {
    const x = L + i * bw + bw * 0.18;
    const w = bw * 0.64;
    if (b.full) svg.append(s('rect', { x, y: Y(b.full), width: w, height: Y(0) - Y(b.full), rx: 3, class: 'bar-full' }));
    if (b.half) {
      const y1 = Y(b.full + b.half * 0.5);
      svg.append(s('rect', { x, y: y1, width: w, height: Y(b.full) - y1, rx: 3, class: 'bar-half' }));
    }
    if (i % 3 === 0 || i === bars.length - 1) {
      svg.append(s('text', { x: x + w / 2, y: H - 8, 'text-anchor': 'middle', class: 'chart-tick' }, fmtX(b.start)));
    }
  });
  svg.append(s('line', { x1: L, x2: W - R, y1: Y(target), y2: Y(target), class: 'chart-target' }));
  return svg;
}
