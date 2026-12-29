// PDF preview. Each new PDF is prepared out of sight and swapped in, so the view does not flash or jump.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { EventBus, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs';
import 'pdfjs-dist/web/pdf_viewer.css';
import { h } from '../interface/ui.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const DATA = new URL('/vendor/pdfjs/', location.href).href;

const open = (bytes) => pdfjs.getDocument({ data: bytes.slice(), cMapUrl: `${DATA}cmaps/`, standardFontDataUrl: `${DATA}standard_fonts/`, wasmUrl: `${DATA}wasm/`, iccUrl: `${DATA}iccs/`, isEvalSupported: false });

/** Draws the first page as an image: { url, width, height, pages }, with the size in points. */
export async function pdfThumb(bytes, pixels = 800) {
  const task = open(bytes);
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: pixels / size.width });
    const canvas = h('canvas', { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return { blob, url: URL.createObjectURL(blob), width: size.width, height: size.height, pages: doc.numPages };
  } finally { task.destroy(); }
}

/** `onPick(page, x, y)` is called on a double click, with the place in points from the top left of the page. */
export function createPdfView(parent, onState, onPick) {
  let current = null;
  let turn = 0;
  let scale = 'page-width';
  let modes = { spread: 0, scroll: 0 };

  function dispose(view) {
    view?.container.remove();
    view?.viewer.setDocument(null);
    view?.task.destroy();
  }
  const report = () => current && onState({ page: current.viewer.currentPageNumber, pages: current.viewer.pagesCount, scale: current.viewer.currentScale });

  async function show(bytes, onPart) {
    const mine = ++turn;
    const task = open(bytes);
    onPart?.(0.2);
    const doc = await task.promise;
    onPart?.(0.6);
    if (mine !== turn) { task.destroy(); return; }

    const inner = h('div.pdfViewer');
    const container = h('div.pdf-scroll.pending', { tabIndex: 0 }, inner);
    container.addEventListener('dblclick', (e) => {
      const page = e.target.closest('.page');
      if (!page) return;
      const box = page.getBoundingClientRect();
      const perPoint = viewer.currentScale * pdfjs.PixelsPerInch.PDF_TO_CSS_UNITS;
      onPick?.(+page.dataset.pageNumber, (e.clientX - box.left) / perPoint, (e.clientY - box.top) / perPoint);
    });
    parent.append(container);
    const eventBus = new EventBus();
    const linkService = new PDFLinkService({ eventBus, externalLinkTarget: 2, externalLinkRel: 'noopener noreferrer' });
    const viewer = new PDFViewer({ container, viewer: inner, eventBus, linkService, annotationEditorMode: -1, removePageBorders: true });
    linkService.setViewer(viewer);
    const next = { container, viewer, task };

    await new Promise((resolve) => {
      eventBus.on('pagesinit', () => {
        onPart?.(0.8);
        viewer.spreadMode = modes.spread;
        viewer.scrollMode = modes.scroll;
        viewer.currentScaleValue = scale;
        if (current) { container.scrollTop = current.container.scrollTop; container.scrollLeft = current.container.scrollLeft; }
      });
      eventBus.on('pagerendered', resolve, { once: true });
      setTimeout(resolve, 3000);
      viewer.setDocument(doc);
      linkService.setDocument(doc);
    });
    if (mine !== turn) { dispose(next); return; }
    const old = current;
    current = next;
    container.classList.remove('pending');
    dispose(old);
    eventBus.on('pagechanging', report);
    eventBus.on('scalechanging', report);
    report();
  }

  const setScale = (value) => { scale = value; if (current) current.viewer.currentScaleValue = value; };
  new ResizeObserver(() => { if (current && scale.startsWith('page-')) current.viewer.currentScaleValue = scale; }).observe(parent);
  return {
    show, setScale,
    setModes(next) { modes = next; if (current) { current.viewer.spreadMode = modes.spread; current.viewer.scrollMode = modes.scroll; current.viewer.currentScaleValue = scale; } },
    zoom: (factor) => current && setScale(String(Math.min(5, Math.max(0.25, current.viewer.currentScale * factor)))),
    clear: () => { turn++; dispose(current); current = null; },
  };
}
