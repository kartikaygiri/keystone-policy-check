import test from 'node:test';
import assert from 'node:assert/strict';
import { K, S, check, copy, edit } from './helpers.js';

const titles = r => r.findings.map(f => f.title).join('\n');
const quoteAsPolicy = () => copy(S.DOCS.quote);

test('a document compared with itself has no findings', async () => {
  const r = await check({ quote: S.DOCS.quote, issued: quoteAsPolicy() });
  assert.deepEqual(r.findings, []);
});

test('the sample account gives the expected points to resolve', async () => {
  const r = await check(S.DOCS), t = titles(r);
  for (const re of [/named insured does not match/, /medical expense limit is lower/, /water damage limit is lower/, /actual cash value/, /missing: CG 20 37/, /New exclusion or limitation: CG 22 79/]) assert.match(t, re);
  assert.equal(r.findings.filter(f => f.sev === 'resolve').length, 6);
});

test('a limit hidden in a sentence is found, with its page', async () => {
  const r = await check(S.DOCS), f = r.findings.find(f => /water damage/.test(f.title));
  assert.equal(f.was.v, '$1,000,000');
  assert.equal(f.now.v, '$250,000');
  assert.equal(f.now.ev.p, 5);
  assert.match(f.now.ev.t, /water damage/i);
});

test('a higher deductible is flagged', async () => {
  const issued = edit(quoteAsPolicy(), '[500,"$10,000"]', '[500,"$25,000"]');
  const r = await check({ quote: S.DOCS.quote, issued });
  assert.match(titles(r), /deductibles? .*higher than quoted/i);
});

test('a lower building limit is flagged', async () => {
  const r = await check({ quote: S.DOCS.quote, issued: edit(quoteAsPolicy(), '$2,400,000', '$2,040,000') });
  const f = r.findings.find(f => /building limit/i.test(f.title));
  assert.equal(f.sev, 'resolve');
  assert.equal(f.now.v, '$2,040,000');
});

test('a changed policy period is flagged', async () => {
  const r = await check({ quote: S.DOCS.quote, issued: edit(quoteAsPolicy(), 'From 06/01/2026', 'From 06/15/2026') });
  assert.match(titles(r), /policy period is different/);
});

test('a new edition of a form is something to confirm, not a conflict', async () => {
  const r = await check({ quote: S.DOCS.quote, issued: edit(quoteAsPolicy(), 'CG 20 10 12 19', 'CG 20 10 04 13') });
  assert.deepEqual(r.findings.map(f => f.sev), ['confirm']);
  assert.match(titles(r), /Different edition of CG 20 10/);
});

test('it works with only the expiring policy', async () => {
  const r = await check({ expiring: S.DOCS.expiring, issued: S.DOCS.issued });
  assert.ok(r.findings.length > 0);
  assert.ok(r.findings.every(f => !f.was || f.was.doc !== 'quote'));
});

test('money is read in the ways policies write it', () => {
  for (const [text, n] of [['$1,000,000', 1e6], ['$1 million', 1e6], ['$500K', 5e5], ['$2.5M', 2.5e6]]) assert.equal(K.valuesIn(text)[0].num, n, text);
});

test('every finding that points at a page quotes a line from it', async () => {
  const r = await check(S.DOCS);
  for (const f of r.findings) for (const s of [f.was, f.now]) if (s && s.ev) { assert.ok(s.ev.p >= 1); assert.ok(s.ev.t.trim().length > 0); }
});

/* ---------- layouts seen in real carrier policies ---------- */
const hoaAsPolicy = () => copy(S.HOA.quote);

test('the homeowners sample gives exactly the expected findings', async () => {
  const r = await check(S.HOA), t = titles(r);
  for (const re of [/medical expense limit was quoted, but the policy excludes it/, /employee theft limit is lower/, /Building limit \(location 2, building 1\) was quoted but not found/, /wind and hail deductible is higher/, /New exclusion or limitation: CG 21 35/, /New exclusion or limitation: PC 45 10/, /Total premium changed/]) assert.match(t, re);
  assert.match(t, /\u201cas soon as practicable\u201d became \u201cimmediately\u201d/);
  assert.equal(r.findings.length, 8);
});

test('a small limit in an endorsement does not replace the main limit', async () => {
  const r = await check(S.HOA), at = n => r.terms.find(x => x.name === n);
  assert.equal(at('General liability each occurrence').issued.v, '$1,000,000');
  assert.equal(at('Voluntary property damage: each occurrence').issued.v, '$1,000');
});

test('dollar amounts inside policy wording are not read as limits', async () => {
  const r = await check(S.HOA);
  assert.ok(!r.terms.some(x => x.issued && ['$250', '$25,000'].includes(x.issued.v) && !/voluntary|employee theft/i.test(x.name)));
});

test('a long name on two lines, and the insurer rather than the agency, are read', async () => {
  const { meta } = await check(S.HOA);
  assert.equal(meta.insured, 'JUNIPER FLATS HOMEOWNERS ASSOCIATION INC.');
  assert.equal(meta.carrier, 'Prairie Crest Example Insurance Company');
});

test('form numbers match however they are spaced', async () => {
  const r = await check({ quote: S.HOA.quote, issued: edit(hoaAsPolicy(), 'CG 00 01 04 13', 'CG0001 0413') });
  assert.deepEqual(r.findings, []);
});

test('a declarations page with a copyright footer is still read', async () => {
  const issued = hoaAsPolicy(); issued.pages[0].push(['n', 'Includes copyrighted material of an example bureau, with its permission.']);
  const r = await check({ quote: S.HOA.quote, issued });
  assert.deepEqual(r.findings, []);
});

test('a limit with the dollar sign in its own column is compared', async () => {
  const r = await check({ quote: S.HOA.quote, issued: edit(hoaAsPolicy(), '"100,000"', '"50,000"') });
  assert.deepEqual(r.findings.map(f => f.now.v), ['$50,000']);
});
