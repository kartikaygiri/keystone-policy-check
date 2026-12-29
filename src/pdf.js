/* Reads PDFs in the browser. Nothing is uploaded. PDF.js is loaded only when it is needed. */
import { readPage, readDoc, flow } from './engine.js';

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
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    tick(`Reading ${file.name}, page ${n} of ${pdf.numPages}`);
    const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), c = await p.getTextContent();
    pages.push(readPage(c.items, v.width, v.height, n));
    if (n % 8 === 0) await new Promise(r => setTimeout(r));
  }
  const model = readDoc(pages, role);
  if (model.blank.length === pdf.numPages) throw new Error(`${file.name} is a scan, so there is no text to read. Ask the carrier for the original PDF, or run it through OCR first.`);
  return { name: file.name, pdf, pages: pdf.numPages, model };
}
