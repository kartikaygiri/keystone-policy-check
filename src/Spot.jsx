/* The opening: the quote and the policy side by side, and the reader looks for what changed. */
import { useMemo, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { DOCS } from './sample.js';

const SKIP = /mailing|policy number|location 1|covered property|products-completed|personal and advertising/i;
const HEAD = { 'COMMERCIAL GENERAL LIABILITY': 'General liability', 'COMMERCIAL PROPERTY': 'Property', PREMIUM: 'Premium' };
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/* Reads the first two pages of a sample document into label and value rows. */
function rowsOf(doc) {
  const out = []; let head = '';
  for (const page of doc.pages.slice(0, 2)) for (const [kind, v] of page) {
    if (kind === 'h') head = HEAD[v] || v;
    if (kind !== 'r' || SKIP.test(v[0][1])) continue;
    const cells = v.map(c => c[1]);
    out.push({ head, label: cells[0].replace(/:$/, '').replace(', any one person', '').replace(/ Limit$/, '').replace('Commercial ', ''), value: cells.length > 3 ? `${cells[1]}, ${cells[3].toLowerCase()}` : cells[1].replace(/^From /, '') });
  }
  return out;
}

function Sheet({ kind, title, rows, other, found, onPick }) {
  let last = '';
  return (
    <div className={`sheet ${kind}`}>
      <p className="sheet-title">{title}</p>
      <ul>
        {rows.map(r => {
          const o = other.find(x => x.label === r.label), changed = o && o.value !== r.value, hit = found.has(r.label);
          const head = r.head !== last && r.head ? r.head : null; last = r.head;
          const inner = <><span>{r.label}</span><span className="val">{r.value}</span></>;
          return (
            <li key={r.label}>
              {head && <p className="sheet-head">{head}</p>}
              {onPick
                ? <button type="button" className={`row ${hit ? 'hit' : ''}`} aria-pressed={hit} onClick={() => onPick(r.label, changed)}>{inner}</button>
                : <div className={`row ${hit ? 'hit' : ''}`}>{inner}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Spot({ onSee, onOwn }) {
  const quote = useMemo(() => rowsOf(DOCS.quote), []), issued = useMemo(() => rowsOf(DOCS.issued), []);
  const changed = useMemo(() => issued.filter(r => { const q = quote.find(x => x.label === r.label); return q && q.value !== r.value; }).map(r => r.label), [quote, issued]);
  const [found, setFound] = useState(() => new Set()), [miss, setMiss] = useState(''), [show, setShow] = useState('issued');
  const done = found.size === changed.length, n = changed.length;
  const pick = (label, isChanged) => { if (isChanged) { setFound(new Set(found).add(label)); setMiss(''); } else setMiss(label); };

  return (
    <section className="spot">
      <div className="wrap spot-grid">
        <div className="spot-text">
          <h1>The policy that arrived isn’t the one that was quoted</h1>
          {!done ? (
            <>
              <p className="lead">Yellow is the quote. White is the policy the insurer sent back. {WORDS[n]} lines changed. Can you find them?</p>
              <p className="score" role="status">{miss ? `${miss} matches the quote. Try another line.` : found.size ? `${found.size} of ${n} found.` : 'Pick a line on the white sheet.'}</p>
              <div className="acts"><Button variant="primary" size="lg" className="on-blue" label={`Show me all ${WORDS[n].toLowerCase()}`} onClick={() => { setFound(new Set(changed)); setMiss(''); }} />
                <Button variant="ghost" size="lg" className="on-blue-quiet" label="Check your own PDFs" onClick={onOwn} /></div>
            </>
          ) : (
            <div role="status">
              <p className="lead">That’s all {WORDS[n].toLowerCase()}. The costliest change isn’t on this sheet, though.</p>
              <p className="lead">The quote promises $1,000,000 for water damage. The policy cuts that to $250,000 in one sentence on page 5.</p>
              <div className="acts"><Button variant="primary" size="lg" className="on-blue" label="See what Keystone found" onClick={onSee} />
                <Button variant="ghost" size="lg" className="on-blue-quiet" label="Check your own PDFs" onClick={onOwn} /></div>
            </div>
          )}
        </div>
        <div className="desk" data-show={show}>
          <div className="flip"><SegmentedControl label="Sheet to show" value={show} onChange={setShow} layout="fill"><SegmentedControlItem value="quote" label="Quote" /><SegmentedControlItem value="issued" label="Policy" /></SegmentedControl></div>
          <Sheet kind="yellow" title="Quote" rows={quote} other={issued} found={found} />
          <Sheet kind="white" title="Policy as issued" rows={issued} other={quote} found={found} onPick={pick} />
        </div>
      </div>
    </section>
  );
}
