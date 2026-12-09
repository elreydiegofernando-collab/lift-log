// "Ideas for this app": a type and a text box, always saved on the phone.
// Home server copy: also sent to the app's own server; Share is a backup way.
// GitHub Pages copy: there is no server, so Share (Messages, Mail) is how a note goes out. Where the phone
// has no share sheet: an email with no address filled in, or copy the text.
import { h, mount, toast, pageHead, field, app, openSheet, copyText } from '../ui.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { state, save } from '../state.js';
import { fmtDay, fmtTime } from '../format.js';
import { addFeedback, flushFeedback, canSend, hasUnsent } from '../feedback.js';
import { APP_NAME } from '../config.js';

let draftType = 'idea';
let draftText = '';

const typeLabel = (k) => (k === 'bug' ? t('fbBug') : k === 'goals' ? t('fbGoals') : t('fbIdea'));
const shareBody = (f) => `${typeLabel(f.type)}: ${f.text}`;

function markShared(entry) {
  if (!entry || canSend) return; // the home copy keeps its own Sent / queued status
  entry.status = 'shared';
  entry.sharedAt = new Date().toISOString();
  save.feedback();
  if (location.hash === '#/feedback') app.refresh();
}

// Call straight from a tap: the phone opens the share sheet only for a tap.
async function shareText(f, entry) {
  if (navigator.share) {
    try {
      await navigator.share({ title: APP_NAME, text: shareBody(f) });
      markShared(entry);
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  otherWays(f, entry);
}

function otherWays(f, entry) {
  const subject = `${APP_NAME}: ${typeLabel(f.type)}`;
  const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(f.text)}`;
  const close = openSheet({
    title: t('fbSendTitle'),
    body: h('div', null,
      h('p', { class: 'sheet-msg' }, t('fbSendBody')),
      h('div', { class: 'btn-col' },
        h('a', {
          class: 'btn btn-primary btn-big', href: mailto,
          onclick: () => { markShared(entry); setTimeout(() => close(), 400); }
        }, icon('share'), t('fbEmailIt')),
        h('button', {
          class: 'btn btn-secondary btn-big', type: 'button',
          onclick: async () => {
            if (await copyText(shareBody(f))) { toast(t('fbCopied'), 3000); markShared(entry); close(); }
            else toast(t('fbShareUnavailable'), 3000);
          }
        }, icon('note'), t('fbCopy'))))
  });
}

function statusOf(f) {
  if (f.status === 'sent') return { text: t('fbSent'), ic: 'check', done: true };
  if (f.status === 'shared') return { text: t('fbShared'), ic: 'check', done: true };
  if (canSend) return { text: t('fbQueued'), ic: 'timer', done: false };
  return { text: t('fbSaved'), ic: 'note', done: false };
}

export function renderFeedback(el) {
  const draw = () => renderFeedback(el);
  const ta = h('textarea', { class: 'text-input', rows: '5', placeholder: t('fbPlaceholder'), 'aria-label': t('fbTextLabel') });
  ta.value = draftText;
  ta.addEventListener('input', () => { draftText = ta.value; });

  const types = h('div', { class: 'option-list fb-types', role: 'radiogroup', 'aria-label': t('fbTypeLabel') },
    ['idea', 'bug', 'goals'].map((k) => h('button', {
      class: 'option fb-type' + (draftType === k ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(draftType === k),
      onclick: () => { draftType = k; draw(); }
    }, h('span', { class: 'fb-radio', 'aria-hidden': 'true' }), h('span', { class: 'option-text' }, h('b', null, typeLabel(k))))));

  const takeText = () => {
    const text = ta.value.trim();
    if (!text) { toast(t('fbEmpty')); ta.focus(); return null; }
    return text;
  };

  // Home server copy: save, then send to the server.
  const onSaveSend = async () => {
    const text = takeText();
    if (!text) return;
    const f = addFeedback(draftType, text);
    await save.feedback();
    draftText = '';
    draw();
    const sent = await flushFeedback();
    toast(f.status === 'sent' ? t('fbSentToast') : t('fbQueuedToast'), 3000);
    if (sent || f.status === 'sent') draw();
  };

  // GitHub Pages copy: save, and open the share sheet from the same tap (no waiting first).
  const onSaveShare = () => {
    const text = takeText();
    if (!text) return;
    const f = addFeedback(draftType, text);
    save.feedback();
    draftText = '';
    shareText(f, f).finally(() => { if (location.hash === '#/feedback') draw(); });
  };

  const onJustSave = async () => {
    const text = takeText();
    if (!text) return;
    addFeedback(draftType, text);
    await save.feedback();
    draftText = '';
    draw();
    toast(t('fbSavedToast'), 2500);
  };

  const buttons = canSend
    ? [
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: onSaveSend }, icon('check'), t('fbSave')),
      h('button', {
        class: 'btn btn-secondary btn-big', type: 'button',
        onclick: () => { const text = takeText(); if (text) shareText({ type: draftType, text }, null); }
      }, icon('share'), t('fbShare'))]
    : [
      h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: onSaveShare }, icon('share'), t('fbSaveShare')),
      h('button', { class: 'btn btn-secondary btn-big', type: 'button', onclick: onJustSave }, icon('check'), t('fbJustSave'))];

  const list = [...state.feedback].reverse();
  mount(el,
    pageHead(t('feedbackTitle'), { back: { href: '#/settings', label: t('settings') } }),
    h('section', { class: 'card' },
      field(t('fbTypeLabel'), types),
      field(t('fbTextLabel'), ta),
      h('p', { class: 'fine' }, canSend ? t('fbWhere') : t('fbWherePages')),
      h('div', { class: 'btn-col' }, buttons)),
    list.length ? h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, canSend ? t('fbYours') : t('fbYoursPages')),
      h('ul', { class: 'fb-list' }, list.map((f) => {
        const st = statusOf(f);
        return h('li', { class: 'fb-item' },
          h('div', { class: 'fb-head' },
            h('span', { class: 'tag' }, typeLabel(f.type)),
            h('small', null, `${fmtDay(f.created)} · ${fmtTime(f.created)}`)),
          h('p', { class: 'fb-text' }, f.text),
          h('div', { class: 'fb-foot' },
            h('span', { class: 'fb-status' + (st.done ? ' sent' : '') }, icon(st.ic, 16), st.text),
            h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => shareText(f, f) }, icon('share', 18), t('fbShare'))));
      }))) : null);

  // Home server copy: retry anything still queued when this screen opens.
  if (hasUnsent()) {
    flushFeedback().then((n) => { if (n && location.hash === '#/feedback') app.refresh(); });
  }
}
