'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Screen, Badge } from '../ui';
import { useAgent } from '../store';
import { agentFetch } from '../session';
import PhotoInput from '../PhotoInput';
import { Btn, usePopError, popInfo } from '../feedback';
import s from '../agent.module.css';

const COUNTIES = ['Nairobi', 'Mombasa', 'Kisumu', 'Nakuru', 'Uasin Gishu', 'Kiambu', 'Machakos', 'Nyeri', 'Meru', 'Kakamega'];
const EMPTY = { name: '', idNumber: '', dob: '', gender: '', borrowerType: '', phone: '', email: '', county: '', town: '', kinName: '', kinPhone: '', kinRelationship: '', consent: false };
const BORROWER_TYPES = ['Secured', 'Unsecured'];
const RELATIONSHIPS = ['Spouse', 'Parent', 'Sibling', 'Child', 'Relative', 'Friend', 'Other'];

export default function NewCustomer() {
  const router = useRouter();
  const { select, refresh } = useAgent();
  const [f, setF] = useState(EMPTY);
  const [photos, setPhotos] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });
  usePopError(error);
  const [checked, setChecked] = useState(false);
  const [existing, setExisting] = useState(null);

  const check = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { results } = await agentFetch(`search?q=${encodeURIComponent(f.idNumber)}`);
      const match = results.find((c) => c.idNumber === f.idNumber);
      setExisting(match || null);
      setChecked(!match);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      Object.entries({ ...f, ...photos }).forEach(([key, value]) => body.append(key, value));
      const { id, existing: found } = await agentFetch('customers', { method: 'POST', body });
      await refresh();
      if (found) popInfo(`${found.name} is already registered, so that customer was selected.`);
      select(found || { id, name: f.name, phone: f.phone, idNumber: f.idNumber, status: 'Needs device' });
      router.push('/agent/allocate');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const missing = !f.gender ? 'Choose the gender.'
    : !f.borrowerType ? 'Choose the borrower type.'
    : !photos.passport ? 'Add the customer passport photo.'
    : !photos.idFront ? 'Add the front photo of the ID card.'
    : !photos.idBack ? 'Add the back photo of the ID card.'
    : !f.consent && 'Tick the box to confirm the customer agrees.';

  const field = (key, label, props) => (
    <label className={s.field}>{label}
      <input className={s.input} value={f[key]} onChange={set(key)} required {...props} />
    </label>
  );

  if (!checked) {
    return (
      <Screen title="New customer">
        <form onSubmit={check}>
          <label className={s.field}>ID number
            <input className={s.input} inputMode="numeric" autoFocus value={f.idNumber}
              onChange={(e) => { setF({ ...f, idNumber: e.target.value.replace(/\D/g, '') }); setExisting(null); setError(''); }} />
          </label>
          {error && <p className={s.error}>{error}</p>}
          <Btn type="submit" busy={busy} why={f.idNumber.length < 5 && 'Enter the ID number (at least 5 digits).'}>{busy ? 'Checking…' : 'Continue'}</Btn>
        </form>
        {existing && (
          <div className={s.card} style={{ marginTop: 16 }}>
            <div className={s.cardHead}><h2>{existing.name}</h2><Badge status={existing.status} /></div>
            <p>{existing.phone} · ID {existing.idNumber}</p>
            <button type="button" className={s.outline} onClick={() => { select(existing); router.push('/agent/allocate'); }}>Select and allocate device</button>
          </div>
        )}
      </Screen>
    );
  }

  return (
    <Screen title="New customer" onBack={() => setChecked(false)}
      footer={<>
        {error && <p className={s.error}>{error}</p>}
        <Btn type="submit" form="kyc" busy={busy} why={missing}>{busy ? 'Saving…' : 'Save and allocate device'}</Btn>
      </>}>
      <form id="kyc" onSubmit={save}>
        {field('name', 'Full name')}
        {field('idNumber', 'ID number', { readOnly: true })}
        {field('dob', 'Date of birth', { type: 'date' })}
        <div className={s.field}>Gender
          <div className={s.split}>
            {['Male', 'Female'].map((g) => (
              <button type="button" key={g} className={f.gender === g ? s.toggleOn : s.toggle} onClick={() => setF({ ...f, gender: g })}>{g}</button>
            ))}
          </div>
        </div>
        <div className={s.field}>Borrower type
          <div className={s.split}>
            {BORROWER_TYPES.map((t) => (
              <button type="button" key={t} className={f.borrowerType === t ? s.toggleOn : s.toggle} onClick={() => setF({ ...f, borrowerType: t })}>{t}</button>
            ))}
          </div>
        </div>
        {field('phone', 'Phone number', { type: 'tel', placeholder: '07XX XXX XXX' })}
        {field('email', 'Email (optional)', { type: 'email', required: false })}
        <label className={s.field}>County
          <select className={s.input} value={f.county} onChange={set('county')} required>
            <option value="">Choose county</option>
            {COUNTIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {field('town', 'Town')}
        {field('kinName', 'Next of kin name')}
        {field('kinPhone', 'Next of kin number', { type: 'tel', placeholder: '07XX XXX XXX' })}
        <label className={s.field}>Relationship
          <select className={s.input} value={f.kinRelationship} onChange={set('kinRelationship')} required>
            <option value="">Choose relationship</option>
            {RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <PhotoInput label="Customer passport photo" value={photos.passport} onChange={(file) => setPhotos((p) => ({ ...p, passport: file }))} />
        <PhotoInput label="ID card: front" value={photos.idFront} onChange={(file) => setPhotos((p) => ({ ...p, idFront: file }))} />
        <PhotoInput label="ID card: back" value={photos.idBack} onChange={(file) => setPhotos((p) => ({ ...p, idBack: file }))} />
        <label className={s.consent}>
          <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
          <span>Customer agrees to the collection of their ID details and photos.</span>
        </label>
      </form>
    </Screen>
  );
}
