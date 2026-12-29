// What the browser version can do once it is installed: open files, work offline and update itself.
import { h } from '../interface/ui.js';

let offer = null;
let changed = () => {};
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; changed(); });
addEventListener('appinstalled', () => { offer = null; changed(); });

export const canInstall = () => !!offer;
export async function install() {
  const event = offer;
  offer = null; // the browser only lets each offer be used once
  await event?.prompt();
  changed();
}

function showUpdate(worker) {
  if (document.querySelector('.update')) return;
  const notice = h('div.toast.update', { role: 'status' }, 'A new version of LaTeXic is ready.',
    h('button', { type: 'button', id: 'update-now', onclick: () => worker.postMessage('use-new-version') }, 'Reload'),
    h('button', { type: 'button', onclick: () => notice.remove() }, 'Later'));
  document.body.append(notice);
}

/** `openFiles(files)` receives files opened from the file manager; `save()` must finish before the page reloads. */
export function startPwa({ openFiles, save, onInstallChange }) {
  changed = onInstallChange;
  changed();
  globalThis.launchQueue?.setConsumer(async ({ files }) => {
    if (files?.length) openFiles(await Promise.all(files.map((f) => f.getFile())));
  });
  if (!('serviceWorker' in navigator)) return;
  let controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    // The first time, the page is already the right version.
    if (!controlled) { controlled = true; return; }
    await save();
    location.reload();
  });
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const watch = (worker) => worker?.addEventListener('statechange', () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate(worker); });
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch((e) => console.warn('The app cannot be kept for offline use:', e));
}
