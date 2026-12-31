/* Compares policy wording sentence by sentence. Rules only: a sentence is the same, changed, new or gone.
   collect(pages, flow, kinds) finds the sentences and the form each one belongs to.
   diffWording(I, R) returns what differs in the forms that both documents contain. */

const FORMNO = /\b([A-Z]{2,3})[ -]?(\d{2})[ -]?(\d{2})[ -]{1,3}\(?(0[1-9]|1[0-2])[ \/-]?(\d{2})\)?(?!\d)/, OWNNO = /^([A-Z]{1,5}-?\d{2,6}(?:[.-]\d{1,3})?)(?:\s*\(?((?:0[1-9]|1[0-2])[\/ -]?\d{2,4})\)?)?$/;
const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATES = new RegExp(`\\b\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}\\b|\\b(?:${MONTH})\\.?\\s+\\d{1,2},?\\s+\\d{4}\\b`, 'gi');
const SKIP = /^page:?\s*\d+|\bpage \d+ of \d+|copyright|\u00a9|iso properties|insurance services office|^policy (number|no)|this endorsement (changes the policy|modifies)|please read it carefully|all rights reserved|sample document/i;
const LIMITS = /\b(will not pay|do(es)? not (pay|apply|cover|insure|include)|not (covered|insured)|no (cover|coverage)\b|is excluded|are excluded|exclud(e|es|ed|ing)\b|only if|unless|the most we will pay|limited to|reduced (to|by)|void|must)\b/i;
const TIGHT = /^(not|no|none|never|exclud\w*|except|exception|only|unless|without|limit\w*|void|reduc\w*|less|must|before|within|immediately|promptly)$/;

const ENUM = /^\(?(?:[A-Z]|\d{1,2}|[a-z]|[ivx]{1,4})[.)]\s+/;
export const norm = t => ' ' + t.replace(DATES, ' xdate ').toLowerCase().replace(/[\u2018\u2019']/g, '').replace(/(\d),(?=\d{3})/g, '$1').replace(/[^a-z0-9$%.]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

const code = f => f.replace(/[\s-]/g, '');
/* The form number printed at the top or bottom of a page. */
function formOf(pg) {
  const L = pg.lines, near = [...L.slice(0, 5), ...L.slice(-5)];
  for (const l of near) if (l.t.length < 90) { const m = FORMNO.exec(l.t); if (m && !/^(NO|ST|PO|OF|TO)$/.test(m[1])) return { key: `${m[1]} ${m[2]} ${m[3]}`, ed: `${m[4]} ${m[5]}` }; }
  for (const l of near) for (const s of l.segs) { const m = /^([A-Z]{2,3}) ?(\d{2}) ?(\d{2}) ?\(?(0[1-9]|1[0-2])[ \/]?(\d{2})\)?$/.exec(s.t); if (m) return { key: `${m[1]} ${m[2]} ${m[3]}`, ed: `${m[4]} ${m[5]}` }; }
  for (const l of near) for (const s of l.segs) { const m = OWNNO.exec(s.t.trim()); if (m && !/^\d+$/.test(m[1])) return { key: m[1].replace(/-/g, ' '), ed: m[2] || '' }; }
  return null;
}

export function collect(pages, flow, kinds) {
  const out = [], seen = {};
  /* lines that repeat near the edge of many pages are headers and footers */
  const edge = l => l.t.replace(/\d+/g, '#').toLowerCase();
  for (const pg of pages) for (const l of pg.lines) if (l.y > pg.h * 0.9 || l.y < pg.h * 0.1) seen[edge(l)] = (seen[edge(l)] || 0) + 1;
  let form = '', buf = [], prev = null, prose = true;
  const flush = () => {
    if (!buf.length) return;
    let t = '', at = [];
    for (const l of buf) { if (/[a-z]-$/.test(t)) t = t.slice(0, -1); else if (t) t += ' '; at.push([t.length, l]); t += l.t.replace(/\s{2,}/g, ' '); }
    buf = [];
    let from = 0;
    for (const part of t.split(/(?<=[a-z)"\u201d][.;:])\s+(?=[A-Z("\u201c])/)) {
      const a = t.indexOf(part, from), b = a + part.length; from = b;
      const ls = at.filter(([o], i) => o < b && (at[i + 1] ? at[i + 1][0] > a : true)).map(x => x[1]), s = part.replace(ENUM, '').trim();
      const weak = !prose; /* text on declarations pages is used for matching, but never reported */
      if (s.split(/\s+/).length < 5 || !/[a-z]{3}/.test(s)) continue;
      const f = ls[0], same = ls.filter(l => l.p === f.p && l.y <= f.y && l.x < f.x + f.w && l.x + l.w > f.x), x = Math.min(...same.map(l => l.x));
      const n = norm(s);
      out.push({ form, weak, t: s, n, k: n.trim().split(' '), ocr: ls.some(l => l.ocr), poor: ls.filter(l => l.poor).length > ls.length / 3, low: new Set(ls.flatMap(l => l.low || []).map(w => norm(w).trim())), ev: { p: f.p, t: f.t, x, y: f.y, yb: Math.min(...same.map(l => l.y)), w: Math.max(...same.map(l => l.x + l.w)) - x, h: f.s, ocr: ls.some(l => l.ocr) } });
    }
  };
  pages.forEach((pg, i) => {
    const f = formOf(pg);
    const listed = pg.lines.filter(l => FORMNO.test(l.t)).length > 3;
    if (f && !listed && kinds[i] !== 'dec') { if (f.key !== form) flush(); form = f.key; }
    else if (kinds[i] !== 'form') { flush(); form = f && !listed ? f.key : ''; }
    /* the few sentences on a scanned declarations page are not worth the reading errors */
    if (listed || (pg.ocr && kinds[i] === 'dec')) return;
    prose = kinds[i] !== 'dec'; prev = null;
    for (const l of flow(pg)) {
      const w = l.t.split(/\s+/).length, caps = l.t === l.t.toUpperCase() && /[A-Z]{3}/.test(l.t);
      if (SKIP.test(l.t) || seen[edge(l)] >= 3 || (l.segs.length > 1 && l.segs.some(s => /^\$?\s?[\d,.]+%?$|^(included|excluded)$/i.test(s.t)))) { continue; }
      if ((caps && w <= 14) || (w <= 6 && !/[.;,:]$/.test(l.t) && !(prev && !/[.;:]$/.test(prev.t) && prev.t.split(/\s+/).length > 6) && !buf.length)) { flush(); prev = null; continue; }
      const col = prev && Math.abs(l.x - prev.x) > 80, gap = prev ? prev.y - l.y : 0;
      if (prev && (ENUM.test(l.t) || (!col && gap > 2.1 * Math.max(l.s, prev.s) && /[.;:]$/.test(prev.t)))) flush();
      buf.push(l); prev = l;
    }
  });
  flush();
  return out;
}

/* Two words read from a scan count as the same when they differ by a letter or two, unless the difference flips the meaning. */
const FLIP = /^(un|non|in|dis|not)/;
export function near(a, b) {
  if (a === b) return true;
  if (/\d|\$/.test(a + b) || Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 4 || FLIP.test(a) !== FLIP.test(b)) return false;
  const max = Math.min(a.length, b.length) >= 8 ? 2 : 1; let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(r[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = r; }
  return row[b.length] <= max;
}
/* Word-by-word difference. Returns the words only in b (added) and only in a (removed), grouped into runs. */
export function diffWords(a, b, eq = (x, y) => x === y) {
  const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) D[i][j] = eq(a[i], b[j]) ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
  const runs = []; let i = 0, j = 0, r = null;
  while (i < n || j < m) {
    if (i < n && j < m && eq(a[i], b[j])) { i++; j++; r = null; continue; }
    if (!r) runs.push(r = { del: [], add: [] });
    if (j >= m || (i < n && D[i + 1][j] >= D[i][j + 1])) r.del.push(i++); else r.add.push(j++);
  }
  return { runs, common: D[0][0] };
}
const bigrams = k => { const m = new Map(); for (let i = 0; i < k.length - 1; i++) { const g = k[i] + ' ' + k[i + 1]; m.set(g, (m.get(g) || 0) + 1); } return m; };
const dice = (a, b) => { let c = 0, x = 0, y = 0; for (const [g, v] of a) { x += v; c += Math.min(v, b.get(g) || 0); } for (const v of b.values()) y += v; return x + y ? 2 * c / (x + y) : 0; };
/* "SAMPLE" noise: a scan can drop or split words, so tiny differences of odd words are not reported. */
const noise = (runs, a, b, la, lb) => runs.every(r => {
  if (r.del.length + r.add.length && r.del.every(i => la.has(a[i])) && r.add.every(j => lb.has(b[j]))) return true; /* the reader was unsure of every word that differs */
  if (r.del.some(i => la.has(a[i])) && r.del.length === r.add.length || r.add.some(j => lb.has(b[j])) && r.del.length === r.add.length) return r.del.every((i, z) => la.has(a[i]) || lb.has(b[r.add[z]]) || near(a[i], b[r.add[z]]));
  const A = r.del.map(i => a[i]).join(''), B = r.add.map(j => b[j]).join(''); return A === B || (A && B && near(A, B)) || (A + B).length <= 2 && !/\d/.test(A + B); });

export function diffWording(I, R) {
  const iw = I.wording, rw = R.wording, out = [], says = {}, unread = new Set();
  if (!rw.length || !iw.length) { for (const s of iw) if (s.form && LIMITS.test(s.t)) (says[s.form] ||= []).push(s); return { changes: out, says, compared: 0, different: [], unread: [...new Set(iw.map(s => s.form))].filter(f => f && Object.keys(R.forms).some(c => code(c) === code(f))) }; }
  const iText = iw.map(s => s.n.trim()).join(' ').padStart(1).replace(/^|$/g, ' '), rText = rw.map(s => s.n.trim()).join(' ').replace(/^|$/g, ' ');
  const iSet = new Set(iw.map(s => s.n)), rSet = new Set(rw.map(s => s.n)), iForms = new Set(iw.map(s => s.form)), rForms = new Set(rw.map(s => s.form));
  const U = [], V = [], tot = {}, hit = {}; let compared = 0;
  for (const s of iw) {
    if (s.weak) continue;
    if (s.form && !rForms.has(s.form)) { if (Object.keys(R.forms).some(c => code(c) === code(s.form))) unread.add(s.form); else if (LIMITS.test(s.t)) (says[s.form] ||= []).push(s); continue; }
    tot[s.form] = (tot[s.form] || 0) + 1;
    if (rSet.has(s.n) || rText.includes(s.n)) hit[s.form] = (hit[s.form] || 0) + 1; else U.push(s);
  }
  for (const s of rw) if (!s.weak && (!s.form || iForms.has(s.form)) && !iSet.has(s.n)) { s.kept = iText.includes(s.n); V.push(s); }
  V.forEach(s => { s.g = bigrams(s.k); });
  const pairs = [];
  for (const u of U) { u.g = bigrams(u.k); for (const v of V) if (u.form === v.form) { const d = dice(u.g, v.g); if (d >= 0.4) pairs.push([d, u, v]); } }
  pairs.sort((a, b) => b[0] - a[0]);
  const used = new Set();
  for (const [, u, v] of pairs) {
    if (used.has(u) || used.has(v)) continue;
    const scan = u.ocr || v.ocr, { runs } = diffWords(v.k, u.k, scan ? near : undefined);
    used.add(u); used.add(v);
    if (scan && (u.poor || v.poor || noise(runs, v.k, u.k, v.low, u.low))) continue;
    const add = runs.flatMap(r => r.add.map(j => u.k[j])), del = runs.flatMap(r => r.del.map(i => v.k[i]));
    out.push({ kind: 'changed', form: u.form, was: v, now: u, add, del, runs: runs.map(r => ({ add: r.add.map(j => u.k[j]).join(' '), del: r.del.map(i => v.k[i]).join(' ') })), tight: add.some(w => TIGHT.test(w)) || del.some(w => TIGHT.test(w)), scan });
  }
  for (const u of U) if (!used.has(u) && !u.poor) out.push({ kind: 'added', form: u.form, now: u, tight: LIMITS.test(u.t), scan: u.ocr });
  for (const v of V) if (!used.has(v) && !v.kept && !v.poor) out.push({ kind: 'removed', form: v.form, was: v, tight: false, scan: v.ocr });
  /* If hardly any sentence of a part is shared, the two documents do not contain the same text and a list of differences would be noise. */
  for (const c of out) if (c.kind === 'changed') hit[c.form] = (hit[c.form] || 0) + 1;
  for (const s of U) if (used.has(s) && !out.some(c => c.now === s)) hit[s.form] = (hit[s.form] || 0) + 1;
  const ok = f => (hit[f] || 0) >= Math.max(1, 0.3 * (tot[f] || 0)), different = [];
  for (const f in tot) if (ok(f)) compared += tot[f]; else if (f) different.push({ form: f, now: iw.find(s => s.form === f), was: rw.find(s => s.form === f) });
  return { changes: out.filter(c => ok(c.form)), says, compared, different, unread: [...unread] };
}
