import test from 'node:test';
import assert from 'node:assert/strict';
import { S, K, check, copy, edit } from './helpers.js';
import { diffWords, near, norm } from '../src/wording.js';
import { needsOcr, dropRules, toItems } from '../src/ocr.js';

const base = () => copy(S.HOA.expiring), run = issued => check({ expiring: base(), issued });
const word = r => r.findings.filter(f => f.cat === 'Wording');
const setP = (spec, from, to) => edit(spec, from, to);

test('the same wording twice gives no wording findings', async () => assert.deepEqual(word(await run(base())), []));

test('a word that flips the meaning is found, with no number involved', async () => {
  const r = word(await run(setP(base(), 'We may inspect the property, but we do not have to.', 'We will inspect the property, but we do not have to.')));
  assert.equal(r.length, 1);
  assert.match(r[0].title, /\u201cmay\u201d became \u201cwill\u201d/);
  assert.equal(r[0].now.ev.p, 4);
});

test('a small word added to a sentence is found', async () => {
  const r = word(await run(setP(base(), 'Your rights under this policy may not be transferred unless', 'Your rights under this policy may never be transferred unless')));
  assert.ok(r.some(f => /\u201cnot\u201d became \u201cnever\u201d/.test(f.title)), r.map(f => f.title).join('\n'));
});

test('a new sentence and a missing sentence are both found', async () => {
  const added = word(await run(setP(base(), 'You must not give up any right to recover from others after a loss.', 'You must not give up any right to recover from others after a loss. This insurance does not apply to swimming pools without a fence.')));
  assert.ok(added.some(f => /New sentence/.test(f.title) && /swimming pools/.test(f.now.v)));
  assert.ok(added.every(f => /limit cover/.test(f.why)));
  const gone = word(await run(setP(base(), 'We may ask you for records, and you must keep them for the policy period and two years after it.', '')));
  assert.ok(gone.some(f => /missing/.test(f.title) && /records/.test(f.was.v)));
});

test('new dates, page breaks and clause letters are not wording changes', async () => {
  const s = base(), p = s.pages[3];
  s.pages.splice(3, 1, p.slice(0, 7), p.slice(7));
  assert.deepEqual(word(await run(s)), []);
  assert.equal(norm('Ends on 06/01/2026.'), norm('Ends on June 1, 2027.'));
});

test('a quote without policy wording does not raise wording findings', async () => {
  const r = await check({ quote: S.HOA.quote, issued: S.HOA.issued });
  assert.deepEqual(word(r), []);
});

test('a new exclusion quotes what the form says', async () => {
  const f = (await check(S.HOA)).findings.find(f => /PC 45 10/.test(f.title));
  assert.match(f.says.map(z => z.t).join(' '), /will not pay for marks or dents/);
});

test('a neutral title with limiting words inside is raised, not just noted', async () => {
  const f = (await check(S.DOCS)).findings.find(f => /NG 22 10/.test(f.title));
  assert.equal(f.sev, 'confirm');
  assert.match(f.says[0].t, /You must keep the sprinkler system/);
});

test('scan slips are forgiven, but not words that change the meaning', () => {
  assert.ok(near('coverage', 'covcrage'));
  assert.ok(!near('insured', 'uninsured'));
  assert.ok(!near('covered', 'uncovered'));
  assert.ok(!near('30', '80'));
  assert.deepEqual(diffWords(['we', 'may', 'pay'], ['we', 'will', 'pay']).runs.length, 1);
});

/* ---------- reading pages ---------- */
test('pages that need the scan reader are recognised', () => {
  assert.ok(needsOcr(''));
  assert.ok(needsOcr('02,53,5 $egarevoC oN Policy Number 93-EG'));
  assert.ok(!needsOcr('Each Occurrence Limit $1,000,000 for bodily injury under this policy'));
});

test('ruled lines are erased and short strokes are kept', () => {
  const w = 400, h = 20, px = new Uint8ClampedArray(w * h * 4).fill(255), at = (x, y) => (y * w + x) * 4;
  for (let x = 10; x < 390; x++) px.fill(0, at(x, 5), at(x, 5) + 3);
  for (let x = 10; x < 22; x++) px.fill(0, at(x, 12), at(x, 12) + 3);
  dropRules(px, w, h);
  assert.equal(px[at(200, 5)], 255);
  assert.equal(px[at(15, 12)], 0);
});

const ocrLine = (ws, y = 100) => ({ blocks: [{ paragraphs: [{ lines: [{ bbox: { x0: 0, x1: 900, y0: y - 30, y1: y }, baseline: { x0: 0, y0: y, x1: 900, y1: y }, words: ws.map(([text, x, confidence = 95]) => ({ text, confidence, bbox: { x0: x, x1: x + text.length * 16, y0: y - 26, y1: y } })) }] }] }] });
test('common scan slips in amounts and form numbers are corrected', () => {
  const t = ws => toItems(ocrLine(ws), 3, 792).map(i => i.str);
  assert.deepEqual(t([['£4,000,000', 10]]), ['$4,000,000']);
  assert.deepEqual(t([['CPO010', 10]]), ['CP0010']);
  assert.deepEqual(t([['Liabilty', 10, 60], ['Aggregale', 300, 60]]), ['Liability', 'Aggregate']);
  assert.deepEqual(t([['premiums', 10, 60], ['uninsured', 300, 60]]), ['premiums', 'uninsured']);
});

test('a scanned figure the reader was unsure of is marked', () => {
  const pg = K.readPage(toItems(ocrLine([['Building', 10], ['Limit', 150], ['$2,400,000', 600, 40]]), 3, 792), 612, 792, 1, true);
  const d = K.readDoc([pg], 'quote');
  assert.equal(Object.values(d.terms)[0].ev.unsure, true);
});

/* ---------- layouts of other real insurers, with made-up figures ---------- */
const it = (str, x, y) => ({ str, transform: [9, 0, 0, 9, x, y], width: str.length * 4.6 });
const page = rows => K.readPage(rows.flatMap(([y, ...c]) => c.map(([x, t]) => it(t, x, y))), 612, 792, 1);
const doc = (...rows) => K.readDoc([page([[760, [50, 'DECLARATIONS']], ...rows])], 'issued');
const val = (d, k) => (Object.entries(d.terms).find(([n]) => n.startsWith(k)) || [])[1]?.num;

test('amounts printed before their labels are read', () => {
  const d = doc([700, [50, 'COMMERCIAL GENERAL LIABILITY']], [680, [80, '$'], [110, '3,000,000'], [200, 'General Aggregate Limit']], [660, [80, '$'], [110, '100,000'], [200, 'Rented To You Limit (Any One Premises)']]);
  assert.equal(val(d, 'GL|limit|genagg'), 3e6);
  assert.equal(val(d, 'GL|limit|dpr'), 1e5);
});

test('a deductibles part is not read as limits', () => {
  const d = doc([700, [50, 'SECTION I - DEDUCTIBLES']], [680, [50, 'Equipment Breakdown'], [250, '$1,000']], [640, [50, 'SECTION I - EXTENSIONS OF COVERAGE']], [620, [50, 'Equipment Breakdown'], [400, 'Included']]);
  assert.equal(val(d, 'PROP|ded|eb'), 1000);
  assert.equal(val(d, 'PROP|limit|eb'), 'Included');
});

test('on premises and off premises are kept apart', () => {
  const d = doc([700, [50, 'Money And Securities (Off Premises)'], [400, '$5,000']], [680, [50, 'Money And Securities (On Premises)'], [400, '$10,000']], [660, [50, 'Accounts Receivable']], [645, [60, 'On Premises'], [400, '$50,000']], [630, [60, 'Off Premises'], [400, '$15,000']]);
  assert.deepEqual(Object.values(d.terms).map(t => t.num), [5000, 10000, 50000, 15000]);
});

test('insurers\u2019 own form numbers are read', () => {
  const d = doc([700, [50, 'FORMS AND ENDORSEMENTS']], [680, [50, 'CMP-4705.2'], [180, 'Loss of Income']], [665, [50, 'L100 (05/24)'], [180, 'Assault or Battery Limited']], [650, [50, 'PI-GLD-VS'], [180, '0407'], [260, 'General Liability Deluxe']], [635, [50, 'E3422-ED3'], [180, 'Condominium Property Coverage Form']], [620, [50, 'CG2147'], [180, '1207'], [260, 'Employment-Related Practices Exclusion']]);
  assert.deepEqual(Object.values(d.forms).map(f => [f.code, f.ed]), [['CMP 4705', '.2'], ['L100', '05 24'], ['PI GLD VS', '04 07'], ['E3422', 'ED3'], ['CG 21 47', '12 07']]);
});

test('dates under column headings give the policy period', () => {
  const d = doc([700, [50, 'Policy Period'], [200, 'Effective Date'], [350, 'Expiration Date']], [688, [50, '12 Months'], [200, 'APR 15 2026'], [350, 'APR 15 2027']]);
  assert.equal(d.meta.period.v, '2026-04-15 to 2027-04-15');
});

test('a form replaced by another with the same title is one finding', async () => {
  const q = copy(S.HOA.expiring), i = edit(edit(copy(S.HOA.expiring), 'PC7022 0518', 'PC7031 0126'), 'PC 70 22 05 18', 'PC 70 31 01 26');
  const f = (await check({ expiring: q, issued: i })).findings.filter(f => f.cat === 'Forms');
  assert.ok(f.some(x => /PC 70 22 was replaced by PC 70 31/.test(x.title)), f.map(x => x.title).join('\n'));
});
