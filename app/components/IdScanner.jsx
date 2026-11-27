'use client';
import { useRef, useState } from 'react';
import { MosyCard, closeMosyCard } from './MosyCard';
import { readImageText } from './OcrScanner';
import { fieldsFromSchema, detectIdValues } from './idParser';
import TextAssigner from './TextAssigner';
import { toCanvas, rotateCanvas, ROTATIONS } from './imageTools';

const MODAL_ID = 'modal4';
// OCR gives the same answer for the same pixels, so each retry prepares them differently.
const PASSES = [
  { width: 1800, filter: 'grayscale(1) contrast(1.4)' },
  { width: 2400, filter: 'none' },
  { width: 2400, filter: 'grayscale(1) contrast(2.2)' },
  { width: 1400, filter: 'grayscale(1) brightness(1.3) contrast(1.6)' },
];

// IdScanner — photo of an ID card -> editable details + a cropped portrait.
//   schema: the form's schema; its field labels fill the tap menu
//   only:   optional field keys to limit the menu to
//   onApply({ values: { [fieldKey]: string }, portrait: File|null })
export default function IdScanner({ schema, only, onApply }) {
  const fields = fieldsFromSchema(schema, only);
  const [card, setCard] = useState(null);         // { canvas, url }
  const [values, setValues] = useState(null);
  const [box, setBox] = useState(null);           // portrait selection, as 0-1 fractions
  const [progress, setProgress] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [portrait, setPortrait] = useState(null); // { file, url }
  const [cropping, setCropping] = useState(false); // drag selects the card, not the face
  const [uncropped, setUncropped] = useState(null);
  const [attempt, setAttempt] = useState(0);     // which PASSES entry was last used
  const start = useRef(null);
  const image = useRef(null);
  const latestRun = useRef(0);

  const clearPortrait = () => { setBox(null); setPortrait(null); };

  // Shows the card and reads it. Runs again after every rotation.
  // previous = { text, values } when re-reading the same photo: both are kept.
  const scan = async (canvas, run, pass = 0, previous = null) => {
    if (!previous) {
      setCard({ canvas, url: canvas.toDataURL('image/jpeg', 0.9) });
      setText('');
      clearPortrait();
      setCropping(false);
    }
    setValues(null); setError(''); setProgress(0); setAttempt(pass);
    try {
      const { width, filter } = PASSES[pass % PASSES.length];
      const cleaned = toCanvas(canvas, width, { filter });
      const result = await readImageText(cleaned, (p) => { if (run === latestRun.current) setProgress(p); });
      if (run !== latestRun.current) return;
      // a retry only adds lines not seen before, below the earlier ones
      const seen = new Set((previous?.text || '').split('\n').map((l) => l.trim()));
      const added = result.split('\n').filter((l) => !seen.has(l.trim())).join('\n');
      setText(previous ? [previous.text, added].filter(Boolean).join('\n') : result);
      const detected = detectIdValues(result);
      setValues(Object.fromEntries(fields.map((f) => [f.key, previous?.values[f.key] || detected[f.key] || ''])));
    } catch (err) {
      if (run !== latestRun.current) return;
      setError(err?.message || 'Could not read the photo.');
      if (previous) setValues(previous.values); // a failed retry loses nothing
    } finally {
      if (run === latestRun.current) setProgress(null);
    }
  };

  const read = async (file) => {
    if (!file) return;
    const run = ++latestRun.current;
    setCard(null); setError(''); setUncropped(null);
    try {
      const bitmap = await createImageBitmap(file); // applies the camera's rotation
      if (run === latestRun.current) await scan(toCanvas(bitmap, Math.min(bitmap.width, 3000)), run);
    } catch (err) {
      if (run === latestRun.current) setError(err?.message || 'Could not open the photo.');
    }
  };

  const rotate = (degrees) => scan(rotateCanvas(card.canvas, degrees), ++latestRun.current);

  const pixels = (b) => {
    const { width, height } = card.canvas;
    return { x: b.x * width, y: b.y * height, w: b.w * width, h: b.h * height };
  };

  const applyCrop = () => {
    const source = pixels(box);
    setUncropped((c) => c || card.canvas);
    scan(toCanvas(card.canvas, source.w, source), ++latestRun.current);
  };

  const undoCrop = () => { setUncropped(null); scan(uncropped, ++latestRun.current); };

  const toggleCrop = () => { clearPortrait(); setCropping((v) => !v); };

  const readAgain = () => scan(card.canvas, ++latestRun.current, attempt + 1, { text, values });

  // Pointer position as 0-1 fractions of the image itself.
  const point = (e) => {
    const r = image.current.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const area = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const bigEnough = (b) => b.w > 0.03 && b.h > 0.03; // ignore taps and tiny slips

  const drag = (e) => {
    if (!start.current) return;
    const next = area(start.current, point(e));
    if (bigEnough(next)) setBox(next);
  };

  const finishDrag = (e) => {
    if (!start.current) return;
    const selected = area(start.current, point(e));
    start.current = null;
    if (!bigEnough(selected)) return;
    setBox(selected);
    if (cropping) return; // waits for "Apply crop"
    const source = pixels(selected);
    const crop = toCanvas(card.canvas, Math.min(source.w, 600), source);
    crop.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], 'id-portrait.jpg', { type: 'image/jpeg' });
      setPortrait({ file, url: crop.toDataURL('image/jpeg', 0.9) });
    }, 'image/jpeg', 0.9);
  };

  const apply = () => onApply?.({ values, portrait: portrait?.file || null });

  return (
    <div className="p-3">
      <p className="small text-muted">Upload the front of the ID, flat, filling the frame, without glare. Get the customer's consent first.</p>
      <input type="file" accept="image/*" className="form-control mb-3" onChange={(e) => read(e.target.files?.[0])} />

      {card && (
        <>
          <div className="btn-group btn-group-sm mb-2" role="group" aria-label="Rotate photo">
            {ROTATIONS.map((r) => (
              <button key={r.degrees} type="button" className="btn btn-outline-secondary" onClick={() => rotate(r.degrees)}>
                <i className={`fa fa-${r.icon} mr-1`} /> {r.label}
              </button>
            ))}
          </div>
          <div className="mb-2">
            <button type="button" className={`btn btn-sm mr-2 ${cropping ? 'btn-secondary' : 'btn-outline-secondary'}`} onClick={toggleCrop}>
              <i className="fa fa-crop mr-1" /> {cropping ? 'Cancel crop' : 'Crop background'}
            </button>
            {cropping && box && <button type="button" className="btn btn-sm btn-primary mr-2" onClick={applyCrop}>Apply crop</button>}
            {!cropping && values && (
              <button type="button" className="btn btn-sm btn-outline-secondary mr-2" onClick={readAgain}>
                <i className="fa fa-repeat mr-1" /> Read again
              </button>
            )}
            {!cropping && uncropped && <button type="button" className="btn btn-sm btn-link" onClick={undoCrop}>Undo crop</button>}
          </div>
          <div className="small mb-1">
            {cropping ? 'Drag a box around the card, then Apply crop.' : 'Drag a box around the face to use it as the profile photo.'}
          </div>
          <div
            style={{ position: 'relative', display: 'table', touchAction: 'none', cursor: 'crosshair', userSelect: 'none' }}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = point(e); }}
            onPointerMove={drag}
            onPointerUp={finishDrag}
            onPointerCancel={() => { start.current = null; }}
          >
            <img ref={image} src={card.url} alt="ID card" draggable={false} style={{ display: 'block', maxWidth: 'min(100%, 460px)', maxHeight: 320 }} />
            {box && (
              <div style={{ position: 'absolute', border: '2px solid #0d6efd', left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
            )}
          </div>
          {portrait && (
            <div className="d-flex align-items-center mt-2">
              <img src={portrait.url} alt="Selected profile" className="rounded border mr-2" style={{ height: 90 }} />
              <span className="small mr-2">Profile photo</span>
              <button type="button" className="btn btn-sm btn-link" onClick={clearPortrait}>Clear</button>
            </div>
          )}
        </>
      )}

      {progress !== null && <div className="my-2"><i className="fa fa-spinner fa-spin mr-1" /> Reading ID… {progress}%</div>}
      {error && <div className="alert alert-danger mt-2">{error}</div>}

      {values && (
        <>
          <div className="small text-muted mt-2">Check every value against the card before using it.</div>
          <TextAssigner fields={fields} values={values} onChange={setValues} text={text} onTextChange={setText} />
          <button type="button" className="btn btn-primary" onClick={apply}>Fill client form</button>
        </>
      )}
    </div>
  );
}

export function openIdScanner({ title = 'Scan national ID', schema, only, onApply }) {
  MosyCard(
    title,
    <IdScanner key={Date.now()} schema={schema} only={only} onApply={(data) => { onApply?.(data); closeMosyCard(MODAL_ID); }} />,
    true,
    MODAL_ID
  );
}
