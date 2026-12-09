// The app's own exercise names (the optional Suggested exercises and the easier versions the program
// offers) and their one-line how-tos, shown in the language picked in Settings.
// Names from the program itself are never translated: they stay exactly as written.
// Only the display changes. The saved name is not touched, so history keeps matching.
import LIBRARY, { EASIER } from '../data/suggestions.js';
import shipped from '../data/program.js';
import { state } from './state.js';
import { getLang } from './i18n.js';

const key = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// key in either language -> { en, es }
let names = new Map();
let hows = new Map();
let builtFor;

// Built from the program as loaded or shipped (a few of its names match a suggested name; those stay as
// written). Rebuilt when a different program is loaded.
function build() {
  const src = state.base || shipped;
  if (builtFor === src) return;
  builtFor = src;
  const own = new Set();
  for (const d of src.days || []) {
    for (const e of d.exercises || []) own.add(key(e.name));
    for (const e of (d.minimum && d.minimum.exercises) || []) own.add(key(e.name));
  }
  names = new Map();
  hows = new Map();
  const add = (map, en, es, skipOwn) => {
    if (!en || !es) return;
    const pair = { en, es };
    for (const s of [en, es]) {
      const k = key(s);
      if (skipOwn && own.has(k)) continue;
      if (!map.has(k)) map.set(k, pair);
    }
  };
  for (const g of LIBRARY) {
    for (const it of g.items) {
      add(names, it.en.name, it.es.name, true);
      add(hows, it.en.how, it.es.how, false);
    }
  }
  for (const it of EASIER) add(names, it.en, it.es, true);
}

const pick = (which, text) => {
  build();
  const map = which === 'names' ? names : hows;
  const m = map.get(key(text));
  if (!m) return text;
  const want = getLang() === 'es' ? 'es' : 'en';
  return key(text) === key(m[want]) ? text : m[want];
};

// An exercise name for display.
export const exName = (name) => pick('names', name);
// A suggested exercise's how-to line for display.
export const exHow = (text) => pick('hows', text);
