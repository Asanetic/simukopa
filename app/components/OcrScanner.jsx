'use client';
import { useEffect, useRef, useState } from 'react';
import { MosyCard, closeMosyCard } from './MosyCard';
import { toCanvas, rotateCanvas, ROTATIONS } from './imageTools';

const MODAL_ID = 'modal4';

// Luhn check: rejects misread digits and other long numbers.
const isImei = (n) =>
  [...n].reduce((sum, d, i) => sum + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : +d), 0) % 10 === 0;

export function extractImeis(text) {
  const cleaned = text.replace(/IMEI[ \t]*[12]?(?!\d)/gi, '\n'); // so the "1" in "IMEI 1" isn't read as part of the number
  const found = (cleaned.match(/(?<!\d)\d(?:[ -]?\d){14}(?!\d)/g) || [])
    .map((m) => m.replace(/\D/g, ''))
    .filter(isImei);
  return [...new Set(found)];
}

// Reads the text of an image (File or canvas) in the browser.
export async function readImageText(image, onProgress) {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => { if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100)); },
  });
  try {
    const { data } = await worker.recognize(image);
    return data.text.trim();
  } finally {
    await worker.terminate();
  }
}

// OcrScanner — upload/take a photo, rotate/crop it, read its text in the browser.
//   extract(text) -> string[]   optional: pick the values of interest
//   labels: optional input captions; the found values are shown (and editable) in these
//   onApply(values, text, file) called when the user accepts the result; file = the photo as cropped
export default function OcrScanner({ extract, labels = [], onApply, applyLabel = 'Use these values', initialFile }) {
  const [card, setCard] = useState(null);         // { canvas, url }
  const [box, setBox] = useState(null);           // crop selection, as 0-1 fractions
  const [uncropped, setUncropped] = useState(null);
  const [progress, setProgress] = useState(null); // null = idle, 0-100 = reading
  const [result, setResult] = useState(null);     // { text, file, values }
  const [error, setError] = useState('');
  const latestRun = useRef(0);
  const start = useRef(null);
  const image = useRef(null);

  // Shows the photo and reads it. Runs again after every rotation or crop.
  const scan = async (canvas, run) => {
    setCard({ canvas, url: canvas.toDataURL('image/jpeg', 0.9) });
    setBox(null); setResult(null); setError(''); setProgress(0);
    try {
      // small crops are enlarged, which the reader handles much better
      const sharp = toCanvas(canvas, Math.max(canvas.width, 1800));
      const text = await readImageText(sharp, (p) => { if (run === latestRun.current) setProgress(p); });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (run !== latestRun.current) return; // a newer photo makes older results stale
      const file = new File([blob], 'scan.jpg', { type: 'image/jpeg' });
      setResult({ text, file, values: extract ? extract(text) : [] });
    } catch (err) {
      if (run === latestRun.current) setError(err?.message || 'Could not read the photo.');
    } finally {
      if (run === latestRun.current) setProgress(null);
    }
  };

  const read = async (file) => {
    if (!file) return;
    const run = ++latestRun.current;
    setCard(null); setResult(null); setUncropped(null); setError('');
    try {
      const bitmap = await createImageBitmap(file); // applies the camera's rotation
      if (run === latestRun.current) await scan(toCanvas(bitmap, Math.min(bitmap.width, 3000)), run);
    } catch (err) {
      if (run === latestRun.current) setError(err?.message || 'Could not open the photo.');
    }
  };

  useEffect(() => { if (initialFile) read(initialFile); }, [initialFile]);

  const rotate = (degrees) => scan(rotateCanvas(card.canvas, degrees), ++latestRun.current);

  const applyCrop = () => {
    const { width, height } = card.canvas;
    const source = { x: box.x * width, y: box.y * height, w: box.w * width, h: box.h * height };
    setUncropped((c) => c || card.canvas);
    scan(toCanvas(card.canvas, source.w, source), ++latestRun.current);
  };

  const undoCrop = () => { setUncropped(null); scan(uncropped, ++latestRun.current); };

  // Pointer position as 0-1 fractions of the image itself.
  const point = (e) => {
    const r = image.current.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };

  const drag = (e) => {
    if (!start.current) return;
    const a = start.current;
    const b = point(e);
    const next = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
    if (next.w > 0.03 && next.h > 0.03) setBox(next); // ignore taps and tiny slips
  };

  const nothingFound = result && (extract ? !result.values.length : !result.text);

  const slots = result?.values.length ? Array.from({ length: Math.max(labels.length, result.values.length) }, (_, i) => result.values[i] ?? '') : [];
  const edit = (index, value) => setResult((r) => ({ ...r, values: slots.map((v, i) => (i === index ? value : v)) }));

  return (
    <div className="p-3">
      <input type="file" accept="image/*" className="form-control mb-3" onChange={(e) => read(e.target.files?.[0])} />
      {progress !== null && <div className="mb-2"><i className="fa fa-spinner fa-spin mr-1" /> Reading photo… {progress}%</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      {nothingFound && (
        <div className="alert alert-warning">
          {result.text
            ? 'Text was read, but no valid value was found in it. Check the extracted text below.'
            : 'No text detected. Try a closer, sharper photo without glare.'}
        </div>
      )}
      {slots.length > 0 && (
        <div className="row">
          {slots.map((v, i) => (
            <div key={i} className="col-6 mb-2">
              <label className="small mb-1">{labels[i] || `Value ${i + 1}`}</label>
              <input type="text" className="form-control" value={v} onChange={(e) => edit(i, e.target.value)} />
            </div>
          ))}
        </div>
      )}
      {result && !nothingFound && onApply && (
        <button type="button" className="btn btn-primary btn-block w-100 mb-2" onClick={() => onApply(slots.length ? slots : result.values, result.text, result.file)}>
          {applyLabel}
        </button>
      )}
      {card && (
        <div className="mb-3">
          <div className="d-flex flex-wrap align-items-center mb-2">
            <div className="btn-group btn-group-sm mr-2" role="group" aria-label="Rotate photo">
              {ROTATIONS.map((r) => (
                <button key={r.degrees} type="button" className="btn btn-outline-secondary" onClick={() => rotate(r.degrees)}>
                  <i className={`fa fa-${r.icon} mr-1`} /> {r.label}
                </button>
              ))}
            </div>
            {box && <button type="button" className="btn btn-sm btn-primary mr-2" onClick={applyCrop}><i className="fa fa-crop mr-1" /> Apply crop</button>}
            {uncropped && <button type="button" className="btn btn-sm btn-link" onClick={undoCrop}>Undo crop</button>}
          </div>
          <div className="small mb-1">Drag a box around the text you need, then Apply crop.</div>
          <div
            style={{ position: 'relative', display: 'table', touchAction: 'none', cursor: 'crosshair', userSelect: 'none' }}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = point(e); }}
            onPointerMove={drag}
            onPointerUp={(e) => { drag(e); start.current = null; }}
            onPointerCancel={() => { start.current = null; }}
          >
            <img ref={image} src={card.url} alt="Uploaded" draggable={false} style={{ display: 'block', maxWidth: 'min(100%, 460px)', maxHeight: 320 }} />
            {box && (
              <div style={{ position: 'absolute', border: '2px solid #0d6efd', left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
            )}
          </div>
        </div>
      )}
      {result?.text && (
        <details className="mb-3" open={!!nothingFound}>
          <summary>Extracted text</summary>
          <textarea className="form-control mt-2" rows={6} readOnly value={result.text} />
        </details>
      )}
    </div>
  );
}

export function openOcrScanner({ title = 'Scan photo', onApply, ...props }) {
  MosyCard(
    title,
    <OcrScanner
      key={Date.now()} // fresh state on every open
      {...props}
      onApply={(...args) => { onApply?.(...args); closeMosyCard(MODAL_ID); }}
    />,
    true,
    MODAL_ID
  );
}
