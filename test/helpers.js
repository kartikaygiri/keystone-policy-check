const path = require('path');
const pdfjs = require('../lib/pdf.min.js');
pdfjs.GlobalWorkerOptions.workerSrc = path.join(__dirname, '..', 'lib', 'pdf.worker.min.js');
const { jsPDF } = require('../lib/jspdf.umd.min.js');
const K = require('../engine.js');
const S = require('../sample.js');

/* Draw a spec as a real PDF, then read it back the same way the app reads an upload. */
async function read(spec, role) {
  const pdf = await pdfjs.getDocument({ data: S.draw(jsPDF, spec), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), c = await p.getTextContent();
    pages.push(K.readPage(c.items, v.width, v.height, n));
  }
  return K.readDoc(pages, role);
}
async function check(docs) {
  const read_ = {};
  for (const [role, spec] of Object.entries(docs)) read_[role] = await read(spec, role);
  return K.compare(read_);
}
const copy = o => JSON.parse(JSON.stringify(o));
/* Replace text everywhere in a spec. Fails loudly if the text is not there. */
function edit(spec, from, to) {
  const s = JSON.stringify(spec);
  if (!s.includes(from)) throw new Error('Not in the sample: ' + from);
  return JSON.parse(s.split(from).join(to));
}
module.exports = { K, S, check, copy, edit };
