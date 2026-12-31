/* Reads scanned pages with Tesseract, on the user's own computer. The reader and its English data are served from this site,
   so a scan is never uploaded. Everything is loaded only when a page needs it. */

import { near } from './wording.js';

/* Pages are drawn this many pixels wide before they are read. Small print needs about 250 dots per inch. */
export const OCR_WIDTH = 2100;
export const OCR_PARAMS = { tessedit_pageseg_mode: '4', preserve_interword_spaces: '1', user_defined_dpi: '250' };

/* A page needs reading as a picture if it has almost no text, or if its text comes out as nonsense.
   Some PDFs store letters in the wrong order, so they look right on screen but read as "egarevoC". */
const COMMON = /\b(the|of|and|to|or|in|for|is|you|we|policy|insurance|coverage|limit|form|this|page|number|insured|deductible|premium)\b/gi;
const BACKWARDS = /\b(egarevoc|ycilop|ecnarusni|timil|mrof|eht|dna|muimerp|elbitcuded)\b/i;
export function needsOcr(text) {
  const t = text.replace(/\s+/g, ' ').trim(), n = (t.match(/[A-Za-z]{2,}/g) || []).length;
  if (t.replace(/\s/g, '').length < 25) return true;
  if (BACKWARDS.test(t)) return true;
  const odd = (t.match(/[\uFFFD\uE000-\uF8FF\u0000-\u0008]/g) || []).length;
  if (odd > t.length * 0.1) return true;
  return n >= 60 && (t.match(COMMON) || []).length < n * 0.03;
}

/* Whitens ruled lines and table borders, which the reader confuses with letters. No letter has a stroke this long. */
export function dropRules(px, w, h) {
  const dark = i => px[i] + px[i + 1] + px[i + 2] < 480, hits = [], H = Math.round(w / 20), V = Math.round(w / 16);
  const scan = (n, len, min, at) => {
    for (let a = 0; a < n; a++) for (let b = 0, from = -1; b <= len; b++) {
      const on = b < len && dark(at(a, b));
      if (on && from < 0) from = b;
      if (!on && from >= 0) { if (b - from >= min) for (let k = from; k < b; k++) hits.push(at(a, k)); from = -1; }
    }
  };
  scan(h, w, H, (y, x) => (y * w + x) * 4); scan(w, h, V, (x, y) => (y * w + x) * 4);
  for (const i of hits) px[i] = px[i + 1] = px[i + 2] = 255;
  return hits.length;
}

const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

/* Turns Tesseract's words into the same shape as PDF.js text items, in PDF points, and straightens a tilted page. */
export function toItems(data, pxPerPt, pageH) {
  const lines = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.words?.length);
  const tilts = lines.filter(l => l.baseline && l.bbox.x1 - l.bbox.x0 > 300).map(l => (l.baseline.y1 - l.baseline.y0) / ((l.baseline.x1 - l.baseline.x0) || 1));
  const tilt = tilts.length >= 3 ? mid(tilts) : 0, out = [];
  for (const l of lines) {
    const ws = l.words.filter(w => w.text.trim() && (w.confidence > 25 || w.text.length > 3) && /[A-Za-z0-9$%*&]/.test(w.text));
    if (!ws.length) continue;
    const size = mid(ws.map(w => w.bbox.y1 - w.bbox.y0)) * 1.25 / pxPerPt;
    if (size < 4 || size > 60) continue;
    const base = x => l.baseline ? l.baseline.y0 + (x - l.baseline.x0) * (l.baseline.y1 - l.baseline.y0) / ((l.baseline.x1 - l.baseline.x0) || 1) : l.bbox.y1;
    for (const w of ws) {
      const y = base((w.bbox.x0 + w.bbox.x1) / 2), x = w.bbox.x0 / pxPerPt;
      out.push({ str: spell(tidy(w.text), w.confidence), transform: [size, 0, 0, size, x, pageH - (y - tilt * w.bbox.x0) / pxPerPt], width: (w.bbox.x1 - w.bbox.x0) / pxPerPt, height: size, realY: pageH - y / pxPerPt, conf: w.confidence });
    }
  }
  return out;
}
/* Insurance words that a blurry scan often gets one letter wrong in. A near miss is corrected; a different real word is left alone. */
const VOC = new Set(('accounts acquired actual additional advertising aggregate alteration amendatory annual association automobile basic blanket breakdown building buildings burglary business businessowners cancellation carrier coinsurance collapse commercial completed condominium conditions construction contents continued contractors counterfeit coverage damage debris declarations deductible deductibles demolition department described directors dishonesty drain earthquake each effective effects electronic employee employees employers endorsement endorsements equipment excluded exclusion exclusions expediting expense expenses expiration extensions extinguisher forgery forms fungi general glass hired improvements included income increased inland insurance insured interruption judgments liability limitation limitations limits liquor location locations marine medical mechanical mortgagee named newly occurrence occurrences officers operations ordinance others outdoor papers peril perils period person personal policy pollutant premises premium preservation products professional property provides receivable records removal rented replacement residential robbery schedule securities service sewer signs special spoilage sublimit supplementary terrorism theft transit umbrella uninsured utility valuable valuation vandalism water workers offices premiums required includes include excludes exclude limited covered coverages mechanically acquire require requires insure insures').split(' '));
const PLAIN = /^(and|of|or|the|to|on|for|in)$/;
function spell(t, conf) {
  const m = /^([^A-Za-z]*)([A-Za-z]{5,})([^A-Za-z]*)$/.exec(t); if (!m) return t;
  const w = m[2].toLowerCase(), as = v => m[1] + (m[2] === m[2].toUpperCase() ? v.toUpperCase() : /^[A-Z]/.test(m[2]) ? v[0].toUpperCase() + v.slice(1) : v) + m[3];
  if (VOC.has(w)) return t;
  for (let i = w.length - 3; i <= w.length - 2; i++) if (i > 4 && VOC.has(w.slice(0, i)) && PLAIN.test(w.slice(i))) return m[1] + m[2].slice(0, i) + ' ' + m[2].slice(i) + m[3];
  if (conf > 88) return t;
  const c = [...VOC].filter(v => v.length > 5 && near(w, v) && !v.startsWith(w) && !w.startsWith(v));
  return c.length === 1 ? as(c[0]) : t;
}
/* Fix mix-ups inside money only, where the right reading is not in doubt. */
function tidy(t) {
  t = t.replace(/^[|[\]{}]+(?=\S)|(?<=\S)[|[\]{}]+$/g, '');
  /* ISO form numbers: the letter O for a zero, 1L for IL */
  const f = /^(1L|lL|IL|CG|CP|CcP|CA|WC|BP|CM|CR)([\dO]{4})$/.exec(t); if (f) return ({ '1L': 'IL', lL: 'IL', CcP: 'CP' }[f[1]] || f[1]) + f[2].replace(/O/g, '0');
  t = t.replace(/^[£€](?=\d)/, '$');
  if (/^[$S]\s?[\dOolI][\dOolI,.]*$/.test(t) && /[\d]/.test(t) && (t[0] === '$' || /,\d{3}/.test(t))) t = '$' + t.slice(1).replace(/[Oo]/g, '0').replace(/[lI]/g, '1');
  return t.replace(/(\d)\.(\d{3})(?=,\d{3}|$)/g, (m, a, b) => /^\$|,/.test(t) ? `${a},${b}` : m);
}

let worker;
export function ocrWorker() {
  return (worker ||= (async () => {
    const T = await import('tesseract.js'), at = p => new URL(p, location.origin).href;
    const w = await (T.createWorker || T.default.createWorker)('eng', 1, { workerPath: at('/ocr/worker.min.js'), corePath: at('/ocr/core'), langPath: at('/ocr/lang'), workerBlobURL: false, cacheMethod: 'none' });
    await w.setParameters(OCR_PARAMS);
    return w;
  })().catch(e => { worker = null; throw e; }));
}
export async function ocrDone() { const w = await worker?.catch(() => null); worker = null; await w?.terminate(); }

/* Reads one PDF.js page as a picture. */
export async function ocrPage(page) {
  const v1 = page.getViewport({ scale: 1 }), scale = OCR_WIDTH / v1.width, vp = page.getViewport({ scale }), c = document.createElement('canvas');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  await page.render({ canvas: c, viewport: vp }).promise;
  const g = c.getContext('2d'), img = g.getImageData(0, 0, c.width, c.height); dropRules(img.data, c.width, c.height); g.putImageData(img, 0, 0);
  const w = await ocrWorker(), { data } = await w.recognize(c, {}, { blocks: true, text: false });
  c.width = c.height = 0;
  return toItems(data, scale, v1.height);
}
