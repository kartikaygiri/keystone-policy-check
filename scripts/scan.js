/* Turns a PDF into pictures of its pages, the way an office scanner would: 200 dpi, grey, slightly crooked, with specks. */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { jsPDF } from 'jspdf';

export async function scan(data, { tilt = 0.5, dpi = 200, seed = 7 } = {}) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pdf = await getDocument({ data: data.slice(), verbosity: 0 }).promise, out = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: dpi / 72 }), a = createCanvas(vp.width, vp.height), b = createCanvas(vp.width, vp.height), g = b.getContext('2d');
    await page.render({ canvas: a, canvasContext: a.getContext('2d'), viewport: vp }).promise;
    g.fillStyle = '#fff'; g.fillRect(0, 0, b.width, b.height);
    g.translate(b.width / 2, b.height / 2); g.rotate((n % 2 ? tilt : -tilt) * Math.PI / 180); g.translate(-b.width / 2, -b.height / 2);
    g.filter = 'blur(0.6px)'; g.drawImage(a, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    const im = g.getImageData(0, 0, b.width, b.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, (d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1) * 0.86 + 26 + (rnd() - 0.5) * 22)); d[i] = d[i + 1] = d[i + 2] = v; }
    for (let k = 0; k < 90; k++) { const i = ((rnd() * b.height | 0) * b.width + (rnd() * b.width | 0)) * 4; d[i] = d[i + 1] = d[i + 2] = 70; }
    g.putImageData(im, 0, 0);
    if (n > 1) out.addPage();
    out.addImage(new Uint8Array(b.toBuffer('image/jpeg', 62)), 'JPEG', 0, 0, 612, 792);
  }
  return new Uint8Array(out.output('arraybuffer'));
}
