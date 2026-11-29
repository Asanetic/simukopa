'use client';
import { useEffect, useRef, useState } from 'react';
import s from './agent.module.css';

// In-page camera: works on desktop and phone browsers (needs https or localhost).
export default function Camera({ onShot, onClose }) {
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream;
    let closed = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } })
      .then((media) => {
        stream = media;
        if (closed) media.getTracks().forEach((t) => t.stop());
        else video.current.srcObject = media;
      })
      .catch(() => setError('Could not open the camera. Allow camera access, or use Upload.'));
    return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const shoot = () => {
    const canvas = document.createElement('canvas');
    canvas.width = video.current.videoWidth;
    canvas.height = video.current.videoHeight;
    canvas.getContext('2d').drawImage(video.current, 0, 0);
    canvas.toBlob((blob) => onShot(new File([blob], 'photo.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9);
  };

  return (
    <div className={s.camera}>
      <video ref={video} autoPlay muted playsInline onLoadedData={() => setReady(true)} />
      {error && <p>{error}</p>}
      <button type="button" className={s.primary} disabled={!ready} onClick={shoot}>Capture</button>
      <button type="button" className={s.outline} onClick={onClose}>Cancel</button>
    </div>
  );
}
