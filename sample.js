/* A made-up account. The three documents are drawn as real PDFs in the browser and then read by the same engine as an upload. */
(function (root) {
'use strict';
const who = 'Harbor & Pine Cabinetry LLC', co = 'Northgate Example Insurance Company';
/* line kinds: H title, h heading, r row [[x,text],...], p paragraph, n small note */
const top = (title, name, num, a, b) => [['H', title], ['n', co], ['r', [[54, 'Named Insured:'], [170, name]]], ['r', [[54, 'Mailing Address:'], [170, '418 Dock Street, Tacoma, WA 98402']]], ['r', [[54, 'Policy Number:'], [170, num]]], ['r', [[54, 'Policy Period:'], [170, `From ${a} to ${b}`]]]];
const gl = v => [['h', 'COMMERCIAL GENERAL LIABILITY'], ...[['General Aggregate Limit', v[0]], ['Products-Completed Operations Aggregate Limit', v[1]], ['Personal and Advertising Injury Limit', v[2]], ['Each Occurrence Limit', v[3]], ['Damage to Premises Rented to You', v[4]], ['Medical Expense Limit, any one person', v[5]]].map(r => ['r', [[54, r[0]], [380, r[1]]]])];
const prop = (rows, extra) => [['h', 'COMMERCIAL PROPERTY'], ['r', [[54, 'Location 1:'], [130, '418 Dock Street, Tacoma, WA 98402']]], ['b', [[54, 'Covered property'], [210, 'Limit'], [310, 'Coinsurance'], [390, 'Valuation'], [500, 'Deductible']]], ...rows.map(r => ['r', [[54, r[0]], [210, r[1]], [310, r[2]], [390, r[3]], [500, r[4]]]]), ...extra.map(r => ['r', [[54, r[0]], [380, r[1]]]])];
const forms = l => [['h', 'SCHEDULE OF FORMS AND ENDORSEMENTS'], ...l.map(f => ['r', [[54, f[0]], [170, f[1]]]])];
const base = (e10, x) => [['CG 00 01 04 13', 'Commercial General Liability Coverage Form'], ['CG 20 10 ' + e10, 'Additional Insured - Owners, Lessees or Contractors - Scheduled Person or Organization'], ...(x.g37 ? [['CG 20 37 ' + e10, 'Additional Insured - Owners, Lessees or Contractors - Completed Operations']] : []), ['CG 21 47 12 07', 'Employment-Related Practices Exclusion'], ...(x.x79 ? [['CG 22 79 04 13', 'Exclusion - Contractors - Professional Liability']] : []), ['CG 24 04 12 19', 'Waiver of Transfer of Rights of Recovery Against Others to Us'], ['CP 00 10 10 12', 'Building and Personal Property Coverage Form'], ['CP 00 30 10 12', 'Business Income (and Extra Expense) Coverage Form'], ['CP 10 30 09 17', 'Causes of Loss - Special Form'], ...(x.ng ? [['NG 22 10 06 26', 'Property Special Provisions']] : [])];
const prem = (g, p) => [['h', 'PREMIUM'], ['r', [[54, 'Commercial General Liability Premium'], [380, g]]], ['r', [[54, 'Commercial Property Premium'], [380, p]]]];

const DOCS = {
  quote: { file: 'Harbor-Pine-quote.pdf', pages: [
    [...top('Commercial Insurance Quotation', who, 'Quote Q-558120', '06/01/2026', '06/01/2027'), ...gl(['$2,000,000', '$2,000,000', '$1,000,000', '$1,000,000', '$300,000', '$10,000'])],
    [...prop([['Building', '$2,400,000', '90%', 'Replacement Cost', '$10,000'], ['Business Personal Property', '$850,000', '90%', 'Replacement Cost', '$10,000']], [['Business Income and Extra Expense', '$600,000'], ['Water Damage Sublimit', '$1,000,000'], ['Equipment Breakdown', 'Included']]), ...prem('$18,450', '$29,800'), ['r', [[54, 'Total Annual Premium'], [380, '$48,250']]]],
    [...forms(base('12 19', { g37: 1 })), ['p', 'This quotation is valid for 30 days. Coverage is not bound until confirmed in writing.']] ] },
  issued: { file: 'Harbor-Pine-issued-policy.pdf', pages: [
    [...top('Commercial Package Policy Declarations', 'Harbor & Pine Cabinetry', 'NGX-2204817', '06/01/2026', '06/01/2027'), ...gl(['$2,000,000', '$2,000,000', '$1,000,000', '$1,000,000', '$300,000', '$5,000'])],
    [...prop([['Building', '$2,400,000', '90%', 'Replacement Cost', '$10,000'], ['Business Personal Property', '$850,000', '90%', 'Actual Cash Value', '$10,000']], [['Business Income and Extra Expense', '$600,000'], ['Equipment Breakdown', 'Included']]), ...prem('$18,950', '$30,230'), ['r', [[54, 'Total Annual Premium'], [380, '$49,180']]]],
    [...forms(base('12 19', { x79: 1, ng: 1 }))],
    [['n', 'POLICY NUMBER: NGX-2204817        COMMERCIAL GENERAL LIABILITY'], ['n', 'CG 22 79 04 13'], ['h', 'EXCLUSION - CONTRACTORS - PROFESSIONAL LIABILITY'], ['p', 'Sample wording. This endorsement modifies the general liability part of this policy. No cover is given for claims that come from design, engineering or drawing services carried out by you or for you.']],
    [['n', 'POLICY NUMBER: NGX-2204817        COMMERCIAL PROPERTY'], ['n', 'NG 22 10 06 26'], ['h', 'PROPERTY SPECIAL PROVISIONS'], ['p', 'Sample wording. This endorsement modifies insurance provided under the Building and Personal Property Coverage Form.'], ['p', 'A. Protective systems. You must keep the sprinkler system in working order and tell us within 48 hours if it is switched off.'], ['p', 'B. Water. The most we will pay for loss or damage caused by water damage is $250,000 in any one occurrence. This amount is part of, and does not increase, the limit of insurance for the building.'], ['p', 'C. All other terms of the policy stay the same.']] ] },
  expiring: { file: 'Harbor-Pine-expiring-policy.pdf', pages: [
    [...top('Commercial Package Policy Declarations', who, 'NGX-2104455', '06/01/2025', '06/01/2026'), ...gl(['$2,000,000', '$2,000,000', '$1,000,000', '$1,000,000', '$300,000', '$10,000'])],
    [...prop([['Building', '$2,250,000', '90%', 'Replacement Cost', '$5,000'], ['Business Personal Property', '$800,000', '90%', 'Replacement Cost', '$5,000']], [['Business Income and Extra Expense', '$600,000'], ['Water Damage Sublimit', '$1,000,000'], ['Equipment Breakdown', 'Included']]), ...prem('$17,200', '$27,400'), ['r', [[54, 'Total Annual Premium'], [380, '$44,600']]]],
    [...forms(base('12 19', { g37: 1 }))] ] }
};

function draw(jsPDF, spec) {
  const d = new jsPDF({ unit: 'pt', format: 'letter' }); let first = true;
  spec.pages.forEach((pg, i) => {
    if (!first) d.addPage(); first = false; let y = 64;
    for (const [k, v] of pg) {
      if (k === 'H') { d.setFont('helvetica', 'bold').setFontSize(17); d.text(v, 54, y); y += 22; }
      else if (k === 'h') { y += 12; d.setFont('helvetica', 'bold').setFontSize(11.5); d.text(v, 54, y); d.setDrawColor(150); d.line(54, y + 5, 558, y + 5); y += 22; }
      else if (k === 'n') { d.setFont('helvetica', 'normal').setFontSize(9); d.text(v, 54, y); y += 18; }
      else if (k === 'p') { d.setFont('times', 'normal').setFontSize(11); for (const l of d.splitTextToSize(v, 500)) { d.text(l, 54, y); y += 15; } y += 7; }
      else { d.setFont('helvetica', k === 'b' ? 'bold' : 'normal').setFontSize(9.5); for (const [x, t] of v) d.text(t, x, y); y += 17; }
    }
    d.setFont('helvetica', 'normal').setFontSize(8); d.text('Sample document, not a real policy', 54, 760); d.text(`Page ${i + 1} of ${spec.pages.length}`, 510, 760);
  });
  return new Uint8Array(d.output('arraybuffer'));
}
const api = { DOCS, draw };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KeystoneSample = api;
})(typeof window !== 'undefined' ? window : globalThis);
