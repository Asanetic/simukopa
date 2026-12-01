'use client';
import { useEffect, useState } from 'react';
import { toCanvas } from '../components/imageTools';
import PhotoCrop from '../components/PhotoCrop';
import PhotoPicker from './PhotoPicker';
import s from './agent.module.css';

// phone photos are large: shrink to a JPEG before upload
async function toJpeg(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}

export default function PhotoInput({ label, value, onChange }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!value) { setUrl(''); return undefined; }
    const next = URL.createObjectURL(value);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [value]);

  const [editing, setEditing] = useState(null); // canvas while rotating / cropping

  const load = async (file) => {
    const bitmap = await createImageBitmap(file);
    return toCanvas(bitmap, Math.min(bitmap.width, 1600));
  };
  const adjust = async (canvas) => { setEditing(canvas); onChange(await toJpeg(canvas)); };

  const pick = async (file) => {
    try {
      setEditing(null);
      onChange(await toJpeg(await load(file)));
      setError('');
    } catch {
      setError('Could not read that photo. Try another.');
    }
  };

  return (
    <div className={s.photoBox}>
      <b>{label}</b>
      {editing ? <PhotoCrop canvas={editing} onChange={adjust} /> : url && <img src={url} alt={label} className={s.preview} />}
      {value && (
        <button type="button" className={s.text} onClick={async () => setEditing(editing ? null : await load(value))}>
          {editing ? 'Done' : 'Rotate / crop'}
        </button>
      )}
      {error && <p className={s.error}>{error}</p>}
      <PhotoPicker onFile={pick} />
    </div>
  );
}
