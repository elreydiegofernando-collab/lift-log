// Feedback ("Ideas for this app"): always saved on the phone first.
//
// Home server copy (FEEDBACK_POST = true in js/edition.js): then sent to the app's own server.
// Request (same origin, relative URL so it works under any sub-path):
//   POST api/feedback   Content-Type: application/json
//   { "type": "idea" | "bug" | "goals", "text": "...", "created": "<ISO 8601>", "appVersion": "1.2.0", "lang": "en" | "es", "id": "<entry id>" }
// Any 2xx answer marks the entry Sent. Anything else (offline, away from home, no server) keeps it queued;
// queued entries are tried again each time the app opens and when the feedback screen opens.
//
// GitHub Pages copy (FEEDBACK_POST = false): nothing is ever sent by the app. Entries stay on the phone
// (status "saved") and go out with the Share button (Messages, Mail), marked "shared" once shared.
import { state, save, uid } from './state.js';
import { APP_VERSION } from './config.js';
import { FEEDBACK_POST } from './edition.js';
import { getLang } from './i18n.js';

export const FEEDBACK_TYPES = ['idea', 'bug', 'goals'];
export const canSend = FEEDBACK_POST === true;
const URL_PATH = 'api/feedback';
let flushing = null;

export function addFeedback(type, text) {
  const entry = {
    id: uid('f'),
    type: FEEDBACK_TYPES.includes(type) ? type : 'idea',
    text: String(text || '').trim(),
    created: new Date().toISOString(),
    appVersion: APP_VERSION,
    lang: getLang(),
    status: canSend ? 'queued' : 'saved',
    sentAt: null
  };
  state.feedback.push(entry);
  return entry;
}

export const requestBody = (f) => ({ type: f.type, text: f.text, created: f.created, appVersion: f.appVersion, lang: f.lang, id: f.id });

async function sendOne(f) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tm = ctrl ? setTimeout(() => ctrl.abort(), 8000) : 0;
  try {
    const res = await fetch(URL_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody(f)),
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    });
    if (!res.ok) return false;
    f.status = 'sent';
    f.sentAt = new Date().toISOString();
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(tm);
  }
}

// Try every queued entry once. Returns how many were sent. Does nothing when this copy has no server.
export function flushFeedback() {
  if (!canSend) return Promise.resolve(0);
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    for (const f of state.feedback) {
      if (f.status === 'sent') continue;
      if (await sendOne(f)) sent += 1;
    }
    if (sent) await save.feedback();
    return sent;
  })().finally(() => { flushing = null; });
  return flushing;
}

export const hasUnsent = () => canSend && state.feedback.some((f) => f.status !== 'sent');
