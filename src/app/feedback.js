// "Send feedback or report a bug". LaTeXic has no server of its own, so the message goes out from the user's own mail.
// To use a server later, only `deliver` changes.
import { h, dialog, toast } from '../interface/ui.js';
import { createPuzzle } from '../interface/puzzle.js';

export const ADDRESS = 'latexic@dipchakraborty.dev';
const KINDS = { feedback: ['Feedback', 'What would make LaTeXic better for you?'], bug: ['Bug', 'What did you do, what did you expect, and what happened?'] };
// Windows cuts longer addresses off.
const LONGEST = 2000;

/** The mail as { subject, body }. */
export function compose({ kind, text, details }) {
  const first = text.trim().split('\n')[0];
  return { subject: `[LaTeXic ${KINDS[kind][0].toLowerCase()}] ${first.length > 70 ? `${first.slice(0, 67)}...` : first}`, body: `${text.trim()}${details ? `\n\n---\n${details}` : ''}` };
}
const query = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
/** Addresses that open the mail, filled in. `short` tells that the text did not fit and has to be pasted. */
export function mailLinks({ subject, body }) {
  const make = (text) => ({ mail: `mailto:${ADDRESS}?${query({ subject, body: text.replace(/\n/g, '\r\n') })}`, gmail: `https://mail.google.com/mail/?${query({ view: 'cm', fs: '1', to: ADDRESS, su: subject, body: text })}` });
  const whole = make(body);
  return whole.mail.length <= LONGEST ? { ...whole, short: false } : { ...make('(Paste your message here: it has been copied.)'), gmail: whole.gmail.length < 6000 ? whole.gmail : make('(Paste your message here: it has been copied.)').gmail, short: true };
}

const open = (url) => window.open(url, '_blank', 'noopener');
async function deliver(message) {
  const links = mailLinks(message);
  const copy = () => navigator.clipboard.writeText(`To: ${ADDRESS}\nSubject: ${message.subject}\n\n${message.body}`);
  if (links.short) await navigator.clipboard.writeText(message.body).catch(() => {});
  open(links.mail);
  await dialog({
    title: 'One last step in your mail', ok: 'Done', cancel: false,
    message: links.short ? 'Your mail program opens with a new message. The text was too long to fill in, so it is copied: paste it, then press Send there.' : 'Your mail program opens with the message filled in. Press Send there and it is on its way.',
    body: h('div', {}, h('p.muted', {}, 'Nothing opened? Use one of these.'), h('div.cite-actions', {}, h('button', { type: 'button', id: 'feedback-gmail', onclick: () => open(links.gmail) }, 'Write it in Gmail'), h('button', { type: 'button', id: 'feedback-copy', onclick: () => copy().then(() => toast('Copied, with the address.')) }, 'Copy the message'))),
  });
}

let draft = { kind: 'feedback', text: '' };
/** `about()` gives a few lines on the program; they are shown before they are added. */
export async function sendFeedback({ kind, about }) {
  if (kind) draft.kind = kind;
  let solved = false;
  const details = about();
  const text = h('textarea', { id: 'feedback-text', rows: 6, value: draft.text, oninput: () => { draft.text = text.value; } });
  const label = h('label', { htmlFor: 'feedback-text' });
  const add = h('input', { type: 'checkbox', id: 'feedback-details' });
  const kinds = h('div.segment', { role: 'group', 'aria-label': 'Kind of message' }, Object.entries(KINDS).map(([id, [name]]) => h('button', { type: 'button', 'data-kind': id, onclick: () => { draft.kind = id; drawKind(); text.focus(); } }, id === 'bug' ? 'Report a bug' : name)));
  function drawKind() {
    for (const b of kinds.children) { const on = b.dataset.kind === draft.kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    label.textContent = KINDS[draft.kind][1];
    add.checked = draft.kind === 'bug';
  }
  drawKind();
  const r = await dialog({
    title: 'Feedback', ok: 'Submit', cancel: true,
    body: h('div.feedback', {}, kinds, h('div.field', {}, label, text), h('label.check', { htmlFor: 'feedback-details' }, add, 'Add details about this program'), h('details', {}, h('summary', {}, 'See the details'), h('pre', {}, details)),
      createPuzzle({ solved: () => { solved = true; } }), h('small.muted', {}, `Goes to ${ADDRESS} from your own mail. Nothing from your projects is added.`)),
    check: () => (!text.value.trim() ? 'Write a few words first.' : !solved ? 'Solve the quick check first.' : null),
    onOpen: () => text.focus(),
  });
  if (!r) return;
  const message = compose({ kind: draft.kind, text: text.value, details: add.checked ? details : '' });
  draft = { kind: 'feedback', text: '' };
  await deliver(message);
}
