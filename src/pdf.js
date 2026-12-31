/* Reads PDFs in the browser. Nothing is uploaded. PDF.js and the scan reader are loaded only when they are needed. */
import { readPage, readDoc } from './engine.js';
import { needsOcr, ocrPage } from './ocr.js';

let lib;
const load = () => (lib ||= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([p, w]) => { p.GlobalWorkerOptions.workerSrc = w.default; return p; }));

export async function readPdf(file, role, tick) {
  const pdfjs = await load(), data = new Uint8Array(await file.arrayBuffer());
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data, verbosity: 0, useWasm: false, standardFontDataUrl: '/pdfjs/standard_fonts/', cMapUrl: '/pdfjs/cmaps/', cMapPacked: true }).promise;
  } catch (e) {
    throw new Error(/password/i.test(e.name + e.message) ? `${file.name} is password protected. Save a copy without the password and add that.` : `${file.name} could not be opened as a PDF.`);
  }
  const pages = []; let scans = 0, spent = 0;
  for (let n = 1; n <= pdf.numPages; n++) {
    tick(`Reading ${file.name}, page ${n} of ${pdf.numPages}`);
    const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), c = await p.getTextContent();
    let items = c.items, scan = false;
    if (needsOcr(items.map(i => i.str).join(' '))) {
      scans++;
      const each = spent / Math.max(1, scans - 1), left = scans > 2 ? Math.ceil((pdf.numPages - n + 1) * each / 1000) : 0;
      tick(`Reading ${file.name}, page ${n} of ${pdf.numPages}. It is a scan, so this is slower${left > 5 ? `: about ${left < 90 ? `${left} seconds` : `${Math.round(left / 60)} minutes`} left` : ''}`);
      const t = performance.now();
      try { const got = await ocrPage(p); if (got.length) { items = got; scan = true; } } catch (e) { console.error(e); throw new Error('The scan reader could not start. Reload the page and try again, or add a PDF that has selectable text.'); }
      spent += performance.now() - t;
    }
    pages.push(readPage(items, v.width, v.height, n, scan));
    if (n % 8 === 0) await new Promise(r => setTimeout(r));
  }
  const model = readDoc(pages, role);
  if (model.blank.length === pdf.numPages) throw new Error(`No text could be read in ${file.name}, even as a scan. Ask for a clearer copy.`);
  return { name: file.name, pdf, pages: pdf.numPages, model };
}
