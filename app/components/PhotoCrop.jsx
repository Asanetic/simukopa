'use client';
import { useMemo, useRef, useState } from 'react';
import { toCanvas, rotateCanvas } from './imageTools';

const button = { flex: 1, minHeight: 44, borderRadius: 10, border: '1px solid #94a3b8', background: '#fff', color: '#0f172a', fontSize: 15, fontWeight: 600 };
const primary = { ...button, background: '#2563eb', borderColor: '#2563eb', color: '#fff' };

// Rotate and crop a photo with a finger or mouse. Every change calls onChange(newCanvas).
export default function PhotoCrop({ canvas, onChange }) {
  const [original] = useState(canvas); // for Reset
  const [box, setBox] = useState(null); // selection as 0-1 fractions of the image
  const start = useRef(null);
  const image = useRef(null);
  const url = useMemo(() => canvas.toDataURL('image/jpeg', 0.9), [canvas]);

  const change = (next) => { setBox(null); onChange(next); };
  const crop = () => {
    const { width, height } = canvas;
    const source = { x: box.x * width, y: box.y * height, w: box.w * width, h: box.h * height };
    change(toCanvas(canvas, source.w, source));
  };

  const point = (e) => {
    const r = image.current.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const drag = (e) => {
    const a = start.current;
    if (!a) return;
    const b = point(e);
    const next = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
    if (next.w > 0.05 && next.h > 0.05) setBox(next); // ignore taps and tiny slips
  };
  const stop = () => { start.current = null; };

  return (
    <div style={{ marginBottom: 12 }}>
      <div
        style={{ position: 'relative', display: 'table', margin: '0 auto', overflow: 'hidden', touchAction: 'none', userSelect: 'none', cursor: 'crosshair' }}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = point(e); setBox(null); }}
        onPointerMove={drag}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        <img ref={image} src={url} alt="Photo to adjust" draggable={false} style={{ display: 'block', maxWidth: '100%', maxHeight: '50vh' }} />
        {box && (
          <div style={{ position: 'absolute', border: '2px solid #2563eb', boxShadow: '0 0 0 100vmax rgba(15,23,42,.5)', left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
        )}
      </div>
      <div style={{ fontSize: 13, margin: '6px 0', textAlign: 'center' }}>{box ? 'Tap Crop to keep the selected area.' : 'Drag over the photo to crop it.'}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" style={button} onClick={() => change(rotateCanvas(canvas, 270))}>⟲ Left</button>
        <button type="button" style={button} onClick={() => change(rotateCanvas(canvas, 90))}>⟳ Right</button>
        {box && <button type="button" style={primary} onClick={crop}>Crop</button>}
        {!box && canvas !== original && <button type="button" style={button} onClick={() => change(original)}>Reset</button>}
      </div>
    </div>
  );
}
