'use client';
import { useEffect, useState } from 'react';
import { FiCamera } from 'react-icons/fi';
import { toCanvas } from '../components/imageTools';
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

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      onChange(await shrink(file));
      setError('');
    } catch {
      setError('Could not read that photo. Try another.');
    }
  };

  return (
    <label className={s.scan}>
      {url ? <img src={url} alt={label} className={s.preview} /> : <FiCamera />}
      <b>{label}</b>
      <span>{error || (url ? 'Tap to retake' : 'Take or upload a photo')}</span>
      <input type="file" accept="image/*" hidden onChange={pick} />
    </label>
  );
}
