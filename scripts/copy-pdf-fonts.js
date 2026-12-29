/* PDF.js needs these to draw PDFs that don't carry their own fonts. They are served from this site, not a CDN. */
import { cpSync } from 'node:fs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..');
for (const d of ['standard_fonts', 'cmaps']) cpSync(join(root, 'node_modules', 'pdfjs-dist', d), join(root, 'public', 'pdfjs', d), { recursive: true });
