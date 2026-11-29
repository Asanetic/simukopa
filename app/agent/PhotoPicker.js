'use client';
import { useRef, useState } from 'react';
import Camera from './Camera';
import s from './agent.module.css';

// "Take photo" + "Upload" buttons; onFile gets the chosen image either way.
export default function PhotoPicker({ onFile }) {
  const [live, setLive] = useState(false);
  const cameraInput = useRef(null);
  const uploadInput = useRef(null);

  // without https the in-page camera is blocked; phones can still open their camera app
  const takePhoto = () => (navigator.mediaDevices?.getUserMedia ? setLive(true) : cameraInput.current.click());
  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFile(file);
  };

  return (
    <>
      <div className={s.split}>
        <button type="button" className={s.toggle} onClick={takePhoto}>Take photo</button>
        <button type="button" className={s.toggle} onClick={() => uploadInput.current.click()}>Upload</button>
      </div>
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={uploadInput} type="file" accept="image/*" hidden onChange={pick} />
      {live && <Camera onClose={() => setLive(false)} onShot={(file) => { setLive(false); onFile(file); }} />}
    </>
  );
}
