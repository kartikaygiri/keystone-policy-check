/* Writes the made-up sample documents to public/samples as PDFs, and one of them as a scan. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { ACCOUNTS, draw } from '../src/sample.js';
import { scan } from './scan.js';

const out = join(import.meta.dirname, '..', 'public', 'samples');
mkdirSync(out, { recursive: true });
for (const spec of Object.values(ACCOUNTS).flatMap(a => Object.values(a.docs))) {
  const pdf = draw(jsPDF, spec);
  writeFileSync(join(out, spec.file), spec.scan ? await scan(pdf) : pdf);
  console.log('wrote', spec.file);
}
