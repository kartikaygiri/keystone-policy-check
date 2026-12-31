import { collect, diffWording, near } from './wording.js';

/* Keystone engine. Plain functions, no network, no AI.
   readPage(items,w,h,n) turns pdf.js text items into lines with positions.
   readDoc(pages) pulls out terms, forms and policy details, each with its page and line.
   compare({quote,issued,expiring}) returns findings and a full comparison table. */

/* ---------- 1. Text to lines ---------- */
function readPage(items, w, h, n, ocr) {
  const its = items.filter(i => i.str && i.str.trim()).map(i => {
    const size = Math.hypot(i.transform[2], i.transform[3]) || i.height || 10;
    return { t: i.str, x: i.transform[4], y: i.transform[5], w: i.width, s: size, ry: i.realY, c: i.conf };
  }).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of its) {
    const r = rows.find(r => Math.abs(r.y - it.y) <= Math.max(2, 0.35 * Math.min(r.s, it.s)));
    if (r) { r.items.push(it); r.s = Math.max(r.s, it.s); } else rows.push({ y: it.y, s: it.s, items: [it] });
  }
  const lines = rows.map(r => {
    r.items.sort((a, b) => a.x - b.x);
    const segs = [];
    for (const it of r.items) {
      const last = segs[segs.length - 1], gap = last ? it.x - (last.x + last.w) : 0;
      if (last && gap < (ocr ? 1.1 : 1.4) * r.s) {
        last.t += ((ocr || gap > 0.18 * r.s) && !/\s$/.test(last.t) && !/^\s/.test(it.t) ? ' ' : '') + it.t;
        last.w = it.x + it.w - last.x; last.c = Math.min(last.c ?? 100, it.c ?? 100);
      } else segs.push({ t: it.t, x: it.x, w: it.w, c: it.c });
    }
    segs.forEach(s => { s.t = s.t.replace(/\s+/g, ' ').trim(); if (ocr) s.t = s.t.replace(/(\$\s?\d{1,3}) (,?)(?=\d{3}(?!\d))/g, '$1,').replace(/(\$\s?\d{1,3}(?:,\d{3})*) ,(?=\d{3})/g, '$1,'); });
    const x0 = segs[0].x, e = segs[segs.length - 1];
    return { p: n, y: r.y, s: r.s, x: x0, w: e.x + e.w - x0, segs, t: segs.map(s => s.t).join('  '), ...(ocr ? { ocr: true, ry: r.items[0].ry, low: r.items.filter(i => (i.c ?? 100) < 80).map(i => i.t), poor: r.items.filter(i => (i.c ?? 100) < 60).length > r.items.length * 0.2 } : {}) };
  });
  return { n, w, h, lines, twoCol: isTwoCol(lines, w), ocr: !!ocr };
}
function isTwoCol(lines, w) {
  const long = lines.filter(l => l.segs.length === 2 && l.segs[1].x > w * 0.45 && l.segs[1].x < w * 0.6
    && l.segs[0].t.length > 22 && l.segs[1].t.length > 22 && !/\$/.test(l.t));
  return long.length >= 6 && long.length > lines.length * 0.35;
}
/* Reading order: on two-column pages the left column is read before the right one. */
function flow(page) {
  if (!page.twoCol) return page.lines;
  const mid = page.w * 0.45, L = [], R = [];
  for (const l of page.lines) for (const s of l.segs)
    (s.x < mid ? L : R).push({ p: l.p, ocr: l.ocr, low: l.low, poor: l.poor, ry: l.ry, y: l.y, s: l.s, x: s.x, w: s.w, t: s.t, segs: [s] });
  return L.concat(R);
}

/* ---------- 2. Vocabulary ---------- */
const SECTIONS = [
  ['WC', /workers'?\s*comp|employers?'?\s*liability|\bE\.?L\.? each/i, 'Workers compensation'],
  ['UMB', /umbrella|excess liability|follow(ing)? form excess/i, 'Umbrella'],
  ['CYB', /\bcyber|data breach|network security/i, 'Cyber'],
  ['EPL', /employment practices/i, 'Employment practices'],
  ['DO', /directors'? (and|&) officers|\bD ?& ?O\b/i, 'Directors and officers'],
  ['PRO', /professional liability|errors (and|&) omissions/i, 'Professional liability'],
  ['AUTO', /business auto|commercial auto|automobile liability|covered autos/i, 'Auto'],
  ['IM', /inland marine|equipment floater|contractors'? equipment|installation floater/i, 'Inland marine'],
  ['CRM', /\bcrime\b|employee (theft|dishonesty)/i, 'Crime'],
  ['GL', /general liability|\bCGL\b|^liability( coverages?)?$|liquor liability/i, 'General liability'],
  ['PROP', /commercial property|property (coverage|section|declarations|deductible)|^property\b|building and personal property/i, 'Property']
];
const SNAME = Object.fromEntries(SECTIONS.map(s => [s[0], s[2]]));
const sectionOf = t => { for (const [k, re] of SECTIONS) if (re.test(t)) return k; return ''; };

/* [key, pattern, shown as, section it always belongs to] */
const CONCEPTS = [
  ['genagg', /\bgen(eral|['\u2019]?l)?\.?\s*agg|other than products.{0,30}agg/i, 'general aggregate', ''],
  ['prodagg', /products?.{0,6}(completed|comp).{0,12}(op|operations)?/i, 'products and completed operations aggregate', 'GL'],
  ['pai', /\bpers(onal)?\.?\s*(and|&|\/)?\s*adv/i, 'personal and advertising injury', 'GL'],
  ['dpr', /damage to (rented )?premises|premises rented|fire (damage )?legal|damage to rented|^rented to you/i, 'damage to premises rented to you', 'GL'],
  ['med', /med(ical)?\.?\s*(exp|pay)/i, 'medical expense', ''],
  ['wind', /wind|hail|named storm|hurricane/i, 'wind and hail', 'PROP'],
  ['water', /water damage/i, 'water damage', 'PROP'],
  ['flood', /flood/i, 'flood', 'PROP'],
  ['quake', /earth\s?quake|earth movement/i, 'earthquake', 'PROP'],
  ['sewer', /sewer|back-?up of|drain/i, 'sewer and drain backup', 'PROP'],
  ['ol', /ordinance (or|and|&) law/i, 'ordinance or law', 'PROP'],
  ['eb', /equipment breakdown|boiler/i, 'equipment breakdown', 'PROP'],
  ['bi', /business income|loss of income|extra expense/i, 'business income', 'PROP'],
  ['tib', /tenant'?s? improvement|improvements (and|&) betterments/i, 'tenant improvements', 'PROP'],
  ['newb', /newly (acquired|constructed).*(build|construct)/i, 'newly acquired buildings', 'PROP'],
  ['newp', /(newly acquired|personal property at newly)/i, 'newly acquired property', 'PROP'],
  ['bpp', /business personal property|\bBPP\b|^contents|personal property of (the )?insured/i, 'business personal property', 'PROP'],
  ['bldg', /^buildings?\b(?! glass)|building (limit|coverage)/i, 'building', 'PROP'],
  ['mold', /mou?ld|fung/i, 'mold and fungi', ''],
  ['fid', /employee (theft|dishonesty)|fidelity/i, 'employee theft', 'CRM'],
  ['theft', /\btheft\b/i, 'theft', ''],
  ['spoil', /spoilage/i, 'spoilage', 'PROP'],
  ['debris', /debris/i, 'debris removal', 'PROP'],
  ['transit', /transit/i, 'property in transit', ''],
  ['ab', /assault/i, 'assault and battery', 'GL'],
  ['abuse', /abuse|molest/i, 'abuse and molestation', 'GL'],
  ['liquor', /liquor/i, 'liquor liability', 'GL'],
  ['csl', /combined single|\bCSL\b/i, 'combined single limit', 'AUTO'],
  ['um', /uninsured|underinsured|\bUM\b|\bUIM\b/i, 'uninsured motorists', 'AUTO'],
  ['hired', /hired|non-?owned/i, 'hired and non-owned auto', 'AUTO'],
  ['elacc', /(bodily injury by|each) accident/i, 'each accident', 'WC'],
  ['eldp', /disease.{0,14}policy|policy limit.{0,10}disease/i, 'disease, policy limit', 'WC'],
  ['elde', /disease.{0,14}(employee|person)/i, 'disease, each employee', 'WC'],
  ['aop', /all other (perils|causes)|\bAOP\b/i, 'all other perils', 'PROP'],
  ['occ', /(each|per|any one) (occurrence|claim|loss)|occurrence limit|^occurrence/i, 'each occurrence', ''],
  ['wact', /each wrongful act/i, 'each wrongful act', ''],
  ['agg', /aggregate/i, 'aggregate', ''],
  ['blanket', /blanket/i, 'blanket limit', 'PROP'],
  ['tria', /terroris|\bTRIA\b/i, 'terrorism', '']
];
const CNAME = Object.fromEntries(CONCEPTS.map(c => [c[0], c[2]]));
const PERIL = new Set(['wind', 'water', 'flood', 'quake', 'sewer', 'ol', 'eb', 'mold', 'theft', 'spoil', 'debris', 'transit', 'ab', 'abuse', 'hired', 'bi', 'tria', 'dpr', 'med']);

/* Standard ISO form numbers: x = takes coverage away, g = gives coverage. The document's own title is used first. */
const FORMS = {
  'CG 00 01': ['', 'Commercial general liability coverage form'], 'CG 20 10': ['g', 'Additional insured, owners, lessees or contractors, scheduled person or organization'],
  'CG 20 11': ['g', 'Additional insured, managers or lessors of premises'], 'CG 20 26': ['g', 'Additional insured, designated person or organization'],
  'CG 20 33': ['g', 'Additional insured, automatic status when required in construction agreement with you'], 'CG 20 37': ['g', 'Additional insured, owners, lessees or contractors, completed operations'],
  'CG 20 38': ['g', 'Additional insured, automatic status for other parties'], 'CG 20 01': ['g', 'Primary and noncontributory, other insurance condition'],
  'CG 24 04': ['g', 'Waiver of transfer of rights of recovery against others to us'], 'CG 25 03': ['g', 'Designated construction project general aggregate limit'],
  'CG 25 04': ['g', 'Designated location general aggregate limit'], 'CG 21 04': ['x', 'Exclusion, products-completed operations hazard'],
  'CG 21 16': ['x', 'Exclusion, designated professional services'], 'CG 21 38': ['x', 'Exclusion, personal and advertising injury'],
  'CG 21 39': ['x', 'Contractual liability limitation'], 'CG 21 44': ['x', 'Limitation of coverage to designated premises, project or operation'],
  'CG 21 47': ['x', 'Employment-related practices exclusion'], 'CG 21 49': ['x', 'Total pollution exclusion'], 'CG 21 55': ['x', 'Total pollution exclusion with a hostile fire exception'],
  'CG 21 67': ['x', 'Fungi or bacteria exclusion'], 'CG 21 86': ['x', 'Exclusion, exterior insulation and finish systems'], 'CG 21 96': ['x', 'Silica or silica-related dust exclusion'],
  'CG 22 79': ['x', 'Exclusion, contractors, professional liability'], 'CG 22 80': ['x', 'Limited exclusion, contractors, professional liability'],
  'CG 22 94': ['x', 'Exclusion, damage to work performed by subcontractors on your behalf'],
  'CG 40 47': ['x', 'Exclusion, generative artificial intelligence'], 'CG 40 48': ['x', 'Exclusion, generative artificial intelligence (advertising injury)'], 'CG 35 08': ['x', 'Exclusion, generative artificial intelligence (products)'],
  'CP 00 10': ['', 'Building and personal property coverage form'], 'CP 00 30': ['', 'Business income (and extra expense) coverage form'], 'CP 10 30': ['', 'Causes of loss, special form'],
  'CP 04 05': ['g', 'Ordinance or law coverage'], 'IL 00 17': ['', 'Common policy conditions']
};
function formKind(code, title) {
  if (/exclu|limitation|limited coverage|restrict|reduc|absolute|\bexcl\b|actual cash value|sublimit|sub-limit|protective safeguard|warranty/i.test(title || '')) return 'x';
  if (/additional insured|waiver of|primary (and|&) non|per (project|location)|designated (construction )?(project|location)|extension|enhance|broad|coverage endorsement|ordinance or law/i.test(title || '')) return 'g';
  return (FORMS[code] || [''])[0];
}

/* ---------- 3. Values ---------- */
const VAL = /(\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:million|mil|MM|M|K|thousand)\b)?)|(\b\d{1,3}(?:\.\d+)?\s?%)|(\b\d{1,3}(?:,\d{3})+\b)|(\b(?:replacement cost|actual cash value|agreed value|agreed amount|RCV|ACV)\b|\bRC(?=\*))|(\b(?:included|excluded|not covered|no coverage|not included|declined)\b)/ig;
function valuesIn(t) {
  const out = []; let m; VAL.lastIndex = 0;
  while ((m = VAL.exec(t))) {
    const raw = m[0].trim(), k = m[1] || m[3] ? 'money' : m[2] ? 'pct' : m[4] ? 'basis' : 'word';
    let num = null;
    if (k === 'money') {
      num = parseFloat(raw.replace(/[^\d.]/g, ''));
      if (/(million|mil|MM|M)$/i.test(raw) && num < 10000) num *= 1e6; else if (/(K|thousand)$/i.test(raw)) num *= 1e3;
    } else if (k === 'pct') num = parseFloat(raw);
    else if (k === 'basis') num = /replacement|^RC/i.test(raw) ? 'Replacement cost' : /actual|ACV/i.test(raw) ? 'Actual cash value' : 'Agreed value';
    else num = /^included/i.test(raw) ? 'Included' : 'Not covered';
    if (k === 'money' && (/^\s*(billion|trillion)/i.test(t.slice(m.index + m[0].length)) || /\bper\s+$/i.test(t.slice(0, m.index)))) continue;
    out.push({ raw, k, num, a: m.index, b: m.index + m[0].length, dollar: !!m[1] });
  }
  return out;
}
const PROSE = /\b(we will|you must|you have|shall|is subject|the most|in no event|if you|unless|does not apply|will not|provided that|we may|arising out of|this endorsement)\b/i;
const words = t => t.split(/\s+/).filter(Boolean).length;
const clean = t => t.replace(/[.\u2026_]{3,}/g, ' ').replace(/^[\s:;,\-\u2013\u2014\u2022*|]+|[\s:;,\-\u2013\u2014|]+$/g, '').replace(/\s+/g, ' ').trim();
const HEAD = /\b(limits?|amount|coinsurance|co-ins|valuation|basis|deductible|retention|premium|expiring|prior|current|proposed|renewal|quoted|option)\b/i;

function typeOf(label, head, v, ctx) {
  const h = head || '', s = label + ' ' + h;
  if (v.k === 'basis') return 'val';
  if (/\bpremium\b/i.test(label) && v.k === 'money' && !/deductible/i.test(label)) return 'prem';
  if (/co-?ins/i.test(h) || (v.k === 'pct' && /co-?insurance/i.test(s))) return 'coins';
  if (/deductible|retention|\bSIR\b|self.insured/i.test(h) || (!/premium/i.test(h) && /deductible|retention|\bSIR\b|self.insured/i.test(label))) return 'ded';
  if (/premium/i.test(h) || /premium|surcharge|\bfee\b|\btax(es)?\b/i.test(label) || (/premium/i.test(ctx) && !/limit/i.test(ctx) && !h)) return 'prem';
  if (/payroll|receipts|\bsales\b|revenue|exposure|square f/i.test(label)) return 'expo';
  if (v.k === 'pct') return /wind|hail|storm|quake|hurricane/i.test(label) ? 'ded' : '';
  return 'limit';
}
function conceptOf(label) {
  for (const [k, re] of CONCEPTS) if (re.test(label)) return k;
  return '';
}
const STOP = /\b(limits?|of|insurance|the|any|one|coverage|sub-?limit|amount|total|for|to|and|or|a|per|applicable|deductible|retention|premium|estimated|annual|property|policy|liability|general|commercial|your|you|each|advance)\b/gi;
const slug = l => l.toLowerCase().replace(/\(((?:on|off)[ -]premises)\)/g, ' $1 ').replace(/\(.*?\)/g, ' ').replace(/[^a-z ]/g, ' ').replace(STOP, ' ').replace(/\s+/g, ' ').trim();

/* ---------- 4. Read one document ---------- */
const DATE = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})|((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\.?\s+(\d{1,2}),?\s+(\d{4})/ig;
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function datesIn(t) {
  const out = []; let m; DATE.lastIndex = 0;
  while ((m = DATE.exec(t))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +m[6], mo = m[1] ? +m[1] : MON.indexOf(m[4].slice(0, 3).toLowerCase()) + 1, d = m[2] ? +m[2] : +m[5];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}
const ev = (l, s) => ({ p: l.p, t: l.t, x: l.x, y: l.ry ?? l.y, w: l.w, h: l.s, ...(l.ocr ? { ocr: true } : {}), ...(s || {}) });
/* A scanned figure is doubtful if the reader was unsure, or if a long number has no commas. */
const doubtful = (l, v) => !!l.ocr && ((v.c ?? 100) < 70 || (v.k === 'money' && v.num >= 10000 && !/[,KkMm]/.test(v.raw)));
const FORM = /\b([A-Z]{2,3})[ -]?(\d{2}|[A-Z][A-Z0-9])[ -]?(\d{2})[ -]{1,3}\(?(0[1-9]|1[0-2])[ \/-]?(\d{2})\)?(?!\d)/g;
const WCF = /\bWC (\d{2}) (\d{2}) (\d{2})(?: ?([A-Z])\b)?/g;
const FHEAD = /(forms?|endorsements?).{0,40}(schedule|list|attached|applicable|made (a )?part|included)|schedule of (forms|endorsements)|forms (and|&) endorsements|policy forms|^forms\b.{0,8}\bendorsements\b/i;
/* An insurer's own form number at the start of a line in the forms list: "CMP-4705.2 Loss of Income", "L100 (05/24) Assault",
   "PI-GLD-VS 1298 Deluxe", "E3422-ED3 Condominium". Returns code, edition and title. */
function ownForm(t) {
  const w = t.replace(/\s+/g, ' ').trim().split(' '); let n = 0, code = '', ed = '';
  if (/^[A-Z]{1,6}(-[A-Z]{1,6})+$/.test(w[0]) && /^(0[1-9]|1[0-2])\d\d$/.test(w[1] || '')) { code = w[0]; n = 1; }
  else if (/^[A-Z]{1,6}(-[A-Z]{1,6})*$/.test(w[0]) && /^\d{2,6}[A-Z]?$/.test(w[1] || '')) { code = w[0] + ' ' + w[1]; n = 2; }
  else if (/^(?=.*\d)[A-Z0-9][A-Z0-9.-]{2,15}$/.test(w[0]) && !/^\d+$|^\d{5}-\d{4}$|[.-]$|^\d{1,2}-\d{1,2}-\d{2,4}$|^\d{3}-\d{3,4}(-\d{4})?$/.test(w[0])) { code = w[0]; n = 1; }
  else return null;
  let m = /^(.+?)(?:\.(\d{1,2})|-?ED(\d{1,2}))$/.exec(code); if (m && /\d/.test(m[1])) { code = m[1]; ed = m[2] ? '.' + m[2] : 'ED' + m[3]; }
  const q = (w[n] || '') + ' ' + (w[n + 1] || '');
  if (/^\(?(0[1-9]|1[0-2])[\/-]?(\d{2}|\d{4})\)?$/.test(w[n] || '')) { ed = w[n].replace(/[()]/g, '').replace(/[\/-]/, ' ').replace(/^(\d\d)(\d\d)$/, '$1 $2'); n++; }
  else if (/^\(?(0[1-9]|1[0-2]) \d{2}\)?$/.test(q)) { ed = q.replace(/[()]/g, ''); n += 2; }
  const title = clean(w.slice(n).join(' '));
  return /^[A-Za-z].{4,}$/.test(title) && !/\$|\b[A-Z]{2} \d{5}\b|^(bldg|prems?)\b/i.test(title) ? [code.replace(/-/g, ' '), ed, title] : null;
}

/* What a page is: 'dec' (declarations, quotes, schedules), 'endt' (first page of an endorsement) or 'form' (policy wording). */
function kindOf(pg, prev, role) {
  const T = pg.lines.map(l => l.t), all = T.join(' '), heading = t => words(t) <= 9 && !PROSE.test(t) && !/[,;]$|\b(in|the|these|this) (the )?declarations/i.test(t) && /\bdeclarations\b|quotation|\bquote\b|proposal|\bbinder\b|schedule of|listing of forms/i.test(t);
  if (/this endorsement (changes the policy|modifies)/i.test(all)) return 'endt';
  const m = /\bpage:?\s*(\d+)\s*of\s*(\d+)/i.exec(T.slice(-4).join(' ') + ' ' + T.slice(0, 2).join(' '));
  if (!pg.twoCol && pg.lines.slice(0, 14).some(l => heading(l.t) || l.segs.some(s => /(^| )DECLARATIONS( \(CONTINUED\))?$/.test(s.t) && !PROSE.test(s.t)))) return 'dec';
  if (m && +m[1] > 1 && prev && prev !== 'dec') return 'form';
  if (/copyrighted material|insurance services office|\u00a9|iso properties/i.test(all) || pg.twoCol) return 'form';
  if (role === 'quote') return 'dec';
  return T.filter(t => PROSE.test(t)).length >= 5 && (words(all) > 260 || T.filter(t => words(t) >= 8).length > T.length * 0.55) ? 'form' : 'dec';
}
function endtTitle(pg) {
  const T = pg.lines.map(l => l.t), a = T.findIndex(t => /this endorsement changes the policy/i.test(t)), b = T.findIndex(t => /this endorsement modifies/i.test(t));
  const from = a >= 0 ? a + 1 : 0, to = b > from ? b : from + 3;
  return clean(T.slice(from, to).filter(t => !/policy number|^this endorsement|please read/i.test(t) && !(FORM.lastIndex = 0, FORM.test(t)) && words(t) < 12).slice(0, 2).join(' '));
}

function readDoc(pages, role) {
  const terms = [], forms = {}, meta = {}, loose = [], locs = [], titles = [];
  const kinds = []; let dedPart = false, table = false;
  let sec = '', ctx = '', loc = '', inForms = false, head = null, kind = '', scope = '', schedOn = false, dedY = -1;
  const add = (type, sect, con, label, v, l, how) => {
    if (!type) return;
    const c = CONCEPTS.find(c => c[0] === con);
    let s = (c && c[3]) || sect || '';
    if (con === 'med' && !s) s = 'GL';
    const nm = con || slug(label) || (type === 'ded' ? 'policy' : type === 'prem' ? 'total' : '');
    if (!nm) return;
    if (type === 'prem' && v.k === 'word') return;
    let lo = s === 'PROP' && type !== 'prem' ? loc : '';
    /* a limit in an endorsement's own schedule belongs to that endorsement, not to the policy */
    if (scope && how !== 'sentence' && !(PERIL.has(con) && conceptOf(scope) === con)) { if (type === 'prem') return; lo = 'E:' + scope; }
    terms.push({ key: [s, type, nm, lo].join('|'), s, type, con: nm, known: !!con, loc: lo, label: clean(label), raw: v.raw, num: v.num, k: v.k, how: how || 'row', ev: { ...ev(l), ...(doubtful(l, v) ? { unsure: true } : {}) } });
  };

  for (const pg of pages) {
    head = null; dedY = -1;
    kind = kindOf(pg, kind, role); kinds.push(kind); if (kind !== 'dec') { inForms = false; dedPart = false; } scope = kind === 'endt' ? endtTitle(pg) || 'Endorsement' : ''; schedOn = true;
    /* a list of forms is recognised by its rows too, in case the heading is unreadable */
    if (kind === 'dec' && !inForms && pg.lines.filter(l => l.segs.length > 1 && !/\$/.test(l.t) && ownForm(clean(l.t))).length >= 5) inForms = true;
    const fl = flow(pg), decl = kind === 'dec' && (pg.n <= 4 || /declarations|named insured/i.test(pg.lines.slice(0, 14).map(l => l.t).join(' ')));
    for (let i = 0; i < fl.length; i++) {
      const l = fl[i], t = l.t;
      if (/^page \d+( of \d+)?$/i.test(t) || /copyright(ed)?\b.*\b(material|company|office)|^includes copyright/i.test(t)) continue;
      if (decl) readMeta(l, fl[i + 1], fl, i);

      /* forms */
      let m, hit = false; const T = t.toUpperCase() === t ? t : t;
      FORM.lastIndex = 0;
      while ((m = FORM.exec(T))) {
        if (/^(NO|ST|PO|OF|TO|LOC|TEL|FAX)$/.test(m[1])) continue;
        if (l.ocr && /^[O\d]{2}$/.test(m[2])) m[2] = m[2].replace(/O/g, '0');
        hit = true; putForm(m[1].length === 4 ? `${m[1].slice(0, 2)} ${m[1].slice(2)} ${m[3]}` : `${m[1]} ${m[2]} ${m[3]}`, `${m[4]} ${m[5]}`, clean(t.slice(m.index + m[0].length)), l);
      }
      WCF.lastIndex = 0;
      if (!hit) while ((m = WCF.exec(T))) { hit = true; putForm(`WC ${m[1]} ${m[2]} ${m[3]}`, m[4] || '', clean(t.slice(m.index + m[0].length)), l); }
      if (FHEAD.test(t) && words(t) < 12 && !valuesIn(t).length) { inForms = true; ctx = t; continue; }
      if (inForms && !hit && (m = ownForm(clean(t)))) { hit = true; putForm(m[0], m[1], m[2], l); }
      /* forms list in three columns: Form, Edition, Description */
      if (inForms && !hit && l.segs.length === 3 && /^\(?(0[1-9]|1[0-2])[\/ -]?\d{2}\)?$/.test(l.segs[1].t) && /^[A-Z][A-Za-z0-9 -]{2,24}$/.test(l.segs[0].t) && /[a-z]{3}/i.test(l.segs[2].t)) { hit = true; putForm(l.segs[0].t.replace(/-/g, ' '), l.segs[1].t.replace(/[()]/g, '').replace(/^(\d\d)[\/ -]?(\d\d)$/, '$1 $2'), clean(l.segs[2].t), l); }
      if (hit && !/\$/.test(t)) continue;

      if (!hit && l.y > pg.h * 0.62 && kind !== 'form' && /\b(exclusion|limitation|warranty)\b/i.test(t) && (t.match(/[A-Z]/g) || []).length > 0.6 * (t.match(/[A-Za-z]/g) || []).length && !/ (or|and|of|under|the)$/i.test(t) && words(t) >= 2 && words(t) <= 12 && !PROSE.test(t) && !/[.;,]$|^[\da-z][.)]/i.test(t) && !valuesIn(t).length && l.segs.length === 1) titles.push({ t: clean(t), ev: ev(l) });

      const L = /(?:^|\b)(?:loc(?:ation)?\.?|premises)\s*(?:no\.?|#)?\s*:?\s*0*(\d{1,2})\b/i.exec(t);
      if (L && !PROSE.test(t)) {
        loc = 'L' + L[1]; const B = /b(?:ui)?ld(?:in)?g\s*(?:no\.?|#)?\s*:?\s*0*(\d{1,2})\b/i.exec(t); if (B) loc += 'B' + B[1];
        if (/\b[A-Z]{2}\s+\d{5}\b/.test(t)) locs.push({ id: loc, t: clean(t.replace(/^.*?(\d{1,2})\s*(?:b(?:ui)?ld(?:in)?g\s*#?\s*\d+)?[\s:,\-]+/i, '')), ev: ev(l) });
      }

      if (/^location (number|no\.?)$/i.test(l.segs[0].t)) table = true;
      else if (table && (m = l.segs.findIndex(s => /^0*\d{1,3}$/.test(s.t))) >= 0 && m < 2 && l.segs[m + 1] && /[A-Z]{2}/i.test(l.segs[m + 1].t) && !valuesIn(t).length) { const nx = fl[i + 1], zip = nx && /\b[A-Z]{2}\s+\d{5}/.exec(nx.t) ? ', ' + nx.t : ''; locs.push({ id: 'L' + parseInt(l.segs[m].t, 10), t: l.segs.slice(m + 1).map(s => s.t).join(' ') + zip, ev: ev(l) }); continue; }
      else if (table && valuesIn(t).some(v => v.dollar)) table = false;

      if (kind === 'form') { if (l.segs.length > 1 && !PROSE.test(t) && words(t) < 9 && /[a-z]{3}/i.test(t) && valuesIn(t).some(v => v.dollar)) loose.push(ev(l)); if (words(t) <= 9 && !PROSE.test(t) && !valuesIn(t).length) ctx = t; continue; }
      if (kind === 'endt') { if (/^information required to complete|^(A|1)\.\s/i.test(t)) schedOn = false; if (!schedOn) continue; }
      if (/\bdeductibles?\b/i.test(t) && words(t) <= 6 && !valuesIn(t).length && !PROSE.test(t) && l.segs.length === 1) dedPart = true;
      else if (dedPart && !valuesIn(t).length && /^section\b|limits? of|^coverages?$|extensions|^(general|commercial|business) /i.test(t)) dedPart = false;
      const vals = l.segs.map(s => valuesIn(s.t).map(v => ({ ...v, c: s.c })));
      /* some carriers print the $ sign in a column of its own */
      vals.forEach((a, k) => { const pv = l.segs[k - 1]; if (pv && /\$$/.test(pv.t)) { const small = /^\d{1,3}(\.\d\d)?$/.exec(l.segs[k].t); if (!a.length && small) a.push({ raw: small[0], k: 'money', num: parseFloat(small[0]), a: 0, b: small[0].length, dollar: true }); else if (a.length && a[0].k === 'money' && a[0].a < 2) a[0].dollar = true; } });
      if (l.ocr && !vals.flat().length && l.segs.length > 1 && l.segs.slice(1).some(s => /^\$/.test(s.t) && s.t.length > 1)) loose.push({ ...ev(l), unread: true });
      /* column headings such as "Agreed Value  Replacement Cost  Inflation Guard" are not values */
      if (vals.flat().length && vals.flat().every(v => v.k === 'basis') && (/inflation|expiration|guard|incl\./i.test(t) || vals.flat().length > 1)) continue;
      const nv = vals.reduce((a, b) => a + b.length, 0);
      const strong = vals.flat().some(v => v.k !== 'word');

      /* headings set the coverage part */
      if (!strong) {
        const sc = words(t) <= 14 && !/exclu/i.test(t) ? sectionOf(t) : '';
        if (sc && !(nv && sc === sec)) { if (sc !== sec) { loc = sc === 'PROP' ? loc : ''; head = null; } sec = sc; inForms = false; }
        const heads = l.segs.filter(s => HEAD.test(s.t) && words(s.t) <= 5);
        if (heads.length >= 2 || (l.segs.length >= 2 && heads.length === 1 && /premium|limit/i.test(heads[0].t) && words(t) <= 8)) { head = { segs: l.segs, y: l.y }; continue; }
        if (!nv) { if (l.segs.length === 1 && t === t.toUpperCase() && !/[\d*]/.test(t) && words(t) <= 6) head = null; if (words(t) <= 9 && !PROSE.test(t) && !/[.;]$/.test(t)) ctx = t; continue; }
      }

      /* prose: a limit or deductible stated in a sentence */
      if (PROSE.test(t) || words(t) > 16) { continue; }

      /* table rows and label: value lines */
      const toks = [];
      l.segs.forEach((s, si) => {
        let at = 0; const vs = vals[si], full = s.t.length || 1;
        for (const v of vs) {
          const pre = clean(s.t.slice(at, v.a)); if (pre) toks.push({ t: pre, x: s.x + s.w * at / full });
          toks.push({ v, x: s.x + s.w * v.a / full, xe: s.x + s.w * v.b / full, own: vs.length === 1 && clean(s.t) === v.raw }); at = v.b;
        }
        const post = clean(s.t.slice(at)); if (post) toks.push({ t: post, x: s.x + s.w * at / full });
      });
      const useHead = head && (head.y - l.y) < 260 && head.y > l.y ? head : null;
      const first = toks.findIndex(k => k.v), before = toks.slice(0, first).some(k => k.t && /[a-z]/i.test(k.t));
      let used = 0;
      toks.forEach((k, ki) => {
        if (!k.v) return;
        let label = '';
        if (before) { for (let j = ki - 1; j >= 0; j--) { const c = clean((toks[j].t || '').replace(/^[^(]*\)/, '').replace(/\([^)]*$/, '')); if (/[a-z]{2}/i.test(c) && !/#\s?\d|^(special|basic|broad)$/i.test(c) && !(j && toks[j - 1].v && /^(deductible|retention|co-?insurance)\b/i.test(c))) { label = c; break; } } }
        else { const nx = toks[ki + 1]; if (nx && nx.t) label = nx.t; }
        const nxt = toks[ki + 1] && toks[ki + 1].t || '', tail = /^(deductible|retention|ded\b|co-?insurance)/i.exec(nxt);
        if (tail) label = (before ? label.replace(/\(.*$/, '') : '') + ' ' + tail[1];
        let h = '';
        if (useHead && !tail && useHead.segs.length > 1) {
          const cx = (k.x + k.xe) / 2; let best = 1e9;
          for (const s of useHead.segs) { const d = Math.min(Math.abs(s.x + s.w / 2 - cx), Math.abs(s.x - k.x), Math.abs(s.x + s.w - k.xe)); if (d < best) { best = d; h = s.t; } }
          if (best > 70 || !HEAD.test(h)) h = '';
        }
        if (/expiring|prior|current/i.test(h) && !/limit|deduct/i.test(h)) { used++; return; }
        const word = k.v.k === 'word', basis = k.v.k === 'basis';
        label = label.replace(/^coverage [A-Z0-9]\b\s*[-\u2013:]?\s*/i, ''); if (l.ocr) label = label.replace(/^o[hfn]{1,2} premises$/i, m => /^on/i.test(m) ? m : 'Off premises');
        if (!label && words(ctx) <= 8) label = ctx;
        if (/^total$/i.test(label) && pg.lines.some(q => q.segs.some(z => /^premiums?$/i.test(z.t)))) label = 'Total premium';
        if (/^minimum$/i.test(label)) return;
        if (/^(on|off)[ -]premises$/i.test(label) && ctx && !/premises/i.test(ctx)) label = ctx + ', ' + label.toLowerCase();
        if (word && !k.own && !/^(included|excluded|not covered|no coverage)$/i.test(clean(l.segs[l.segs.length - 1].t))) return;
        if (basis && !h && !/valuation|basis|settlement/i.test(label) && !k.own) return;
        if (!label || words(label) > 11 || (basis && /\b(value|amount|date)$/i.test(label))) return;
        if (/^(limits?|limit of insurance|amount|sublimit|deductible|per occurrence|aggregate)$/i.test(label) && ctx && conceptOf(ctx)) label = ctx + ' ' + label;
        const ls = /exclu/i.test(label) ? '' : sectionOf(label); let type = typeOf(label, h, k.v, ctx); if (dedPart && type === 'limit' && !/limit/i.test(h)) type = 'ded';
        /* a list of deductibles: the word is only on the first line */
        if (type === 'ded' && !h) dedY = l.y; else if (type === 'limit' && dedY > 0 && dedY - l.y < 22 && dedY > l.y && /^per (occurrence|claim|loss)/i.test(nxt)) { type = 'ded'; label += ' deductible'; dedY = l.y; }
        if (k.v.k === 'money' && !k.v.dollar && !conceptOf(label) && !ls) return;
        let con = conceptOf(label);
        if (type === 'prem') { const rest = slug(label).replace(/\b(quoted?|due|package|provisional|part|auto|automobile|business|umbrella|excess|workers|compensation|cyber|crime|inland|marine|professional|employment|practices|this|coverage)\b/g, '').trim(); con = /terroris|tria/i.test(label) ? 'tria' : /tax|fee|surcharge/i.test(label) ? '' : rest ? '' : 'premium'; }
        const sect = type === 'prem' ? (/total|estimated annual|policy premium|provisional/i.test(label) && !/this coverage part/i.test(label) && !ls && con === 'premium' ? 'ALL' : ls || sec) : (ls || sec);
        used++;
        if (type === 'ded' && (/^(occ|agg)$/.test(con) || (!con && !slug(label)))) con = 'std';
        if (type === 'val' && !con && !before) return;
        if (word && /additional insured|address shown/i.test(label)) return;
        add(type, sect, con, label, k.v, l);
      });
      if (!used && vals.flat().some(v => v.dollar)) loose.push(ev(l));
    }
    readSentences(pg, fl);
  }

  function readSentences(pg, fl) {
    /* join wrapped lines, then look for "the most we will pay for X is $Y" style wording */
    let buf = '', map = [];
    const S = [];
    const title = (fl.slice(0, 9).map(l => l.t).find(t => conceptOf(t) && words(t) < 12)) || '';
    for (const l of fl) { map.push([buf.length, l]); buf += l.t + ' '; if (/[.:;]$/.test(l.t)) { S.push([buf, map]); buf = ''; map = []; } }
    if (buf) S.push([buf, map]);
    const sc = sectionOf(fl.map(l => l.t).join(' ').slice(0, 900).replace(/exclusion[^.]{0,80}/ig, '')) || sec;
    for (const [txt, mp] of S) {
      if (!PROSE.test(txt) && !/sub-?limit|limited to|not exceed|deductible (of|is|applies)/i.test(txt)) continue;
      const vs = valuesIn(txt).filter(v => v.dollar || v.k === 'pct');
      if (!vs.length) continue;
      const at = v => { let L = mp[0][1]; for (const [o, l] of mp) if (o <= v.a) L = l; return L; };
      const trig = kind === 'form' ? /most we will pay for/i.test(txt) : /most we will pay|sub-?limit|limited to|not exceed|limit of insurance|deductible/i.test(txt);
      const con = conceptOf(txt.slice(0, vs[0].a).split(/most we will pay|sub-?limit/i).pop()) || conceptOf(txt) || conceptOf(title);
      if (trig && con && PERIL.has(con)) {
        const ded = /deductible/i.test(txt) && !/most we will pay|sub-?limit/i.test(txt);
        const l = at(vs[0]), sv = loc; loc = loc && loc.length ? loc : '';
        if (vs[0].k === 'pct' && !ded) { loc = sv; continue; }
        add(ded ? 'ded' : 'limit', sc, con, CNAME[con], vs[0], l, 'sentence'); loc = sv;
      } else vs.filter(v => v.dollar).forEach(v => loose.push(ev(at(v))));
    }
  }
  function putForm(code, ed, title, l) {
    title = title.replace(/^[\s\-\u2013:]+/, '');
    if (/\$/.test(title) || /^\(?(page|copyright|©|includes|issued? date)/i.test(title)) title = '';
    const f = forms[code] || (forms[code] = { code, ed, title: '', ev: ev(l), n: 0 });
    f.n++;
    if (!f.ed && ed) f.ed = ed;
    if (title.length > f.title.length && title.length < 140 && !f.title) { f.title = title; f.ev = ev(l); }
  }
  function readMeta(l, nx, fl, at) {
    const t = l.t;
    const C = /^(?:company providing coverage|insuring company|insurance company|insurer|carrier|issuing company|issued by|underwritten by)\s*:\s*(.*)$/i.exec(l.segs[0].t);
    if (C && !meta._c) { const v = clean((C[1] || (nx && nx.segs[0].t) || '').replace(/[\d.\-() ]{10,}$/, '')); if (/[a-z]{3}/i.test(v) && words(v) < 10) { meta.carrier = { v, ev: ev(C[1] || !nx ? l : nx) }; meta._c = 1; } }
    if (/named insured/i.test(t) && !PROSE.test(t) && words(t) < 18) {
      const RE = /(?:first )?named insured(?:\s*(?:and|&|\/)\s*(?:mailing )?address)?\s*:?/i, si = l.segs.findIndex(s => RE.test(s.t)), sg = l.segs[si], m = sg && RE.exec(sg.t);
      if (m) {
        /* a name starts with a capital letter and is not a reference number */
        const name = t => /^(?!page\b)[A-Z0-9"]/.test(t) && /[A-Za-z]{3}/.test(t) && !/^[A-Z]{1,2}-?\d|^[\d\s-]+$|\b\d{3,}-[A-Z]/.test(t);
        let v = clean(sg.t.slice(m.index + m[0].length)), L = l; const n2 = l.segs[si + 1];
        if (!v && n2 && !/number|policy|reference|producer|agen(t|cy)|broker|insurer|carrier|address|period|date/i.test(n2.t) && name(n2.t)) v = clean(n2.t);
        if (l.ocr && !v) { for (let k = at + 1; k <= at + 5 && fl[k] && !v; k++) { const c = fl[k].segs.find(z => Math.abs(z.x - sg.x) < 25 && name(clean(z.t)) && !/^(policy|the|\d+ )/i.test(z.t)); if (c) { v = clean(c.t); L = fl[k]; const c2 = fl[k + 1]?.segs.find(z => Math.abs(z.x - c.x) < 6); if (c2 && /^[A-Z][A-Za-z &.,']+$/.test(c2.t)) v += ' ' + clean(c2.t); } } }
        else if (!v && nx) { v = clean(nx.segs.slice().sort((a, b) => Math.abs(a.x - sg.x) - Math.abs(b.x - sg.x))[0].t); L = nx;
          /* a long name can run onto the next lines; stop at the street address */
          const x = nx.segs.slice().sort((a, b) => Math.abs(a.x - sg.x) - Math.abs(b.x - sg.x))[0].x;
          for (let k = at + 2; k < at + 4 && fl[k]; k++) { const c = fl[k].segs.find(s => Math.abs(s.x - x) < 4); if (!c || /^(\d|p\.?\s?o\.? box|c\/o|and as per|dba|attn)/i.test(c.t) || /\b[A-Z]{2}\s+\d{5}/.test(c.t) || /:/.test(c.t)) break; v += ' ' + clean(c.t); } }
        v = clean(v.split(/policy (no|num|period)/i)[0]);
        if (/[a-z]{2}/i.test(v) && words(v) < 14 && !/^(schedule|is|means|and|endorsement)\b/i.test(v) && (!meta.insured || (v.length > meta.insured.v.length && v.toLowerCase().startsWith(meta.insured.v.toLowerCase())))) meta.insured = { v, ev: ev(L) };
      }
    }
    if (!meta.number) { const m = /policy\s*(?:no\.?|number|#)\s*:?\s*([A-Z0-9][A-Z0-9\- ]{4,20}[A-Z0-9])/i.exec(t); if (m && /\d/.test(m[1])) meta.number = { v: clean(m[1].split(/\s{2,}/)[0]), ev: ev(l) };
      else { const sg = l.segs.find(s => /^policy\s*(no\.?|number|#)\s*:?$/i.test(s.t)), b = sg && nx && nx.segs.slice().sort((a, b) => Math.abs(a.x - sg.x) - Math.abs(b.x - sg.x))[0]; if (b && Math.abs(b.x - sg.x) < 40 && /^[A-Z0-9][A-Z0-9\- ]{4,22}$/i.test(b.t) && /\d{3}/.test(b.t)) meta.number = { v: clean(b.t), ev: ev(nx) }; } }
    if (!meta.period) { const d = datesIn(t); if (d.length >= 2 && (/period|term|effective|from|\bto\b/i.test(t))) meta.period = { v: d[0] + ' to ' + d[1], from: d[0], to: d[1], ev: ev(l) }; }
    if (!meta.period && nx) { const d = datesIn(nx.t); if (d.length === 2 && /effective|from/i.test(t) && /expir|\bto\b/i.test(t)) meta.period = { v: d[0] + ' to ' + d[1], from: d[0], to: d[1], ev: ev(nx) }; }
    if (!meta.period && nx && /from/i.test(t) && /\bto\b/i.test(t)) { const a = datesIn(t), b = datesIn(nx.t); if (a.length === 1 && b.length === 1) { const [f, u] = [a[0], b[0]].sort(); meta.period = { v: f + ' to ' + u, from: f, to: u, ev: ev(l) }; } }
    if (!meta.period) { const d = datesIn(t); if (d.length === 1 && !/retro/i.test(t)) { if (/^(policy )?(effective|inception|from)\b/i.test(t)) meta._a = [d[0], l]; else if (meta._a && /^(policy )?(expir|to\b)/i.test(t)) meta.period = { v: meta._a[0] + ' to ' + d[0], from: meta._a[0], to: d[0], ev: ev(l) }; } }
    if (!meta.retro && /retro(active)? date/i.test(t)) { const d = datesIn(t); if (d.length) meta.retro = { v: d[0], ev: ev(l) }; }
    if (!meta.carrier) { const m = !/agen(cy|t)\b|broker|producer/i.test(t) && /((?:[A-Z][A-Za-z&.'-]*\s+){1,6}?(?:[A-Z][a-z]+\s+)*?(?:Insurance|Indemnity|Assurance|Casualty|Mutual|Surety|Underwriters)(?:\s+(?:&|and|of|[A-Z][A-Za-z&.'-]*))*?\s+(?:Company|Co\.|Corporation|Corp\.?|Inc\.?|Group|Exchange|LLC))(?![a-z])/.exec(t); if (m && !/other insurance/i.test(t)) meta.carrier = { v: clean(m[1]), ev: ev(l) }; }
  }

  /* one entry per term; if the document states two figures, the tighter one counts and both are kept */
  const by = {};
  for (const x of terms) (by[x.key] = by[x.key] || []).push(x);
  const eff = {};
  for (const k in by) {
    const a = by[k], nums = a.filter(x => typeof x.num === 'number');
    let pick = a[0];
    if (nums.length > 1) pick = nums.reduce((p, c) => (a[0].type === 'ded' || a[0].type === 'coins' ? c.num > p.num : a[0].type === 'limit' ? c.num < p.num : false) ? c : p);
    else if (nums.length === 1) pick = nums[0];
    const other = a.find(x => typeof x.num === 'number' && typeof pick.num === 'number' && x.num !== pick.num && x.type !== 'prem');
    eff[k] = { ...pick, other };
  }
  const seen = new Set();
  delete meta._a; delete meta._c;
  return { role, meta, terms: eff, forms, locs, titles, wording: collect(pages, flow, kinds), scanned: pages.filter(p => p.ocr).map(p => p.n), loose: loose.filter(x => { const k = x.p + x.t; if (seen.has(k)) return false; seen.add(k); return true; }),
    pages: pages.length, blank: pages.filter(p => p.lines.reduce((a, l) => a + l.t.length, 0) < 25).map(p => p.n) };
}

/* ---------- 5. Compare ---------- */
const DN = { quote: 'quote', issued: 'issued policy', expiring: 'expiring policy' };
function termName(x) {
  if (!x) return '';
  if (/^E:/.test(x.loc)) { const T = x.loc.slice(2); return (T === T.toUpperCase() ? T[0] + T.slice(1).toLowerCase() : T) + ': ' + (x.type === 'ded' ? 'deductible' : CNAME[x.con] || x.label.toLowerCase()); }
  const s = SNAME[x.s] ? SNAME[x.s] : '', L = x.loc ? ` (${x.loc.replace(/L(\d+)/, 'location $1').replace(/B(\d+)/, ', building $1')})` : '';
  const c = CNAME[x.con] || (x.con === 'std' ? '' : x.con === 'premium' ? '' : x.label.toLowerCase());
  const bare = x.s === 'PROP' && /^(bldg|bpp|bi|tib|blanket)$/.test(x.con);
  const ty = { ded: /retention|\bSIR\b|self.insured/i.test(x.label) ? 'retention' : 'deductible', prem: 'premium', coins: 'coinsurance', val: 'valuation', limit: 'limit', expo: '' }[x.type];
  if (x.type === 'prem' && x.s === 'ALL') return 'Total premium';
  let n = [c, new RegExp('\\b' + (ty || 'zzz') + '\\b').test(c) || /aggregate|occurrence|accident|disease|single limit|wrongful act/.test(c) ? '' : ty].filter(Boolean).join(' ');
  if (!n) n = ty || x.label;
  return (s && !bare ? s + ' ' + n : n[0].toUpperCase() + n.slice(1)) + L;
}
const low = n => n[0].toLowerCase() + n.slice(1);
const same = (a, b) => a.num === b.num;
const show = x => typeof x.num === 'string' ? x.num : x.k === 'money' ? '$' + x.num.toLocaleString('en-US', { maximumFractionDigits: 2 }) : x.k === 'pct' ? x.num + '%' : x.raw;
const cmpNum = (a, b) => typeof a.num === 'number' && typeof b.num === 'number' && a.k === b.k;
function worse(type, now, was) {
  if (now.num === 'Not covered' && was.num !== 'Not covered') return true;
  if (type === 'val') return was.num !== 'Actual cash value' && now.num === 'Actual cash value';
  if (!cmpNum(now, was)) return null;
  if (type === 'limit') return now.num < was.num;
  if (type === 'ded' || type === 'coins') return now.num > was.num;
  return null;
}
function find(doc, x) {
  if (!doc) return null;
  if (doc.terms[x.key]) return doc.terms[x.key];
  const c = Object.values(doc.terms).filter(y => y.type === x.type && y.con === x.con && (!y.s || !x.s || y.s === x.s) && (y.loc === x.loc || (!y.loc || !x.loc) && !(/^E:/.test(y.loc + x.loc) && !PERIL.has(x.con))));
  if (c.length === 1) return c[0];
  if (x.known || x.con === 'std') return null;
  const tk = new Set(x.con.split(' ')); let best = null, bs = 0;
  for (const y of Object.values(doc.terms)) {
    if (y.type !== x.type || /^E:/.test(y.loc + x.loc) || y.known || y.con === 'std' || (y.s && x.s && y.s !== x.s)) continue;
    const u = y.con.split(' '), scan = x.ev.ocr || y.ev.ocr, inter = u.filter(w => tk.has(w) || (scan && [...tk].some(z => near(w, z)))).length, sc = inter / (tk.size + u.length - inter);
    if (sc > bs) { bs = sc; best = y; }
  }
  return bs >= 0.6 ? best : null;
}
const normName = s => s.toLowerCase().replace(/[.,'"]/g, '').replace(/\s+(&|and)\s+/g, ' and ').replace(/\bincorporated\b/, 'inc').replace(/\bcompany\b/, 'co').replace(/\s+/g, ' ').trim();
const nice = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); return m ? `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m[2] - 1]} ${+m[3]}, ${m[1]}` : d; };

function compare(docs) {
  const Q = docs.quote, I = docs.issued, E = docs.expiring, F = [], T = [];
  const push = f => { f.id = (f.cat + ':' + f.key).toLowerCase().replace(/[^a-z0-9]+/g, '-'); F.push(f); };
  const side = (d, x, v) => x ? { doc: d, v: v || show(x), ev: x.ev } : null;

  /* policy details */
  const mi = I.meta, ref = Q && Q.meta.insured ? ['quote', Q.meta.insured] : E && E.meta.insured ? ['expiring', E.meta.insured] : null;
  if (mi.insured && ref && normName(mi.insured.v) !== normName(ref[1].v))
    push({ cat: 'Policy details', key: 'insured', sev: 'resolve', title: 'The named insured does not match the ' + DN[ref[0]], was: { doc: ref[0], v: ref[1].v, ev: ref[1].ev }, now: { doc: 'issued', v: mi.insured.v, ev: mi.insured.ev }, why: 'A missing entity type or a different name can put the wrong legal entity on the policy.', ask: 'Please correct the named insured to match the application, or confirm the name shown is the full legal name.' });
  /* a scan can lose the end of a long name */
  const nameF = F[F.length - 1];
  if (nameF?.key === 'insured' && (nameF.was.ev.ocr || nameF.now.ev.ocr)) { const [a, b] = [normName(nameF.was.v), normName(nameF.now.v)]; const w = (x, y) => x.split(' ').every(t => y.split(' ').some(z => near(t, z))); if (w(a, b) || w(b, a)) Object.assign(nameF, { sev: 'confirm', title: 'Check the named insured, which was not read in full', why: 'One of the pages is a scan and part of the name may be missing from what was read. Compare the two pages by eye.' }); }
  if (mi.period && Q && Q.meta.period && (mi.period.from !== Q.meta.period.from || mi.period.to !== Q.meta.period.to))
    push({ cat: 'Policy details', key: 'period', sev: 'resolve', title: 'The policy period is different from the quote', was: { doc: 'quote', v: nice(Q.meta.period.from) + ' to ' + nice(Q.meta.period.to), ev: Q.meta.period.ev }, now: { doc: 'issued', v: nice(mi.period.from) + ' to ' + nice(mi.period.to), ev: mi.period.ev }, why: 'Dates that do not match what was bound can leave days with no cover.', ask: 'Please confirm the policy period and correct the declarations if needed.' });
  if (mi.period && E && E.meta.period && mi.period.from !== E.meta.period.to)
    push({ cat: 'Policy details', key: 'gap', sev: mi.period.from > E.meta.period.to ? 'resolve' : 'confirm', title: mi.period.from > E.meta.period.to ? 'There is a gap between the expiring policy and this one' : 'This policy starts before the expiring one ends', was: { doc: 'expiring', v: 'Ends ' + nice(E.meta.period.to), ev: E.meta.period.ev }, now: { doc: 'issued', v: 'Starts ' + nice(mi.period.from), ev: mi.period.ev }, why: mi.period.from > E.meta.period.to ? 'A loss between the two dates may not be covered by either policy.' : 'Overlapping policies can lead to a dispute over which one pays.', ask: 'Please confirm the effective date.' });
  if (mi.retro || (E && E.meta.retro)) { const r = (Q && Q.meta.retro && ['quote', Q.meta.retro]) || (E && E.meta.retro && ['expiring', E.meta.retro]);
    if (r && (!mi.retro || mi.retro.v !== r[1].v)) push({ cat: 'Policy details', key: 'retro', sev: 'resolve', title: mi.retro ? 'The retroactive date has changed' : 'The retroactive date is missing from the issued policy', was: { doc: r[0], v: nice(r[1].v), ev: r[1].ev }, now: mi.retro ? { doc: 'issued', v: nice(mi.retro.v), ev: mi.retro.ev } : { doc: 'issued', v: 'Not found' }, why: 'A later retroactive date removes cover for earlier work.', ask: 'Please confirm the retroactive date and restore the earlier one if it was moved in error.' }); }
  for (const src of [['quote', Q], ['expiring', E]]) if (src[1] && src[1].locs.length && I.locs.length) {
    const no = l => (/\d+/.exec(l.t) || [''])[0], zip = l => (/\b[A-Z]{2}\s+(\d{5})/.exec(l.t) || /\b(\d{5})\b/.exec(l.t.slice(4)) || ['', ''])[1], street = l => l.t.split(',')[0].replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(w => w.length > 3)[0] || '';
    /* in a scan one digit can be misread, so the street name or postcode may stand in for the other */
    const match = (a, b) => no(a) === no(b) && zip(a) === zip(b) || ((a.ev.ocr || b.ev.ocr) && (no(a) === no(b) && near(street(a).toLowerCase(), street(b).toLowerCase()) || a.id === b.id && zip(a) === zip(b)));
    const gone = src[1].locs.filter((l, n, all) => !I.locs.some(m => match(m, l)) && all.findIndex(m => no(m) + zip(m) === no(l) + zip(l)) === n && !F.some(f => f.cat === 'Locations' && f.list?.includes(no(l) + zip(l))));
    if (gone.length) push({ cat: 'Locations', key: 'loc' + no(gone[0]) + zip(gone[0]), list: gone.map(l => no(l) + zip(l)), sev: src[0] === 'quote' ? 'resolve' : 'confirm', title: gone.length === 1 ? `A location on the ${DN[src[0]]} is not on the issued policy` : `${gone.length} locations on the ${DN[src[0]]} are not on the issued policy`, was: { doc: src[0], v: gone.map(l => l.t).join('; '), ev: gone[0].ev }, now: { doc: 'issued', v: 'Not found' }, why: 'Property at a location that is not listed may not be covered.', ask: gone.length === 1 ? 'Please add this location, or confirm it was removed on purpose.' : 'Please add these locations, or confirm they were removed on purpose.' });
  }

  /* limits, deductibles, valuation, coinsurance, premium */
  const done = new Set(), all = [];
  for (const d of [I, Q, E]) if (d) for (const x of Object.values(d.terms)) all.push([d, x]);
  for (const [d, x0] of all) {
    const i = d === I ? x0 : find(I, x0), q = d === Q ? x0 : find(Q, i || x0), e = d === E ? x0 : find(E, i || q || x0);
    const id = (i || q || e).key; if (done.has(id) || [i, q, e].some(z => z && done.has(z.role + z.key))) continue;
    done.add(id); [[I, i], [Q, q], [E, e]].forEach(([D, z]) => { if (z) { z.role = D.role; done.add(D.role + z.key); } });
    const x = i || q || e, n = termName(x), ty = x.type;
    const row = { name: n, type: ty, s: x.s, quote: side('quote', q), issued: side('issued', i), expiring: side('expiring', e), st: 'same' };
    T.push(row);
    const cat = { limit: 'Limits', ded: 'Deductibles', prem: 'Premium', coins: 'Coinsurance', val: 'Valuation', expo: 'Exposure' }[ty];
    const base = { cat, key: x.key, short: (CNAME[x.con] || (x.con === 'std' ? '' : x.label.toLowerCase()) || (SNAME[x.s] || '').toLowerCase()) + (x.loc ? ' at ' + x.loc.replace(/L(\d+)/, 'location $1').replace(/B(\d+)/, ' building $1') : '') };
    if (i && i.other && ty === 'limit' && !(q && q.num === i.num)) {
      row.st = 'resolve';
      push({ ...base, sev: 'resolve', title: `${n} is shown as ${show(i.other)} and ${show(i)} in the same policy`, was: q ? side('quote', q) : { doc: 'issued', v: show(i.other), ev: i.other.ev }, now: side('issued', i), also: { doc: 'issued', v: show(i.other), ev: i.other.ev }, why: `Page ${i.other.ev.p} says ${show(i.other)}, but page ${i.ev.p} says ${show(i)}. The lower figure may be the one that applies.`, ask: `Please confirm which ${low(n)} applies and correct the policy so both pages agree.` }); continue;
    }
    if (i && q && !same(i, q)) {
      const w = worse(ty, i, q);
      if (ty === 'prem') { row.st = 'confirm'; const df = i.num - q.num; push({ ...base, sev: 'confirm', title: `${n} is ${df > 0 ? 'higher' : 'lower'} than quoted by $${Math.abs(df).toLocaleString('en-US')}`, was: side('quote', q), now: side('issued', i), why: 'Taxes and fees can explain a small difference. Check what the client agreed to pay.', ask: 'Please explain the premium difference.' }); }
      else if (w) { row.st = 'resolve'; push({ ...base, sev: 'resolve', title: ty === 'val' ? `${n} changed to actual cash value` : i.num === 'Not covered' ? `${n} was quoted, but the policy excludes it` : `${n} is ${ty === 'limit' ? 'lower' : 'higher'} than quoted`, was: side('quote', q), now: side('issued', i), why: ty === 'val' ? 'Actual cash value deducts depreciation, so the client could be paid much less after a loss.' : ty === 'limit' ? 'The policy pays less than the client was offered.' : ty === 'ded' ? 'The client would pay more of each loss than was quoted.' : 'A higher coinsurance requirement raises the risk of a penalty if the property is under-insured.', ask: `Please correct the ${low(n)} to ${side('quote', q).v} as quoted, or explain the change.` }); }
      else { row.st = 'confirm'; push({ ...base, sev: 'confirm', title: `${n} is different from the quote`, was: side('quote', q), now: side('issued', i), why: w === false ? 'The issued figure looks better for the client, but it is not what was quoted, so the carrier may correct it later.' : 'The two documents do not say the same thing.', ask: `Please confirm the ${low(n)} shown on the policy is intended.` }); }
      continue;
    }
    if (i && e && !same(i, e)) {
      const w = worse(ty, i, e);
      if (ty === 'prem' && (i.ev.unsure || e.ev.unsure)) { row.st = 'confirm'; if (x.s === 'ALL' || !x.s) push({ ...base, sev: 'confirm', title: `${n} was hard to read in the scan`, was: side('expiring', e), now: side('issued', i), why: 'The change cannot be worked out from a doubtful figure.', ask: '' }); }
      else if (ty === 'prem') { row.st = 'file'; if (x.s === 'ALL' || !x.s) push({ ...base, sev: 'file', title: `${n} changed from last year by ${(100 * (i.num / e.num - 1)).toFixed(1)}%`, was: side('expiring', e), now: side('issued', i), why: q ? 'The issued premium matches the quote.' : 'No quoted premium was found to check this against.', ask: '' }); }
      else if (w) { row.st = 'confirm'; push({ ...base, sev: q ? 'confirm' : 'resolve', title: ty === 'val' ? `${n} was replacement cost last year` : `${n} is ${ty === 'limit' ? 'lower' : 'higher'} than last year`, was: side('expiring', e), now: side('issued', i), why: q ? 'It matches the quote, so it was probably agreed. Check that the client knows.' : 'The quote does not mention this change.', ask: `Please confirm the change to the ${low(n)} was intended.`, client: true }); if (!q) row.st = 'resolve'; }
      else row.st = 'better';
      continue;
    }
    /* the line is there, but the scan is too poor to read the amount */
    const dim = !i && I.loose.find(l => l.unread && conceptOf(clean(l.t.split('$')[0]).replace(/^coverage [A-Z0-9]\b\s*[-:]?\s*/i, '')) === x.con && x.con);
    if (dim && ty === 'limit') { row.st = 'confirm'; const o = q || e; push({ ...base, sev: 'confirm', title: `${n} could not be read in the scan`, was: side(q ? 'quote' : 'expiring', o), now: { doc: 'issued', v: 'Not readable', ev: dim }, why: 'The line is on the page, but the scan is too faint or blurred to read the amount. Check it by eye.', ask: `Please confirm the ${low(n)}, or send a clearer copy of page ${dim.p}.` }); continue; }
    if (!i && q) { if (ty === 'expo') { row.st = 'file'; continue; } row.st = ty === 'prem' ? 'confirm' : 'resolve'; push({ ...base, sev: ty === 'prem' ? 'confirm' : 'resolve', title: `${n} was quoted but not found in the policy`, was: side('quote', q), now: { doc: 'issued', v: 'Not found' }, why: 'It may be missing, or worded in a way this check could not read. Look for it before you ask the carrier.', ask: `Please show where the policy provides the ${low(n)} of ${side('quote', q).v}, or add it.` }); continue; }
    if (!i && e) { if (ty === 'prem' || ty === 'expo') { row.st = 'file'; continue; } row.st = 'confirm'; push({ ...base, sev: 'confirm', title: `${n} was on last year's policy but not found in this one`, was: side('expiring', e), now: { doc: 'issued', v: 'Not found' }, why: Q ? 'The quote does not list it either, so the client may not know it has gone.' : 'It may be missing, or worded in a way this check could not read.', ask: `Please confirm whether the ${low(n)} was removed.`, client: true }); continue; }
    if (i && !q && !e) {
      row.st = 'new';
      if ((ty === 'limit' && i.how === 'sentence') || ty === 'ded') { row.st = 'confirm'; push({ ...base, sev: 'confirm', title: `${n} appears only in the issued policy`, was: { doc: Q ? 'quote' : 'expiring', v: 'Not found' }, now: side('issued', i), why: 'Nothing in the other documents mentions it.', ask: `Please confirm the ${low(n)} of ${show(i)} was intended.` }); }
    }
  }

  /* forms and endorsements */
  const FT = [], codes = new Set([I, Q, E].filter(Boolean).flatMap(d => Object.keys(d.forms)));
  const qf = Q && Object.keys(Q.forms).length >= 2, ef = E && Object.keys(E.forms).length >= 2;
  for (const c of [...codes].sort()) {
    const i = I.forms[c], q = qf ? Q.forms[c] : null, e = ef ? E.forms[c] : null;
    const title = (i && i.title) || (q && q.title) || (e && e.title) || (FORMS[c] || [])[1] || '', kind = formKind(c, title);
    const sd = (d, f) => f ? { doc: d, v: (f.code + (/^\./.test(f.ed || '') ? '' : ' ') + (f.ed || '')).trim(), ev: f.ev } : null, nm = title ? `${c} (${title})` : c;
    const row = { name: c, title, kind, quote: sd('quote', Q && Q.forms[c]), issued: sd('issued', i), expiring: sd('expiring', E && E.forms[c]), st: 'same' }; FT.push(row);
    const base = { cat: 'Forms', key: c };
    if (i && !q && (qf || ef)) {
      if (e) { if (qf && kind === 'x') { row.st = 'file'; } else row.st = 'file'; if ((e.ed && i.ed || /^\./.test((e.ed || '') + (i.ed || ''))) && (e.ed || '') !== (i.ed || '')) edition(e, i, 'expiring'); continue; }
      if (kind === 'x') { row.st = 'resolve'; push({ ...base, sev: 'resolve', title: 'New exclusion or limitation: ' + nm, was: { doc: qf ? 'quote' : 'expiring', v: qf && ef ? 'Not in the quote or last year\u2019s policy' : 'Not listed' }, now: sd('issued', i), why: 'It takes away cover that the client was not told about.', ask: `Please remove ${c}, or explain why it was added after the quote.` }); }
      else { row.st = kind === 'g' ? 'better' : 'file'; if (kind !== 'g') push({ ...base, sev: 'file', title: 'New form: ' + nm, was: { doc: qf ? 'quote' : 'expiring', v: 'Not listed' }, now: sd('issued', i), why: 'The title does not say whether it adds or removes cover, so read the wording.', ask: '' }); }
      continue;
    }
    if (i && q) {
      if ((i.ed && q.ed || /^\./.test((i.ed || '') + (q.ed || ''))) && (i.ed || '') !== (q.ed || '')) { edition(q, i, 'quote'); continue; }
      if (ef && !e && kind === 'x') { row.st = 'confirm'; push({ ...base, sev: 'confirm', title: 'Exclusion added this year: ' + nm, was: { doc: 'expiring', v: 'Not listed' }, now: sd('issued', i), why: 'The quote listed it, so it was disclosed to you. Check that the client was told.', ask: '', client: true }); continue; }
      if (e && e.ed && i.ed && e.ed !== i.ed) { edition(e, i, 'expiring'); continue; }
      continue;
    }
    if (!i && q) { row.st = kind === 'x' ? 'better' : 'resolve'; if (kind !== 'x') push({ ...base, sev: 'resolve', title: `Quoted form is missing: ${nm}`, was: sd('quote', q), now: { doc: 'issued', v: 'Not found' }, why: kind === 'g' ? 'This form gives cover, or protection to others, that the client was promised.' : 'The quote lists this form as part of the policy.', ask: `Please add ${sd('quote', q).v} as quoted.` }); continue; }
    if (!i && e) { if (kind === 'x') { row.st = 'better'; continue; } row.st = 'confirm'; push({ ...base, sev: 'confirm', title: `On last year's policy but not this one: ${nm}`, was: sd('expiring', e), now: { doc: 'issued', v: 'Not found' }, why: kind === 'g' ? 'It gave the client cover, or gave protection to others, last year.' : 'It may have been replaced by another form.', ask: `Please confirm whether ${c} was dropped on purpose.`, client: true }); }
    function edition(o, n, from) { row.st = 'confirm'; push({ ...base, sev: 'confirm', title: `Different edition of ${nm}`, was: sd(from, o), now: sd('issued', n), why: `The form number is the same, but the edition moved from ${o.ed || 'the first version'} to ${n.ed || 'the first version'}. The wording can differ between editions.`, ask: `Please confirm edition ${n.ed || 'shown'} is intended and point out any change in cover.` }); }
  }

  /* one form gone and another with the same title: the insurer replaced it */
  const tk = t => t.toLowerCase().replace(/[^a-z ]/g, '').trim();
  for (let a = F.length - 1; a >= 0; a--) {
    const o = F[a]; if (o?.cat !== 'Forms' || o.now.v !== 'Not found') continue;
    const ot = tk((FT.find(x => x.name === o.key) || {}).title || ''), n = ot && F.find(g => g.cat === 'Forms' && /^(New |Exclusion added)/.test(g.title) && tk((FT.find(x => x.name === g.key) || {}).title || '') === ot);
    if (!n) continue;
    const T = FT.find(x => x.name === n.key).title;
    Object.assign(n, { title: `${o.key} was replaced by ${n.key} (${T})`, sev: o.sev === 'resolve' || n.sev === 'resolve' ? 'resolve' : 'confirm', was: o.was, why: 'The title is the same but the form number is not, so the wording is probably different.' + (o.was.ev?.ocr || n.now.ev?.ocr ? ' One number was read from a scan, so check it against the page.' : ''), ask: `Please confirm ${n.key} is meant to replace ${o.key}, and explain what changed.`, client: o.client });
    F.splice(a, 1);
  }

  /* endorsement titles with no form number */
  const key = t => t.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(the|and|or|of|endorsement|for|to|a)\b/g, ' ').split(/\s+/).filter(Boolean), like = (a, b) => { const A = key(a), B = new Set(key(b)); return A.length && A.filter(w => B.has(w)).length / A.length >= 0.75; };
  for (const t of I.titles) {
    if (Object.values(I.forms).some(f => like(t.t, f.title || (FORMS[f.code] || [])[1] || ''))) continue;
    if ([Q, E].filter(Boolean).some(d => d.titles.some(x => like(t.t, x.t)) || Object.values(d.forms).some(f => like(t.t, f.title || '')))) continue;
    if (F.some(f => f.cat === 'Wording' && f.key === t.t)) continue;
    push({ cat: 'Wording', key: t.t, sev: 'confirm', title: `Restriction with no form number: ${t.t}`, was: { doc: Q ? 'quote' : 'expiring', v: 'Not mentioned' }, now: { doc: 'issued', v: t.t, ev: t.ev }, why: 'The title says it takes cover away, and no other document mentions it. Read the page.', ask: `Please confirm why “${t.t}” was added, and remove it if it was not agreed.` });
  }

  /* wording: sentences that changed in the forms both documents contain */
  const quoteOf = t => t.length > 420 ? t.slice(0, 400).replace(/\s+\S*$/, '') + ' \u2026' : t, bit = (t, n = 9) => { const w = t.split(' '); return w.slice(0, n).join(' ') + (w.length > n ? ' \u2026' : ''); };
  const wordingLeft = [], wordingRead = [];
  for (const [ref, R] of [['quote', Q], ['expiring', E]]) {
    if (!R) continue;
    const W = diffWording(I, R); W.unread.forEach(c => { if (!wordingLeft.some(x => x.form === c && x.doc === ref)) wordingLeft.push({ form: c, doc: ref }); });
    if (W.compared) wordingRead.push(ref);
    /* a sentence whose only news is an amount already listed above is not a second point */
    const known = c => [['issued', c.now], [ref, c.was]].some(([d, z]) => z && F.some(f => f.cat !== 'Wording' && [f.now, f.was].some(y => y?.ev && y.doc === d && y.ev.p === z.ev.p && y.ev.y <= z.ev.y + 1 && y.ev.y >= z.ev.yb - 1)) ) && (!c.runs || c.runs.every(g => /^[\d$%. ]*$/.test(g.add + g.del)));
    for (const d of W.different) if (!F.some(f => f.key === 'wd-' + d.form)) push({ cat: 'Wording', key: 'wd-' + d.form, sev: 'confirm', title: `The wording of ${d.form} is mostly different`, was: { doc: ref, v: `Starts on page ${d.was.ev.p}`, ev: d.was.ev }, now: { doc: 'issued', v: `Starts on page ${d.now.ev.p}`, ev: d.now.ev }, why: 'The form number is the same, but few sentences match. Read it in full.', ask: `Please send a summary of what changed in ${d.form}.`, client: ref === 'expiring' });
    const by = {}; for (const c of W.changes) if (!known(c) && !F.some(f => f.wk && f.wk === (c.now || c.was).n)) (by[c.form] ||= []).push(c);
    for (const form in by) {
      const L = by[form].sort((a, b) => (b.tight - a.tight) || (b.kind === 'changed') - (a.kind === 'changed')), row = FT.find(x => x.name.replace(/[\s-]/g, '') === form.replace(/[\s-]/g, '')), nm = form ? (row?.title ? `${form} (${row.title})` : form) : 'the policy wording';
      const src = DN[ref];
      for (const [n, c] of L.slice(0, 8).entries()) {
        const one = c.runs?.length === 1 ? c.runs[0] : null, short = one && (one.add + one.del).split(' ').length <= 12 && !/xdate/.test(one.add + one.del);
        const title = c.kind === 'changed' ? (short ? (one.add && one.del ? `${form || 'Wording'}: \u201c${one.del}\u201d became \u201c${one.add}\u201d` : one.add ? `${form || 'Wording'}: \u201c${one.add}\u201d was added to a sentence` : `${form || 'Wording'}: \u201c${one.del}\u201d was taken out of a sentence`) : `A sentence was reworded in ${nm}`)
          : c.kind === 'added' ? `New sentence in ${nm}: \u201c${bit(c.now.t)}\u201d` : `Sentence missing from ${nm}: \u201c${bit(c.was.t)}\u201d`;
        push({ cat: 'Wording', key: `w-${ref}-${form}-${n}-${(c.now || c.was).n.trim().slice(0, 40)}`, wk: (c.now || c.was).n, sev: 'confirm', title, words: c.runs || null, was: c.was ? { doc: ref, v: quoteOf(c.was.t), ev: c.was.ev, long: 1 } : { doc: ref, v: 'Not there' }, now: c.now ? { doc: 'issued', v: quoteOf(c.now.t), ev: c.now.ev, long: 1 } : { doc: 'issued', v: 'Not there' },
          why: (c.tight && c.kind !== 'removed' ? 'The new words look like they limit cover or add a duty, so read the whole clause.' : c.kind === 'removed' ? `The ${src} has this sentence and the issued policy does not. It may have given cover or taken it away.` : 'The meaning may be the same, but the words are not.') + (c.scan ? ' One of the pages is a scan, so check that this is not a reading error.' : ''),
          ask: `Please confirm the wording change in ${form || 'the policy'}${c.now ? ` on page ${c.now.ev.p}` : ''} is intended, and explain its effect on cover.`, client: ref === 'expiring' });
      }
      if (L.length > 8) push({ cat: 'Wording', key: `w-${ref}-${form}-more`, sev: 'confirm', title: `${L.length - 8} more sentences differ in ${nm}`, was: { doc: ref, v: 'Compare the full form' }, now: { doc: 'issued', v: `First one is on page ${(L[8].now || L[8].was).ev.p}`, ...(L[8].now ? { ev: L[8].now.ev } : {}) }, why: 'So many changes usually mean the insurer now uses a different version of the form. Read it in full.', ask: `Please send a summary of what changed in ${form || 'the policy wording'}.`, client: ref === 'expiring' });
      if (row && row.st === 'same') row.st = 'confirm';
    }
    /* what a new form says, in its own words */
    for (const c in W.says) for (const f of F) if (f.cat === 'Forms' && f.now?.ev && !f.says && f.key.replace(/[\s-]/g, '') === c.replace(/[\s-]/g, '') && /^New |^Exclusion added|was replaced by/.test(f.title)) {
      f.says = W.says[c].slice(0, 3).map(z => ({ t: quoteOf(z.t), ev: z.ev })); f.now.ev = f.says[0].ev;
      if (f.sev === 'file') { f.sev = 'confirm'; f.why = 'The title is neutral, but the wording limits cover or adds a duty.'; f.ask = `Please explain why ${f.key} was added and what it changes.`; const row = FT.find(x => x.name === f.key); if (row) row.st = 'confirm'; }
    }
  }

  for (let k = wordingLeft.length - 1; k >= 0; k--) if ([Q, E].some(d => d?.wording.some(w => w.form === wordingLeft[k].form)) || wordingLeft.findIndex(x => x.form === wordingLeft[k].form) !== k) wordingLeft.splice(k, 1);

  /* if a whole item is missing, its valuation and coinsurance are not separate points */
  for (let k = F.length - 1; k >= 0; k--) { const f = F[k]; if (!/Valuation|Coinsurance/.test(f.cat) || f.now.v !== 'Not found') continue; const [a, , c, d] = f.key.split('|'); if (F.some(g => g.key === [a, 'limit', c, d].join('|') && g.now.v === 'Not found')) F.splice(k, 1); }

  /* the same change on several items becomes one finding; part premiums fold into the total */
  if (F.some(f => f.cat === 'Premium' && /^ALL/.test(f.key))) for (let k = F.length - 1; k >= 0; k--) if (F[k].cat === 'Premium' && !/^ALL/.test(F[k].key)) F.splice(k, 1);
  for (let a = 0; a < F.length; a++) {
    const f = F[a]; if (!/Deductibles|Valuation|Coinsurance/.test(f.cat) || !f.was || !f.now) continue;
    const grp = F.filter((g, b) => b > a && g.cat === f.cat && g.sev === f.sev && g.was && g.now && g.was.v === f.was.v && g.now.v === f.now.v && g.was.doc === f.was.doc && g.key.split('|')[0] === f.key.split('|')[0]);
    if (!grp.length) continue;
    const all = [f, ...grp].map(g => g.short), at = / at (location .*)$/.exec(all[0]), oneLoc = at && all.every(s => s.endsWith(at[0]));
    const nm = (oneLoc ? all.map(s => s.replace(at[0], '')) : all), list = nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] + (oneLoc ? ' at ' + at[1] : '');
    const T = f.cat === 'Coinsurance' ? 'Coinsurance' : f.cat, tail = /than quoted/.test(f.title) ? 'higher than quoted' : /than last year/.test(f.title) ? 'higher than last year' : /actual cash/.test(f.title) ? 'now actual cash value' : 'different';
    f.title = `${T} for ${list} ${f.cat === 'Deductibles' ? 'are' : 'is'} ${tail}`; f.more = grp.map(g => g.now).filter(n => n.ev);
    f.ask = f.was.doc === 'quote' ? `Please correct the ${f.cat.toLowerCase()} for ${list} to ${f.was.v} as quoted, or explain the change.` : `Please confirm the change to the ${f.cat.toLowerCase()} for ${list} was intended.`;
    grp.forEach(g => F.splice(F.indexOf(g), 1));
  }

  for (const f of F) { const bad = [f.was, f.now].filter(z => z?.ev?.unsure).map(z => DN[z.doc]); if (bad.length) { f.unsure = true; f.why += ` The figure in the ${[...new Set(bad)].join(' and the ')} was hard to read in the scan, so check it against the page first.`; } }
  const rank = { resolve: 0, confirm: 1, file: 2 }, cr = ['Policy details', 'Locations', 'Limits', 'Valuation', 'Deductibles', 'Coinsurance', 'Forms', 'Wording', 'Premium', 'Exposure'];
  F.sort((a, b) => rank[a.sev] - rank[b.sev] || cr.indexOf(a.cat) - cr.indexOf(b.cat));
  const so = ['GL', 'PROP', 'AUTO', 'WC', 'UMB'], ix = s => { const i = so.indexOf(s); return i < 0 ? 9 : i; };
  T.sort((a, b) => (a.type === 'prem') - (b.type === 'prem') || ix(a.s) - ix(b.s));
  return { meta: { insured: mi.insured ? mi.insured.v : ref ? ref[1].v : 'Unnamed account', carrier: (mi.carrier || (Q && Q.meta.carrier) || {}).v || '', number: (mi.number || {}).v || '', period: mi.period ? nice(mi.period.from) + ' to ' + nice(mi.period.to) : '' },
    findings: F, terms: T, forms: FT, loose: I.loose, blank: [I, Q, E].filter(Boolean).filter(d => d.blank.length).map(d => ({ doc: d.role, pages: d.blank })), hasForms: { quote: !!qf, expiring: !!ef }, wordingRead, wordingLeft, scanned: [I, Q, E].filter(Boolean).filter(d => d.scanned?.length).map(d => ({ doc: d.role, pages: d.scanned })),
    counts: { same: T.filter(t => t.st === 'same').length + FT.filter(t => t.st === 'same').length } };
}

export { readPage, readDoc, compare, flow, valuesIn, DN, nice };
