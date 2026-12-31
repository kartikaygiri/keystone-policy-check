/* PDF.js needs these to draw PDFs that don't carry their own fonts. They are served from this site, not a CDN. */
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..');
for (const d of ['standard_fonts', 'cmaps']) cpSync(join(root, 'node_modules', 'pdfjs-dist', d), join(root, 'public', 'pdfjs', d), { recursive: true });

/* The scan reader: its worker, three builds of the engine (the browser picks one) and the English data. */
const nm = join(root, 'node_modules'), ocr = join(root, 'public', 'ocr');
for (const d of ['core', 'lang']) mkdirSync(join(ocr, d), { recursive: true });
cpSync(join(nm, 'tesseract.js', 'dist', 'worker.min.js'), join(ocr, 'worker.min.js'));
for (const k of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) cpSync(join(nm, 'tesseract.js-core', `tesseract-core-${k}.wasm.js`), join(ocr, 'core', `tesseract-core-${k}.wasm.js`));
cpSync(join(nm, '@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), join(ocr, 'lang', 'eng.traineddata.gz'));
