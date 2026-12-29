/* Writes the three made-up sample documents to public/samples as PDFs. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { DOCS, draw } from '../src/sample.js';

const out = join(import.meta.dirname, '..', 'public', 'samples');
mkdirSync(out, { recursive: true });
for (const spec of Object.values(DOCS)) {
  writeFileSync(join(out, spec.file), draw(jsPDF, spec));
  console.log('wrote', spec.file);
}
