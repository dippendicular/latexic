// Who writes here. It is kept on this device, in the settings, and is sent nowhere.
import { dialog, h, pickFiles } from '../interface/ui.js';

/** The last sign of an ORCID is made from the others, so most typing mistakes show. */
export function orcidFits(id) {
  let sum = 0;
  for (const c of id.replaceAll('-', '').slice(0, 15)) sum = (sum + Number(c)) * 2;
  return id.at(-1) === '0123456789X'[(12 - (sum % 11)) % 11];
}
const plain = (v) => v;
/** The part of an address that names the person, or what was typed when it is no address. */
const part = (host, before = '') => (v) => { const m = new RegExp(`^(?:https?://)?(?:[a-z]+\\.)*${host.replace('.', '\\.')}/${before}([^/?#]+)`, 'i').exec(v); return decodeURIComponent(m ? m[1] : v).replace(/^@/, ''); };
/** Every field: what it is called, how it is read, when it is right, and the address it leads to. */
export const FIELDS = {
  username: { label: 'Username', hint: 'Small letters, numbers and dashes. Not used anywhere yet.', read: (v) => v.replace(/^@/, '').toLowerCase(), fits: /^[a-z0-9](?:[a-z0-9]|[-_](?=[a-z0-9])){1,29}$/, wrong: 'A username has 2 to 30 small letters, numbers and single dashes.' },
  role: { label: 'Position', placeholder: 'PhD student', read: plain },
  affiliation: { label: 'University or company', placeholder: 'University of Dhaka', read: plain },
  field: { label: 'Research interests', placeholder: 'Federated learning, statistics', read: plain },
  orcid: { label: 'ORCID', placeholder: '0000-0002-1825-0097', read: (v) => { const id = part('orcid.org')(v).toUpperCase(); return /^\d{15}[\dX]$/.test(id) ? id.replace(/(.{4})(?=.)/g, '$1-') : id; }, fits: (v) => /^(\d{4}-){3}\d{3}[\dX]$/.test(v) && orcidFits(v), wrong: 'This is not a valid ORCID. It has 16 digits, such as 0000-0002-1825-0097.', link: (v) => `https://orcid.org/${v}` },
  scholar: { label: 'Google Scholar', hint: 'The address of your profile there.', read: (v) => /[?&]user=([\w-]+)/.exec(v)?.[1] ?? v, fits: /^[\w-]{12}$/, wrong: 'Copy the whole address of your Google Scholar profile. It has "user=" in it.', link: (v) => `https://scholar.google.com/citations?user=${v}` },
  github: { label: 'GitHub', placeholder: 'octocat', read: part('github.com'), fits: /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, wrong: 'This is not a name on GitHub.', link: (v) => `https://github.com/${v}` },
  linkedin: { label: 'LinkedIn', hint: 'The address of your profile, or the part after "/in/".', read: part('linkedin.com', 'in/'), fits: /^[\p{L}\p{N}-]{3,100}$/u, wrong: 'This is not a profile on LinkedIn.', link: (v) => `https://www.linkedin.com/in/${encodeURIComponent(v)}` },
  website: { label: 'Website', placeholder: 'example.org', read: (v) => (/^[a-z][a-z\d+.-]*:/i.test(v) ? v : `https://${v}`), fits: (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) && u.hostname.includes('.'); } catch { return false; } }, wrong: 'This is not the address of a website.', link: plain, show: (v) => v.replace(/^https?:\/\/(www\.)?|\/$/g, '') },
};
/** { value } as it is kept, or { error }. Empty is always right. */
export function readField(key, typed) {
  const f = FIELDS[key];
  const text = String(typed ?? '').trim();
  if (!text) return { value: '' };
  let value;
  try { value = f.read(text).trim(); } catch { return { error: f.wrong }; }
  if (value.length > 200) return { error: `${f.label} is too long.` };
  return !f.fits || (f.fits instanceof RegExp ? f.fits.test(value) : f.fits(value)) ? { value } : { error: f.wrong };
}
/** For settings.json, which anybody can edit. */
export const validProfile = (p) => !!p && typeof p === 'object' && !Array.isArray(p) && Object.entries(p).every(([k, v]) => Object.hasOwn(FIELDS, k) && typeof v === 'string' && readField(k, v).value === v);

/** Cuts a picture to a square and makes it small. */
async function square(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error('This file is not a picture that can be shown.'); });
    const side = Math.min(img.naturalWidth, img.naturalHeight) || 1;
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return await new Promise((r) => { canvas.toBlob(r, 'image/png'); });
  } finally { URL.revokeObjectURL(url); }
}
export const initialsOf = (name) => name.split(/\s+/).filter(Boolean).map((w) => [...w][0]).filter((_, i, l) => i === 0 || i === l.length - 1).join('').toUpperCase();

/** Resolves to { author, email, profile, picture }, or null. `picture` is a Blob, or null for none. */
export async function editProfile({ author, email, profile, picture }) {
  let now = picture;
  let url = null;
  const face = h('div.avatar');
  const less = h('button', { type: 'button', onclick: () => { now = null; draw(); } }, 'Remove');
  const note = h('small', { role: 'status' }, 'Kept on this device. Nothing here is sent anywhere.');
  const draw = () => {
    if (url) URL.revokeObjectURL(url);
    url = now ? URL.createObjectURL(now) : null;
    face.replaceChildren(url ? h('img', { src: url, alt: 'Your picture' }) : initialsOf(author) || h('i'));
    less.hidden = !now;
  };
  const choose = async () => { const [file] = await pickFiles('image/*'); if (!file) return; try { now = await square(file); note.textContent = 'Kept on this device. Nothing here is sent anywhere.'; draw(); } catch (e) { note.textContent = e.message; } };
  draw();
  const r = await dialog({
    title: 'Your profile', ok: 'Save', wide: true,
    body: h('div.profile-picture', {}, face, h('div', {}, h('div.cite-actions', {}, h('button', { type: 'button', id: 'choose-picture', onclick: choose }, 'Choose a picture'), less), note)),
    fields: [{ name: 'author', label: 'Name', value: author, hint: 'Also filled in when you start from a template.' }, { name: 'email', label: 'Email', value: email },
      ...Object.entries(FIELDS).map(([name, f]) => ({ name, label: f.label, hint: f.hint, placeholder: f.placeholder, value: profile[name] ?? '' }))],
    check: (v) => Object.keys(FIELDS).map((k) => readField(k, v[k]).error).find(Boolean) ?? '',
  });
  if (url) URL.revokeObjectURL(url);
  if (!r) return null;
  return { author: r.author.trim().slice(0, 200), email: r.email.trim().slice(0, 200), picture: now, profile: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, readField(k, r[k]).value]).filter(([, v]) => v)) };
}

/** The part of the first page about the person. */
export function profileCard({ author, profile, picture, edit }) {
  const { username, role, affiliation, field } = profile;
  const links = Object.entries(FIELDS).filter(([k, f]) => f.link && profile[k]);
  const some = author || picture || Object.keys(profile).length;
  return [h('button.avatar', { type: 'button', id: 'edit-picture', title: 'Your profile', 'aria-label': 'Your profile', onclick: edit }, picture ? h('img', { src: picture, alt: '' }) : initialsOf(author) || h('i')),
    h('div.me-text', {}, author ? h('h2', {}, author) : null, username ? h('span.muted', {}, `@${username}`) : null, role || affiliation ? h('p', {}, [role, affiliation].filter(Boolean).join(', ')) : null, field ? h('p.muted', {}, field) : null,
      links.length ? h('ul.me-links', {}, links.map(([k, f]) => h('li', {}, h('a', { href: f.link(profile[k]), target: '_blank', rel: 'noopener noreferrer', title: f.link(profile[k]) }, k === 'website' ? f.show(profile[k]) : f.label)))) : null,
      h('button.quiet', { type: 'button', id: 'edit-profile', onclick: edit }, some ? 'Edit profile' : 'Add your name'))];
}
