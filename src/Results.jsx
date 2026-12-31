import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { ToggleButton } from '@astryxdesign/core/ToggleButton';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Table, proportional } from '@astryxdesign/core/Table';
import { DEC, DOC, ROLES, TABS, compose, leftToRead } from './words.js';

/* One page of a document, with the exact line marked. */
function PageView({ doc, ev }) {
  const box = useRef(null), canvas = useRef(null), [mark, setMark] = useState(null), [w, setW] = useState(0);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); o.observe(box.current); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!w) return; let off = false, task;
    (async () => {
      const page = await doc.pdf.getPage(ev.p); if (off) return;
      const scale = w / page.getViewport({ scale: 1 }).width, dpr = Math.min(2, window.devicePixelRatio || 1), vp = page.getViewport({ scale: scale * dpr }), c = canvas.current;
      c.width = vp.width; c.height = vp.height;
      task = page.render({ canvas: c, viewport: vp });
      try { await task.promise; } catch { return; }
      if (off) return;
      const v = page.getViewport({ scale }), q = [...v.convertToViewportPoint(ev.x - 4, (ev.yb ?? ev.y) - ev.h * 0.35), ...v.convertToViewportPoint(ev.x + ev.w + 8, ev.y + ev.h * 0.95)];
      const top = Math.min(q[1], q[3]);
      setMark({ key: `${ev.p}-${ev.y}`, left: Math.min(q[0], q[2]), top, width: Math.abs(q[2] - q[0]), height: Math.abs(q[3] - q[1]) });
      box.current.scrollTop = Math.max(0, top - box.current.clientHeight / 2);
    })();
    return () => { off = true; task?.cancel(); };
  }, [doc, ev, w]);
  return <div className="page" ref={box} tabIndex={0} role="img" aria-label={`Page ${ev.p}, with this line marked: ${ev.t}`}><canvas ref={canvas} />{mark && <i key={mark.key} style={{ left: mark.left, top: mark.top, width: mark.width, height: mark.height }} />}</div>;
}

function Viewer({ f, side, docs }) {
  let x = side === 'was' ? f.was : f.now;
  if (!x?.ev) x = f.now?.ev ? f.now : f.was?.ev ? f.was : null;
  if (!x) return null;
  const d = docs[x.doc];
  return (
    <div className={`viewer ${x.doc}`}>
      <p className="viewer-head">{DOC[x.doc]}, page {x.ev.p}</p>
      {d?.pdf ? <PageView doc={d} ev={x.ev} /> : <p className="quiet pad">“{x.ev.t}” Add the PDFs again to see the page. Your decisions and notes were kept.</p>}
    </div>
  );
}

/* Marks the words that are only on this side. */
function Marked({ text, words }) {
  if (!words?.length) return text;
  const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split(' ').join('[^A-Za-z0-9$%]+'), re = new RegExp(`(?<![A-Za-z0-9])(${words.slice().sort((a, b) => b.length - a.length).map(esc).join('|')})(?![A-Za-z0-9])`, 'gi');
  return text.split(re).map((t, i) => i % 2 ? <mark key={i}>{t}</mark> : t);
}

function Copy({ x, words, on, onPick }) {
  if (!x) return null;
  const body = <><span>{DOC[x.doc]}{x.ev ? `, page ${x.ev.p}` : ''}</span>{x.long ? <q><Marked text={x.v} words={words} /></q> : <b>{x.v}</b>}</>;
  return x.ev ? <button type="button" className={`copy ${x.doc}`} aria-pressed={on} onClick={onPick}>{body}</button> : <div className={`copy ${x.doc}`}>{body}</div>;
}

export default function Results({ s, set, wide }) {
  const { res, docs, act, sel, side, filt, isSample } = s, m = res.meta;
  const st = f => (act[f.id] || {}).s, n = k => res.findings.filter(f => f.sev === k).length, r = n('resolve');
  const F = res.findings.filter(f => filt === 'all' || (filt === 'open' ? !st(f) || f.id === sel : f.sev === filt));
  const cur = F.find(f => f.id === sel) || F[0];
  const decide = (f, k) => {
    const next = { ...act, [f.id]: { ...act[f.id], s: st(f) === k ? undefined : k } }, i = F.indexOf(f);
    set({ act: next, sel: next[f.id].s && F[i + 1] ? F[i + 1].id : f.id, side: 'now' });
  };
  const left = res.findings.filter(f => !st(f)).length;

  return (
    <section className="band" id="res" tabIndex={-1}>
      <div className="wrap">
        <h2 className="big">{r ? `${r} thing${r > 1 ? 's' : ''} to resolve before this policy goes out` : n('confirm') ? 'No conflicts with the quote, but a few changes to confirm' : 'The policy matches the documents you added'}</h2>
        <p className="who">{[m.insured, m.carrier, m.number && 'policy ' + m.number, m.period].filter(Boolean).join(', ')}</p>
        {isSample && <p className="quiet">This is a sample. The business, the insurer and all three documents are made up.</p>}
        <div className="filter"><SegmentedControl label="Show" value={filt} onChange={v => set({ filt: v, sel: null })}>
          <SegmentedControlItem value="open" label={`To review ${left}`} />
          <SegmentedControlItem value="resolve" label={`Resolve ${r}`} />
          <SegmentedControlItem value="confirm" label={`Confirm ${n('confirm')}`} />
          <SegmentedControlItem value="file" label={`Note ${n('file')}`} />
          <SegmentedControlItem value="all" label={`All ${res.findings.length}`} />
        </SegmentedControl></div>
        <div className="work">
          <ul className="finds">
            {F.length === 0 && <li className="quiet pad">{filt === 'open' ? 'Everything is reviewed. The email and file record below are ready.' : 'Nothing here.'}</li>}
            {F.map(f => {
              const on = f === cur, a = act[f.id] || {};
              return (
                <li key={f.id} className={`find ${on ? 'on' : ''}`}>
                  <h3><button type="button" aria-expanded={on} onClick={() => set({ sel: f.id, side: 'now' })}><span>{f.title}</span>{a.s && <em>{DEC[a.s]}</em>}</button></h3>
                  {on && (
                    <div className="find-body">
                      <div className="copies"><Copy x={f.was} words={f.words?.map(w => w.del).filter(Boolean)} on={side === 'was'} onPick={() => set({ side: 'was' })} /><Copy x={f.now} words={f.words?.map(w => w.add).filter(Boolean)} on={side !== 'was'} onPick={() => set({ side: 'now' })} /></div>
                      <p>{f.why}</p>
                      {f.says && <div className="says"><p>It says:</p><ul>{f.says.map(z => <li key={z.ev.p + z.t}>“{z.t}” <span className="quiet">Page {z.ev.p}</span></li>)}</ul></div>}
                      {!wide && <Viewer f={f} side={side} docs={docs} />}
                      <div className="dec" role="group" aria-label="Your decision">{Object.entries(DEC).map(([k, t]) => <ToggleButton key={k} label={t} isPressed={a.s === k} onPressedChange={() => decide(f, k)}>{t}</ToggleButton>)}</div>
                      <TextInput label="Note for the file" isLabelHidden placeholder="Add a note for the file" value={a.n || ''} width="100%" onChange={v => set({ act: { ...act, [f.id]: { ...a, n: v } } })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {wide && cur && <div className="side"><Viewer f={cur} side={side} docs={docs} /></div>}
        </div>
      </div>
    </section>
  );
}

export function Send({ s, set }) {
  const { tab, edited, by, res } = s, text = edited[tab] ?? compose(tab, s), [said, setSaid] = useState('');
  useEffect(() => setSaid(''), [tab, text]);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setSaid('Copied'); } catch { setSaid('Select the text and press Ctrl+C or Cmd+C'); } };
  const save = () => {
    const a = document.createElement('a'), base = res.meta.insured.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = `${base}-${{ carrier: 'carrier-email', client: 'client-note', record: 'policy-check' }[tab]}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  return (
    <section className="band tint">
      <div className="wrap send">
        <div>
          <h2>The paperwork writes itself</h2>
          <p className="quiet">{TABS[tab][1]}{edited[tab] != null ? ' You have edited this text, so new decisions no longer change it. Clear the box to rebuild it.' : ''}</p>
          <TextInput label="Checked by" value={by} autoComplete="name" placeholder="Your name" onChange={v => set({ by: v })} />
        </div>
        <div>
          <TabList value={tab} onChange={v => set({ tab: v })} hasDivider edge="outset">{Object.entries(TABS).map(([k, t]) => <Tab key={k} value={k} label={t[0]} />)}</TabList>
          <TextArea label="Text to send" isLabelHidden rows={16} width="100%" value={text} onChange={v => { const e = { ...edited }; if (v.trim()) e[tab] = v; else delete e[tab]; set({ edited: e }); }} />
          <div className="acts"><Button variant="primary" label="Copy" onClick={copy} /><Button label="Download" onClick={save} /><span role="status">{said}</span></div>
        </div>
      </div>
    </section>
  );
}

export function Everything({ res, docs }) {
  const cols = ROLES.filter(([r]) => docs[r]);
  const table = (rows, name) => {
    const data = rows.map((r, i) => ({ id: i, ...r }));
    return (
      <Table data={data} idKey="id" density="compact" verticalAlign="top" columns={[
        { key: 'name', header: name, width: proportional(1.5, { minWidth: 200 }), renderCell: r => <>{r.name}{r.title && <small>{r.title}</small>}</> },
        ...cols.map(([k]) => ({ key: k, header: DOC[k], width: proportional(1, { minWidth: 150 }), renderCell: r => { const x = r[k], bad = k === 'issued' && /resolve|confirm/.test(r.st); return <span className={bad ? 'bad' : x ? '' : 'quiet'}>{x ? x.v : 'Not found'}</span>; } })),
      ]} />
    );
  };
  return (
    <section className="band">
      <div className="wrap all">
        <h2>Every term, side by side</h2>{table(res.terms, 'Term')}
        <h2>Forms and endorsements</h2>{table(res.forms, 'Form')}
        <h2>What still needs your eyes</h2><ul className="plain">{leftToRead(res, docs).map(t => <li key={t}>{t}</li>)}</ul>
      </div>
    </section>
  );
}
