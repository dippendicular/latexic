// Preparing uploaded images and showing them before they are added.
import { h, dialog } from './ui.js';
const pdfThumb = (...args) => import('../compiling/pdf.js').then((m) => m.pdfThumb(...args));

const DIRECT = { 'image/png': '.png', 'image/jpeg': '.jpg' };
export const isMedia = (f) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif|pdf)$/i.test(f.name);
export const fileSize = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);

async function decodeImage(blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); return null; }
  return { url, img, width: img.naturalWidth, height: img.naturalHeight };
}

/** Reads one file, converting formats LaTeX cannot place into PNG. */
export async function prepareMedia(file) {
  const name = (file.name || 'image.png').replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '') || 'image.png';
  const bytes = new Uint8Array(await file.arrayBuffer());
  const base = { name, bytes, notes: [] };
  if (/\.pdf$/i.test(name) || file.type === 'application/pdf') {
    try {
      const t = await pdfThumb(bytes, 400);
      return { ...base, ...t, unit: 'pt', notes: t.pages > 1 ? [`It has ${t.pages} pages. Only the first is placed.`] : [] };
    } catch { return { ...base, bad: 'This PDF cannot be opened.' }; }
  }
  const type = file.type || { png: 'image/png', svg: 'image/svg+xml', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif' }[name.split('.').pop().toLowerCase()] || 'image/jpeg';
  const shown = await decodeImage(new Blob([bytes], { type }));
  if (!shown) return { ...base, bad: 'This image is damaged or not a real image file.' };
  const { url, width, height, img } = shown;
  const small = width < 500 && type !== 'image/svg+xml' ? [`Only ${width} pixels wide, so it can look blurry when printed large.`] : [];
  if (DIRECT[type]) return { ...base, name: /\.(png|jpe?g)$/i.test(name) ? name : name + DIRECT[type], url, width, height, unit: 'px', notes: small };
  const scale = type === 'image/svg+xml' ? Math.max(1, 1800 / (width || 300)) : 1;
  const canvas = h('canvas', { width: Math.round((width || 300) * scale), height: Math.round((height || 300) * scale) });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!png) return { ...base, bad: 'This image is too large to convert.' };
  URL.revokeObjectURL(url);
  return { ...base, name: `${name.replace(/\.\w+$/, '')}.png`, bytes: new Uint8Array(await png.arrayBuffer()), url: URL.createObjectURL(png), width: canvas.width, height: canvas.height, unit: 'px', notes: ['Converted to PNG, because LaTeX cannot place the original format.', ...small] };
}

/** Shows images before adding them. Resolves to the ones to add, with caption, width and insert set. */
export async function mediaSheet(items, { canInsert, insert, existing, caption: words = '' }) {
  const rows = items.map((it, i) => {
    it.replaces = existing(it.name);
    const width = h('input', { id: `m-width-${i}`, type: 'range', min: 10, max: 100, step: 5, value: 80 });
    const caption = h('input', { id: `m-caption-${i}`, type: 'text', autocomplete: 'off', placeholder: 'Optional', value: words });
    const img = it.url ? h('img', { src: it.url, alt: '' }) : h('div.n-missing', {}, 'No preview');
    const out = h('output', {}, '80%');
    width.addEventListener('input', () => { out.textContent = `${width.value}%`; img.style.width = `${width.value}%`; });
    img.style.width = '80%';
    const replace = it.replaces ? h('input', { id: `m-replace-${i}`, type: 'checkbox', checked: true }) : null;
    it.read = () => ({ ...it, caption: caption.value.trim(), size: width.value / 100, replaces: replace?.checked ? it.replaces : null });
    return h('section.media', {}, h('div.media-stage', {}, img),
      h('div.media-info', {}, h('strong', {}, it.name), h('span.muted', {}, it.bad ? fileSize(it.bytes.length) : `${Math.round(it.width)} × ${Math.round(it.height)} ${it.unit}, ${fileSize(it.bytes.length)}`),
        it.bad ? h('p.form-error', {}, `${it.bad} It will not be added.`) : null, it.notes.map((n) => h('p.muted', {}, n)),
        replace ? h('label.check', { htmlFor: `m-replace-${i}` }, replace, `Replace ${it.replaces}`) : null,
        canInsert && !it.bad ? h('div.media-place', {}, h('label', { htmlFor: `m-caption-${i}` }, 'Caption', caption), h('label', { htmlFor: `m-width-${i}` }, 'Width', width, out)) : null));
  });
  const box = h('div.media-list', {}, rows);
  const good = items.filter((i) => !i.bad);
  const place = canInsert && good.length ? [{ name: 'insert', label: good.length > 1 ? 'Place them in the document at the cursor' : 'Place it in the document at the cursor', type: 'checkbox', value: insert }] : [];
  const r = await dialog({
    title: items.length > 1 ? `Add ${items.length} images` : 'Add image', ok: good.length ? 'Add' : 'Close', body: box, fields: place,
    onOpen: (inputs) => {
      const sync = () => box.classList.toggle('placing', !!inputs.insert?.checked);
      inputs.insert?.addEventListener('change', sync);
      sync();
    },
  });
  items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
  return r ? good.map((i) => ({ ...i.read(), insert: !!r.insert })) : [];
}

/** Lets the person pick one of the project's images by sight. Resolves to a path, "" for a new file, or null. */
export function chooseImage(paths, thumb) {
  let picked = null;
  const card = (p) => {
    const frame = h('span.pick-frame');
    Promise.resolve(thumb(p)).then((url) => frame.append(url ? h('img', { src: url, alt: '' }) : 'No preview'));
    return h('button.pick', { type: 'button', title: p, onclick: (e) => { picked = p; e.currentTarget.closest('dialog').dispatchEvent(new Event('cancel')); } }, frame, h('span', {}, p.split('/').pop()));
  };
  return dialog({ title: 'Choose an image', ok: 'Choose from this computer', body: h('div.picks', {}, paths.map(card)) }).then((r) => (r ? '' : picked));
}
