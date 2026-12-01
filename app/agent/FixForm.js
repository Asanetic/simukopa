'use client';
import { useState } from 'react';
import PhotoInput from './PhotoInput';
import YesNo, { CHECKS } from './YesNo';
import { Btn, popError, popInfo } from './feedback';
import { useAgent } from './store';
import { agentFetch } from './session';
import s from './agent.module.css';

const PHOTOS = [
  ['passport', 'Customer passport photo'], ['idFront', 'ID card: front'], ['idBack', 'ID card: back'],
  ['boxPhoto', 'Phone box with IMEI'], ['customerPhoto', 'Customer holding the phone and ID card'],
];

export default function FixForm({ application, onClose }) {
  const { refresh } = useAgent();
  const [f, setF] = useState({ name: application.customer || '', email: application.email || '', town: application.town || '',
    nextOfKin: application.nextOfKin || '', mpesaStatement: application.mpesaStatement || '' });
  const [photos, setPhotos] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = new FormData();
    Object.entries({ allocation: application.id, ...f, ...photos }).forEach(([key, value]) => body.append(key, value));
    try {
      await agentFetch('fix', { method: 'POST', body });
      popInfo('Sent for review.');
      onClose();
      await refresh();
    } catch (err) {
      popError(err.message);
      setBusy(false);
    }
  };

  const field = (key, label, props) => (
    <label className={s.field}>{label}
      <input className={s.input} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...props} />
    </label>
  );

  return (
    <form onSubmit={submit}>
      {field('name', 'Customer name', { required: true })}
      {field('email', 'Email', { type: 'email' })}
      {field('town', 'Town')}
      {CHECKS.map(([key, label]) => <YesNo key={key} label={label} value={f[key]} onChange={(value) => setF({ ...f, [key]: value })} />)}
      <p className={s.stepText}>Retake only the photos that need fixing.</p>
      {PHOTOS.map(([key, label]) => (
        <PhotoInput key={key} label={label} value={photos[key]} onChange={(file) => setPhotos((p) => ({ ...p, [key]: file }))} />
      ))}
      <Btn type="submit" busy={busy} why={!f.name.trim() ? 'Enter the customer name.' : CHECKS.some(([key]) => !f[key]) && 'Answer the next of kin and M-Pesa statement questions.'}>{busy ? 'Sending…' : 'Resubmit'}</Btn>
      <button type="button" className={s.text} onClick={onClose}>Cancel</button>
    </form>
  );
}
