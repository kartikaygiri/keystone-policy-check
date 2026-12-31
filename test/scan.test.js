/* Reads a scanned policy with the real scan reader and checks it against the same policy as a normal PDF. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import { K } from './helpers.js';
import { OCR_PARAMS, OCR_WIDTH, dropRules, needsOcr, toItems } from '../src/ocr.js';

const root = join(import.meta.dirname, '..');
async function open(name, role, worker) {
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(join(root, 'public/samples', name))), verbosity: 0 }).promise, pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }); let items = (await p.getTextContent()).items, scan = false;
    if (needsOcr(items.map(i => i.str).join(' '))) {
      const s = OCR_WIDTH / v.width, vp = p.getViewport({ scale: s }), c = createCanvas(Math.round(vp.width), Math.round(vp.height)), g = c.getContext('2d');
      await p.render({ canvas: c, canvasContext: g, viewport: vp }).promise;
      const im = g.getImageData(0, 0, c.width, c.height); dropRules(im.data, c.width, c.height); g.putImageData(im, 0, 0);
      items = toItems((await worker.recognize(c.toBuffer('image/png'), {}, { blocks: true, text: false })).data, s, v.height); scan = true;
    }
    pages.push(K.readPage(items, v.width, v.height, n, scan));
  }
  return K.readDoc(pages, role);
}

test('a scanned policy gives the same findings as the original PDF', { timeout: 180000 }, async () => {
  const w = await createWorker('eng', 1, { langPath: join(root, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int'), cacheMethod: 'none' });
  await w.setParameters(OCR_PARAMS);
  try {
    const expiring = await open('Juniper-Flats-expiring-policy.pdf', 'expiring', w), quote = await open('Juniper-Flats-quote.pdf', 'quote', w);
    const scan = await open('Juniper-Flats-issued-policy-scanned.pdf', 'issued', w), plain = await open('Juniper-Flats-issued-policy.pdf', 'issued', w);
    assert.equal(scan.scanned.length, 6);
    assert.deepEqual(plain.scanned, []);
    const list = i => K.compare({ quote, expiring, issued: i }).findings.map(f => `${f.sev} ${f.title} | ${f.was.v} | ${f.now.v}`.replace(/ - /g, ' ').replace(/\$ /g, '$'));
    assert.deepEqual(list(scan), list(plain));
  } finally { await w.terminate(); }
});
