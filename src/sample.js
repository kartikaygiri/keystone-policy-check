/* Two made-up accounts. Their documents are drawn as real PDFs in the browser and then read by the same engine as an upload. */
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

/* Second made-up account. It copies the habits of real carrier policies: the $ sign in its own column, form numbers run
   together, long names on two lines, pages of plain wording, and endorsements that carry small limits of their own. */
const H = { name: ['JUNIPER FLATS HOMEOWNERS', 'ASSOCIATION INC.'], co: 'Prairie Crest Example Insurance Company', ag: 'Example Agency Partners LLC' };
const money = (l, v) => ['r', [[54, l], ...(/^[\d,]+$/.test(v) ? [[400, '$'], [430, v]] : [[430, v]])]];
const decTop = (t, num, a, b) => [['H', t], ['r', [[54, 'Company Providing Coverage: ' + H.co]]], ['r', [[54, 'Named Insured and Mailing Address:'], [330, 'Agency: 004417']]], ['r', [[54, H.name[0]], [330, H.ag]]], ['r', [[54, H.name[1]], [330, '20 Example Plaza']]], ['r', [[54, '75 Clubhouse Loop'], [330, 'Longmont, CO 80501']]], ['r', [[54, 'Longmont, CO 80504']]], ['r', [[54, 'Policy Number: ' + num], [330, 'Payment Plan: Annual']]], ['r', [[54, `Policy Period: From ${a} To ${b}`], [330, '12:01 A.M. standard time']]]];
const hoaGl = med => [['h', 'COMMERCIAL GENERAL LIABILITY COVERAGE'], ['r', [[54, 'Occurrence form'], [400, 'Limits of insurance']]], money('General Aggregate (except Products-Completed Operations Limit)', '2,000,000'), money('Products-Completed Operations Aggregate Limit', '2,000,000'), money('Personal and Advertising Injury Limit', '1,000,000'), money('Each Occurrence Limit', '1,000,000'), money('Damage to Premises Rented to You', '100,000'), money('Medical Payments Limit (any one person)', med)];
const hoaMore = fid => [['h', 'DIRECTORS AND OFFICERS LIABILITY COVERAGE'], money('Each Wrongful Act', '1,000,000'), money('Aggregate', '1,000,000'), ['h', 'CRIME COVERAGE'], money('Employee Theft Limit (includes the property manager)', fid)];
const site2 = (n, addr, bl, bp) => [['r', [[54, `PREMISES LOCATION NO.: 00${n}`], [230, 'BUILDING NO.: 001'], [350, addr]]], ['b', [[54, 'Coverage'], [240, 'Limit'], [330, 'Valuation'], [430, 'Coinsurance']]], ['r', [[54, 'BUILDING'], [228, '$'], [240, bl], [330, 'RC*'], [430, '80%']]], ...(bp ? [['r', [[54, 'BUSINESS PERSONAL PROPERTY'], [228, '$'], [240, bp], [330, 'RC*'], [430, '80%']]]] : []), ['n', '*Replacement Cost']];
const hoaProp = (wind, two, up) => [['h', 'COMMERCIAL PROPERTY COVERAGE'], ['r', [[54, 'DEDUCTIBLE AMOUNT: Property Coverage: $ 5,000 per occurrence.']]], ['r', [[54, `Wind and Hail Deductible: ${wind} of the building limit`]]], ...site2(1, '75 Clubhouse Loop, Longmont, CO 80504', up ? '1,180,000' : '1,240,000', '60,000'), ...(two ? site2(2, '110 Pool Lane, Longmont, CO 80504', '185,000') : [])];
const compact = l => [['h', 'SCHEDULE OF FORMS AND ENDORSEMENTS'], ...l.map(f => ['r', [[54, f[0]], [150, f[1]]]])];
const spaced = l => compact(l.map(f => [f[0].replace(/^(..)(..)(..) (..)(..)$/, '$1 $2 $3 $4 $5'), f[1]]));
const hf = x => [['IL0017 1198', 'COMMON POLICY CONDITIONS'], ['CG0001 0413', 'COMMERCIAL GENERAL LIABILITY COVERAGE FORM'], ['CG2147 1207', 'EMPLOYMENT-RELATED PRACTICES EXCLUSION'], ...(x.med ? [['CG2135 1001', 'EXCLUSION - COVERAGE C - MEDICAL PAYMENTS']] : []), ['CP0010 1012', 'BUILDING AND PERSONAL PROPERTY COVERAGE FORM'], ['CP1030 0917', 'CAUSES OF LOSS - SPECIAL FORM'], ['PC7022 0518', 'VOLUNTARY PROPERTY DAMAGE'], ...(x.roof ? [['PC4510 0125', 'LIMITATION - ROOF SURFACING PAID AT ACTUAL CASH VALUE']] : [])];
const endt = (num, part, code, title, body) => [['n', `POLICY NUMBER: ${num}        ${part}`], ['n', code], ['n', 'THIS ENDORSEMENT CHANGES THE POLICY. PLEASE READ IT CAREFULLY.'], ['h', title], ...body];
const wording = [['H', 'Conditions'], ...['Sample wording, written for this demonstration.', 'You must tell us as soon as practicable about any event that may lead to a claim. We may ask you for records, and you must keep them for the policy period and two years after it.', 'We will pay reasonable costs that you have at our request. This includes up to $250 a day for loss of earnings because of time off from work, and up to $250 for the cost of a bail bond.', 'We may inspect the property, but we do not have to. If you have other insurance for the same loss, we will share the loss in proportion to the limits.', 'You may cancel this policy by writing to us. If we cancel, we will write to the first named insured at the address in the declarations and give the reason.', 'Your rights under this policy may not be transferred unless we agree in writing. You must not give up any right to recover from others after a loss.', 'If the premium depends on an audit, you must send us copies of the records that we ask for. An unpaid audit may lead to a charge of up to $25,000.'].flatMap(t => [['p', t], ['p', t.replace(/^You must/, 'In the same way, you must').replace(/^We /, 'As stated above, we ')]])];
/* The issued policy quietly tightens one duty. No number changes, so only the wording check can find it. */
const wordingNew = wording.map(([k, v], i) => [k, i === 3 ? v.replace('as soon as practicable', 'immediately') : v]);
const vpd = num => endt(num, 'COMMERCIAL GENERAL LIABILITY', 'PC 70 22 05 18', 'VOLUNTARY PROPERTY DAMAGE', [['p', 'This endorsement modifies insurance provided under the general liability part.'], ['h', 'SCHEDULE'], money('Each Occurrence Limit', '1,000'), money('Aggregate Limit', '5,000'), money('Deductible', '250'), ['p', 'Information required to complete this Schedule, if not shown above, will be shown in the Declarations.'], ['p', '1. Sample wording. At your request, we will pay for damage to the property of others that you cause by accident.']]);
const hp = v => [['h', 'PREMIUM SUMMARY'], money('Total Advance Annual Policy Premium', v)];
const HOA = {
  quote: { file: 'Juniper-Flats-quote.pdf', pages: [[...decTop('Insurance Proposal', 'Quote 2026-3381', '09/15/2026', '09/15/2027'), ...hoaGl('5,000'), ...hoaMore('150,000')], [...hoaProp('1%', 1), ...hp('14,860')], spaced(hf({}))] },
  issued: { file: 'Juniper-Flats-issued-policy.pdf', pages: [[...decTop('Common Policy Declarations', '118264H', '09/15/2026', '09/15/2027'), ...hoaGl('Excluded'), ...hoaMore('25,000')], [...hoaProp('2%', 0), ...hp('14,860')], compact(hf({ med: 1, roof: 1 })), wordingNew, vpd('118264H'),
    endt('118264H', 'COMMERCIAL PROPERTY', 'PC 45 10 01 25', 'LIMITATION - ROOF SURFACING PAID AT ACTUAL CASH VALUE', [['p', 'This endorsement modifies insurance provided under the property part.'], ['p', 'A. Sample wording. For loss to roof surfacing caused by wind or hail, we will pay the actual cash value on the date of the loss. Replacement cost does not apply to roof surfacing.'], ['p', 'B. We will not pay for marks or dents that do not let water in.']])] },
  expiring: { file: 'Juniper-Flats-expiring-policy.pdf', pages: [[...decTop('Common Policy Declarations', '109377H', '09/15/2025', '09/15/2026'), ...hoaGl('5,000'), ...hoaMore('150,000')], [...hoaProp('1%', 1, 1), ...hp('13,410')], compact(hf({})), wording, vpd('109377H')] }
};
/* `pick` is the finding that opens first. */
const ACCOUNTS = { cabinet: { label: 'Cabinet maker', docs: DOCS, pick: /water damage/ }, hoa: { label: 'Homeowners association', docs: HOA, pick: /wind and hail/ },
  scan: { label: 'The same policy as a scan', docs: { ...HOA, issued: { ...HOA.issued, file: 'Juniper-Flats-issued-policy-scanned.pdf', scan: true } }, pick: /immediately/ } };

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
export { DOCS, HOA, ACCOUNTS, draw };
