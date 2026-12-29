/* Names used across the page, and the three documents Keystone writes. */
export const ROLES = [
  ['issued', 'Issued policy', 'What the insurer sent. Always needed.'],
  ['quote', 'Quote or binder', 'What was offered and agreed.'],
  ['expiring', 'Last year\u2019s policy', 'What the client had before.'],
];
export const DOC = { issued: 'Issued policy', quote: 'Quote', expiring: 'Last year\u2019s policy' };
export const SEV = { resolve: 'Resolve', confirm: 'Confirm', file: 'Note' };
export const DEC = { ask: 'Ask the carrier', ok: 'Accepted', no: 'Not an issue' };
export const TABS = {
  carrier: ['Email to the carrier', 'Every point to resolve, unless you accepted it or marked it as not an issue, plus anything you marked \u201cAsk the carrier\u201d.'],
  client: ['Note for the client', 'Changes since last year that the client should know about, and what is being corrected.'],
  record: ['File record', 'What was checked, what was found, and who decided. Keep it with the policy.'],
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const pg = x => (x && x.ev ? ` (page ${x.ev.p})` : '');
const note = (act, f) => ((act[f.id] || {}).n ? `\n   Note: ${act[f.id].n}` : '');

export function compose(tab, { res, act, by, at, docs }) {
  const m = res.meta, F = res.findings, st = f => (act[f.id] || {}).s, pol = m.number ? `policy ${m.number}` : 'the policy';
  const asks = F.filter(f => st(f) === 'ask' || (f.sev === 'resolve' && !st(f)));
  if (tab === 'carrier') {
    if (!asks.length) return 'Nothing to ask the carrier. Mark a point \u201cAsk the carrier\u201d and it will appear here.';
    return `Subject: ${m.insured}, ${pol}: ${plural(asks.length, 'point')} to correct or confirm\n\nHello,\n\nWe checked ${pol} for ${m.insured}${m.period ? ` (${m.period})` : ''} before sending it to the client. Please look at the following:\n\n`
      + asks.map((f, i) => `${i + 1}. ${f.title}\n   ${DOC[f.was.doc]}: ${f.was.v}${pg(f.was)}\n   ${DOC[f.now.doc]}: ${f.now.v}${pg(f.now)}\n   ${f.ask || 'Please confirm this is intended.'}${note(act, f)}`).join('\n\n')
      + `\n\nPlease send corrected pages, or confirm in writing where the policy is right as issued. We will hold delivery until then.\n\nThank you,\n${by}`;
  }
  if (tab === 'client') {
    const C = F.filter(f => !asks.includes(f) && (st(f) === 'ok' || (f.was && f.was.doc === 'expiring' && f.sev !== 'file' && st(f) !== 'no')));
    const against = docs.quote ? (docs.expiring ? 'the quote and last year\u2019s policy' : 'the quote') : 'last year\u2019s policy';
    return `Subject: Your ${m.carrier ? m.carrier + ' ' : ''}policy: what we checked\n\nHello,\n\nYour new policy has arrived and we have checked it against ${against}.\n\n`
      + (C.length ? 'Please note these changes:\n\n' + C.map(f => `- ${f.title}. Before: ${f.was.v}. Now: ${f.now.v}.`).join('\n') + '\n\n' : '')
      + (asks.length ? `We have also asked the carrier to correct or confirm ${plural(asks.length, 'point')}:\n\n` + asks.map(f => `- ${f.title}`).join('\n') + '\n\nWe will send the final policy once we hear back.\n\n' : '')
      + (!C.length && !asks.length ? 'We found no differences that need your attention.\n\n' : '')
      + `Please tell us if anything here is not what you expected.\n\nThank you,\n${by}`;
  }
  return `POLICY CHECK RECORD\n\nInsured: ${m.insured}\nCarrier: ${m.carrier || 'not read'}\nPolicy: ${m.number || 'not read'}\nPeriod: ${m.period || 'not read'}\nChecked: ${new Date(at).toLocaleString()}\nChecked by: ${by || 'not entered'}\n\nDocuments\n`
    + Object.entries(docs).map(([k, x]) => `- ${DOC[k]}: ${x.name} (${plural(x.pages, 'page')})`).join('\n')
    + `\n\nFindings: ${F.length}, reviewed: ${F.filter(st).length}\nTerms and forms that matched: ${res.counts.same}\n\n`
    + F.map((f, i) => `${i + 1}. [${SEV[f.sev]}] ${f.title}\n   ${f.was ? `${DOC[f.was.doc]}: ${f.was.v}${pg(f.was)}\n   ` : ''}${DOC[f.now.doc]}: ${f.now.v}${pg(f.now)}\n   Decision: ${st(f) ? DEC[st(f)] : 'not reviewed'}${note(act, f)}`).join('\n\n')
    + `\n\nNot covered by this check: wording inside endorsements${res.blank.length ? ', pages without readable text' : ''}${res.loose.length ? `, ${plural(res.loose.length, 'dollar amount')} not matched to a term` : ''}.`;
}

export function leftToRead(res, docs) {
  const L = [];
  res.blank.forEach(b => L.push(`${DOC[b.doc]}, page${b.pages.length > 1 ? 's' : ''} ${b.pages.join(', ')}: no text could be read. It may be a scan or a picture.`));
  if (docs.quote && !res.hasForms.quote) L.push('The quote does not list form numbers, so forms were only checked against last year\u2019s policy.');
  if (!docs.quote) L.push('No quote was added, so nothing here has been checked against what was agreed.');
  if (!docs.expiring) L.push('Last year\u2019s policy was not added, so changes since then are not shown.');
  res.loose.slice(0, 25).forEach(x => L.push(`Issued policy, page ${x.p}: \u201c${x.t}\u201d has a dollar amount that was not matched to a term.`));
  L.push('Wording inside endorsements. A form can change cover without changing a number, so read any new or changed form.');
  return L;
}
