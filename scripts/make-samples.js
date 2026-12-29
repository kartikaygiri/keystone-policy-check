/* Writes the three made-up sample documents to samples/ as PDFs. */
const fs = require('fs'), path = require('path');
const { jsPDF } = require('../lib/jspdf.umd.min.js');
const S = require('../sample.js');
const out = path.join(__dirname, '..', 'samples');
fs.mkdirSync(out, { recursive: true });
for (const spec of Object.values(S.DOCS)) {
  fs.writeFileSync(path.join(out, spec.file), S.draw(jsPDF, spec));
  console.log('wrote', spec.file);
}
