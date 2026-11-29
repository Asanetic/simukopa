'use client';
import { useEffect, useState } from 'react';
import { toCanvas } from '../components/imageTools';
import PhotoPicker from './PhotoPicker';
import s from './agent.module.css';

// phone photos are large: shrink to a JPEG before upload
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = toCanvas(bitmap, Math.min(bitmap.width, 1600));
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

  const pick = async (file) => {
    try {
      onChange(await shrink(file));
      setError('');
    } catch {
      setError('Could not read that photo. Try another.');
    }
  };

  return (
    <div className={s.photoBox}>
      <b>{label}</b>
      {url && <img src={url} alt={label} className={s.preview} />}
      {error && <p className={s.error}>{error}</p>}
      <PhotoPicker onFile={pick} />
    </div>
  );
}
