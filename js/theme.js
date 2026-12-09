import { state } from './state.js';
import { DB_NAME } from './config.js';

const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
export const THEME_HINT_KEY = DB_NAME + ':theme';

export function applyTheme() {
  const { theme, mode } = state.settings;
  const scheme = mode === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : mode;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.scheme = scheme;
  root.style.colorScheme = scheme;
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg || '#F6F0EA'));
  try { localStorage.setItem(THEME_HINT_KEY, JSON.stringify({ theme, mode })); } catch { /* ignore */ }
}

if (mq) {
  const onChange = () => { if (state.settings.mode === 'auto') applyTheme(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
}
