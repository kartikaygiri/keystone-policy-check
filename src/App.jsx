import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { FileInput } from '@astryxdesign/core/FileInput';
import { Banner } from '@astryxdesign/core/Banner';
import { compare } from './engine.js';
import { ACCOUNTS } from './sample.js';
import { readPdf } from './pdf.js';
import { ROLES } from './words.js';
import Spot from './Spot.jsx';
import Results, { Everything, Send } from './Results.jsx';

const KEY = 'keystone.v1', REPO = 'https://github.com/kartikaygiri/keystone-policy-check', ME = 'https://www.linkedin.com/in/kartikay-giri-144663262';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } },
};
const EMPTY = { files: {}, docs: {}, res: null, act: {}, edited: {}, sel: null, side: 'now', filt: 'open', tab: 'carrier', by: '', isSample: false, account: 'cabinet', at: '' };
const go = id => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));

export default function App() {
  const [s, setS] = useState(EMPTY), [busy, setBusy] = useState(''), [msg, setMsg] = useState(null), [recent, setRecent] = useState([]), [openRecent, setOpenRecent] = useState(false);
  const [wide, setWide] = useState(() => matchMedia('(min-width: 901px)').matches), job = useRef(0);
  const set = useCallback(p => setS(o => ({ ...o, ...p })), []);

  const run = useCallback(async (files, account = '') => {
    if (!files.issued) return setMsg({ bad: 1, t: 'Add the issued policy first. Everything is checked against it.' });
    if (!files.quote && !files.expiring) return setMsg({ bad: 1, t: 'Add the quote or last year\u2019s policy as well, so there is something to compare with.' });
    const my = ++job.current, isSample = !!account; setMsg(null); setBusy('Reading');
    try {
      const docs = {};
      for (const [r] of ROLES) if (files[r]) docs[r] = await readPdf(files[r], r, t => my === job.current && setBusy(t));
      if (my !== job.current) return;
      const res = compare(Object.fromEntries(Object.entries(docs).map(([k, d]) => [k, d.model]))), i = docs.issued.model;
      const first = isSample && res.findings.find(f => ACCOUNTS[account].pick.test(f.title)), n = Object.keys(i.terms).length + Object.keys(i.forms).length;
      setS(o => ({ ...EMPTY, by: o.by, files: isSample ? {} : files, docs, res, isSample, account: account || o.account, at: new Date().toISOString(), sel: (first || res.findings[0])?.id ?? null }));
      if (n < 4) setMsg({ bad: 1, t: `Only ${n} terms could be read in the issued policy. Keystone may not know its layout yet, so do not rely on this result.` });
      if (!isSample) go('res');
    } catch (e) { if (my === job.current) setMsg({ bad: 1, t: e.message }); } finally { if (my === job.current) setBusy(''); }
  }, []);

  const loadSample = useCallback(async (account = 'cabinet') => {
    try {
      const files = {};
      for (const [r] of ROLES) { const name = ACCOUNTS[account].docs[r].file, x = await fetch('/samples/' + name); if (!x.ok) throw 0; files[r] = new File([await x.blob()], name, { type: 'application/pdf' }); }
      await run(files, account);
    } catch { setMsg({ bad: 1, t: 'The sample could not be loaded. Check your connection, or add your own PDFs.' }); }
  }, [run]);

  /* Open the last check, or the sample on a first visit. */
  useEffect(() => {
    const m = matchMedia('(min-width: 901px)'), f = () => setWide(m.matches); m.addEventListener('change', f);
    const saved = store.get(); setRecent(saved.recent || []);
    if (saved.current?.res && !saved.current.isSample) restore(saved.current); else { if (saved.by) set({ by: saved.by }); loadSample(); }
    return () => m.removeEventListener('change', f);
  }, []); // eslint-disable-line

  /* Save in this browser only. The sample is never saved. */
  useEffect(() => {
    if (!s.res || s.isSample) return;
    const v = store.get(), pack = { names: Object.fromEntries(Object.entries(s.docs).map(([k, d]) => [k, { name: d.name, pages: d.pages }])), res: s.res, act: s.act, by: s.by, at: s.at, edited: s.edited, id: s.at };
    v.by = s.by; v.current = pack; v.recent = [pack, ...(v.recent || []).filter(r => r.id !== s.at)].slice(0, 10);
    while (!store.set(v) && v.recent.length) v.recent.pop();
    setRecent(v.recent);
  }, [s.res, s.act, s.by, s.edited]); // eslint-disable-line

  function restore(c) { job.current++; setBusy(''); setMsg(null); setS({ ...EMPTY, docs: c.names, res: c.res, act: c.act || {}, edited: c.edited || {}, by: c.by || '', at: c.at, sel: c.res.findings[0]?.id ?? null }); }
  function own() { job.current++; setBusy(''); setMsg(null); setS(o => ({ ...EMPTY, by: o.by })); go('tool'); }
  function take(role, file) {
    const f = Array.isArray(file) ? file[0] : file; setMsg(null);
    if (f && !/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') return setMsg({ bad: 1, t: 'Only PDF files can be read.' });
    setS(o => { const files = o.isSample ? {} : { ...o.files }; if (f) files[role] = f; else delete files[role]; return o.isSample ? { ...EMPTY, by: o.by, files } : { ...o, files }; });
  }
  const ready = s.files.issued && (s.files.quote || s.files.expiring);

  return (
    <>
      <header className="top"><div className="wrap"><a className="brand" href="#main">Keystone</a><nav><a href="#tool">Check a policy</a><a href="#how">How it works</a><a href={REPO}>GitHub</a></nav></div></header>
      <main id="main">
        <Spot onSee={async () => { if (!s.isSample || s.account !== 'cabinet') await loadSample('cabinet'); go('res'); }} onOwn={own} />

        <section className="band" id="tool">
          <div className="wrap">
            <h2>Check your own policy</h2>
            <p className="lead">Add the PDFs. They’re read on your computer and never uploaded. Scans work too, but take longer.</p>
            <div className="slots">{ROLES.map(([r, t, h]) => (
              <div key={r} className={`slot ${r}`}><FileInput mode="dropzone" label={t} description={h} accept="application/pdf,.pdf" placeholder="Choose a PDF or drop it here" width="100%" value={s.files[r] || null} onChange={f => take(r, f)} /></div>
            ))}</div>
            <div className="acts">
              <Button variant="primary" size="lg" label="Check the policy" isLoading={!!busy && !s.isSample && !!ready} onClick={() => run(s.files)} />
              {recent.length > 0 && <Button variant="ghost" size="lg" label="Recent checks" aria-expanded={openRecent} onClick={() => setOpenRecent(!openRecent)} />}
              <a className="quietlink" href="/samples/keystone-sample-pdfs.zip" download>Get sample PDFs to try</a>
            </div>
            <div className="samples" role="group" aria-label="Sample accounts"><span>Or open a sample:</span>{Object.entries(ACCOUNTS).map(([id, a]) => <Button key={id} variant="secondary" label={a.label} aria-pressed={s.isSample && s.account === id} onClick={async () => { await loadSample(id); go('res'); }} />)}</div>
            <p className="quiet" role="status">{busy}</p>
            {msg && <Banner status="error" title={msg.t} />}
            {openRecent && recent.length > 0 && (
              <div className="recent"><ul className="plain">{recent.map(r => <li key={r.id}><button type="button" className="quietlink" onClick={() => { restore(r); setOpenRecent(false); go('res'); }}>{r.res.meta.insured}</button> <span className="quiet">{new Date(r.at).toLocaleDateString()}, {r.res.findings.filter(f => !(r.act[f.id] || {}).s).length} left to review</span></li>)}</ul>
                <p className="quiet">Saved in this browser only. <button type="button" className="quietlink" onClick={() => { store.set({ by: s.by }); setRecent([]); setOpenRecent(false); }}>Delete all saved checks</button></p></div>
            )}
          </div>
        </section>

        {s.res && <><Results s={s} set={set} wide={wide} /><Send s={s} set={set} /><Everything res={s.res} docs={s.docs} /></>}

        <section className="band ink" id="how">
          <div className="wrap how">
            <div><h2>How it works</h2>
              <p>Keystone joins the loose text in a PDF back into lines and remembers where each one sits. It picks out limits, deductibles, dates, locations and form numbers, matches each with the same term in the quote, and sorts the differences by how much they matter.</p>
              <p>It also compares the policy wording with last year’s, sentence by sentence, and marks the words that changed. Scanned pages are turned into text first.</p>
              <p>The checking follows fixed rules, not an AI model. Only scanned pages need a small text-reading model, and that also runs on your computer. All of it is <a href={REPO}>open source</a>.</p></div>
            <div><h2>What it can’t do yet</h2>
              <ul><li>It has been tested on only a handful of real policies, including one renewal read from scans, plus made-up accounts. Other layouts may be read wrongly.</li><li>A blurred scan can hide or change a digit. Doubtful figures are marked, so check them against the page.</li><li>It shows which words changed, not what they mean. It needs last year’s full policy, because most quotes have no wording. This part has only been tested on made-up wording.</li><li>It doesn’t give coverage advice. A licensed person should confirm each point.</li></ul></div>
          </div>
        </section>
      </main>
      <footer className="foot"><div className="wrap"><p>Built by <a href={ME}>Kartikay Giri</a></p><p><a href={REPO}>Code on GitHub</a>, MIT licence</p></div></footer>
    </>
  );
}
