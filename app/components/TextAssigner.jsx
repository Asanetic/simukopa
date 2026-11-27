'use client';
import { useRef, useState } from 'react';

const COLORS = { picked: '#fff3bf', used: '#d3f9d8' };

// Words are numbered across the whole text and grouped by line.
function tokenize(text) {
  const words = [];
  const lines = text.split('\n').map((line, lineNo) =>
    line.split(/\s+/).filter(Boolean).map((word) => words.push({ word, lineNo }) - 1)
  );
  return { words, lines };
}

// Selected words in reading order; line breaks are kept.
const join = (list, indexes) => indexes.reduce(
  (out, i, n) => out + (n ? (list[i].lineNo === list[indexes[n - 1]].lineNo ? ' ' : '\n') : '') + list[i].word, ''
);

// TextAssigner — turn plain text into field values by tapping it.
//   Tap words (or drag across a passage) -> pick a field from the floating
//   menu -> keep tapping to add more -> Done.
//   fields: [{ key, label, clean?(raw) -> string }]
//   text/onTextChange: the source text; tap a word to correct it in place.
export default function TextAssigner({ fields, values, onChange, text, onTextChange }) {
  const [picked, setPicked] = useState([]);    // word indexes being selected
  const [active, setActive] = useState(null);  // field being filled
  const [menu, setMenu] = useState(null);      // { top, left } of the floating menu
  const [used, setUsed] = useState({});        // fieldKey -> word indexes
  const [editing, setEditing] = useState(false);
  const [focus, setFocus] = useState(null);    // word shown in the correction box
  const [typed, setTyped] = useState('');
  const [rejected, setRejected] = useState('');
  const box = useRef(null);

  const { words, lines } = tokenize(text);

  const field = fields.find((f) => f.key === active);

  const valueOf = (f, indexes, list = words) => {
    const joined = join(list, indexes);
    return f.clean ? f.clean(joined.replace(/\n/g, ' ')) : joined;
  };

  const close = () => { setPicked([]); setActive(null); setMenu(null); setFocus(null); };

  const apply = (f, indexes) => {
    setUsed((u) => ({ ...u, [f.key]: indexes }));
    onChange({ ...values, [f.key]: valueOf(f, indexes) });
  };

  const choose = (f) => { setActive(f.key); apply(f, picked); };

  const clear = (key) => {
    onChange({ ...values, [key]: '' });
    setUsed((u) => ({ ...u, [key]: [] }));
    if (key === active) close();
  };

  // Saves an in-place correction and refreshes every value that used the word.
  // Typing a space splits it into several words, so later positions shift.
  const correct = (index, input) => {
    const parts = input.trim().split(/\s+/).filter(Boolean);
    if (!parts.length || parts.join(' ') === words[index].word) return;
    const next = lines.map((ids) => ids.map((i) => (i === index ? parts.join(' ') : words[i].word)).join(' ')).join('\n');
    const list = tokenize(next).words;
    const move = (ids) => ids.flatMap((i) => (i === index ? parts.map((_, k) => index + k) : [i > index ? i + parts.length - 1 : i]));

    const changed = { ...values };
    fields.forEach((f) => {
      const ids = used[f.key] || [];
      if (ids.includes(index)) changed[f.key] = valueOf(f, move(ids), list);
    });

    onTextChange(next);
    onChange(changed);
    setUsed((u) => Object.fromEntries(Object.entries(u).map(([key, ids]) => [key, move(ids)])));
    setPicked(move);
  };

  // Text the user typed goes through the same cleanup as tapped words.
  const assignTyped = (f) => {
    const value = f.clean ? f.clean(typed) : typed.trim();
    if (!value) { setRejected(`That doesn't look like a valid ${f.label.toLowerCase()}.`); return; }
    if (f.key === active) close();
    setUsed((u) => ({ ...u, [f.key]: [] }));
    onChange({ ...values, [f.key]: value });
    setTyped('');
    setRejected('');
  };

  // One handler for both a tap on a word and a drag across many.
  const release = (e) => {
    const selection = window.getSelection();
    const spans = [...box.current.querySelectorAll('[data-i]')];
    const dragged = selection && !selection.isCollapsed
      ? spans.filter((s) => selection.containsNode(s.firstChild, true))
      : [];
    const tapped = e.target.closest?.('[data-i]');
    if (!dragged.length && !tapped) { if (!active) close(); return; }

    const ids = (dragged.length ? dragged : [tapped]).map((s) => Number(s.dataset.i));
    const removing = !dragged.length && picked.includes(ids[0]); // tap again to unselect
    const next = removing
      ? picked.filter((i) => i !== ids[0])
      : [...new Set([...picked, ...ids])].sort((a, b) => a - b);
    selection?.removeAllRanges();

    setPicked(next);
    setFocus(next.includes(ids[ids.length - 1]) ? ids[ids.length - 1] : next[next.length - 1] ?? null);
    if (field) apply(field, next);
    if (!next.length && !field) { setMenu(null); return; }

    const anchor = dragged.length ? dragged[dragged.length - 1] : tapped;
    setMenu({
      top: anchor.offsetTop + anchor.offsetHeight + 6,
      left: Math.max(0, Math.min(anchor.offsetLeft, box.current.clientWidth - 300)),
    });
  };

  const done = Object.values(used).flat();
  const filled = fields.filter((f) => values[f.key]);

  return (
    <div className="mb-3">
      {filled.length > 0 && (
        <div className="small mb-2">
          {filled.map((f) => (
            <div key={f.key}>
              <span className="text-muted mr-2">{f.label}</span>
              <strong>{values[f.key]}</strong>
              <span role="button" tabIndex={0} aria-label={`Clear ${f.label}`} className="text-muted ml-2" style={{ cursor: 'pointer' }}
                onClick={() => clear(f.key)} onKeyDown={(e) => { if (e.key === 'Enter') clear(f.key); }}>
                &times;
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mb-2">
        <input type="text" className="form-control form-control-sm" placeholder="Or type text here…" aria-label="Type text to assign to a field"
          value={typed} onChange={(e) => { setTyped(e.target.value); setRejected(''); }} />
        {typed.trim() && (
          <div className="d-flex flex-wrap mt-1" style={{ gap: 4 }}>
            {fields.map((f) => (
              <span key={f.key} role="button" tabIndex={0} className="badge badge-light border font-weight-normal" style={{ cursor: 'pointer' }}
                onClick={() => assignTyped(f)} onKeyDown={(e) => { if (e.key === 'Enter') assignTyped(f); }}>
                {f.label}
              </span>
            ))}
          </div>
        )}
        {rejected && <div className="small text-danger">{rejected}</div>}
      </div>

      <div className="d-flex justify-content-between small text-muted">
        <span>{editing ? 'Fix the text, then press Done.' : 'Tap words or drag across text.'}</span>
        <button type="button" className="btn btn-link btn-sm p-0" onClick={() => { close(); setUsed({}); setEditing((v) => !v); }}>
          {editing ? 'Done' : 'Edit text'}
        </button>
      </div>

      {editing ? (
        <textarea className="form-control" rows={10} value={text} onChange={(e) => onTextChange(e.target.value)} />
      ) : (
        <div ref={box} onMouseUp={release} style={{ position: 'relative', lineHeight: 2, paddingBottom: menu ? 180 : 0 }}>
          {lines.map((ids, lineNo) => (
            <div key={lineNo}>
              {ids.map((i) => (
                <span key={i}>
                  <span data-i={i} style={{
                    cursor: 'pointer', textDecoration: 'underline', textDecorationColor: '#adb5bd', textUnderlineOffset: 3,
                    borderRadius: 3, transition: 'background .2s',
                    background: picked.includes(i) ? COLORS.picked : done.includes(i) ? COLORS.used : 'transparent',
                  }}>{words[i].word}</span>{' '}
                </span>
              ))}
            </div>
          ))}
          {!words.length && <div className="small text-muted">No text detected. Rotate the photo or edit the text.</div>}

          {menu && (
            <div className="shadow rounded border bg-white p-2 small" onMouseUp={(e) => e.stopPropagation()}
              style={{ position: 'absolute', top: menu.top, left: menu.left, width: 300, maxWidth: '100%', zIndex: 3, lineHeight: 1.8, userSelect: 'none' }}>
              {words[focus] && (
                <input
                  key={`${focus}-${words[focus].word}`}
                  type="text"
                  className="form-control form-control-sm mb-1"
                  style={{ userSelect: 'text' }}
                  aria-label="Correct this word"
                  title="Fix a misread word, then press Enter"
                  defaultValue={words[focus].word}
                  onBlur={(e) => correct(focus, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') { e.stopPropagation(); e.target.value = words[focus].word; }
                    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.blur(); }
                  }}
                />
              )}
              {field ? (
                <>
                  <div className="text-muted">{field.label}</div>
                  <div className="mb-1" style={{ maxHeight: 60, overflow: 'auto' }}>
                    {valueOf(field, picked) || <span className="text-danger">Tap more words…</span>}
                  </div>
                  <button type="button" className="btn btn-primary btn-sm py-0" onClick={close}>Done</button>
                </>
              ) : (
                <div className="d-flex flex-wrap" style={{ gap: 4, maxHeight: 120, overflow: 'auto' }}>
                  {fields.map((f) => (
                    <span key={f.key} role="button" tabIndex={0} className="badge badge-light border font-weight-normal" style={{ cursor: 'pointer' }}
                      onClick={() => choose(f)} onKeyDown={(e) => { if (e.key === 'Enter') choose(f); }}>
                      {f.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
