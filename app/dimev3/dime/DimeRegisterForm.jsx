'use client';
import { useState } from 'react';
import DimeResultView from '../../integrations/dime/DimeResultView';
import { confirmLive } from './confirmLive';
import { dimePost } from './dimeApi';
import { announce } from './announce';

const FIELDS = [
  ['first_name', 'First name', 'text', 30],
  ['middle_name', 'Middle name (optional)', 'text', 30],
  ['last_name', 'Last name', 'text', 30],
  ['id_number', 'ID number', 'text', 10],
  ['phone_number', 'Phone', 'tel', 15],
  ['email', 'Email (optional)', 'email', 100],
  ['date_of_birth', 'Date of birth', 'date'],
];
const REQUIRED = ['first_name', 'last_name', 'id_number', 'phone_number', 'date_of_birth', 'gender', 'borrower_type'];

// Starting values from a local client row (one "name" column -> first / middle / last).
export function registrationFromClient(client = {}) {
  const parts = String(client.name || '').trim().split(/\s+/).filter(Boolean);
  const gender = ['Male', 'Female'].find((g) => g.toLowerCase() === String(client.gender || '').toLowerCase());
  return {
    first_name: parts[0] || '',
    middle_name: parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
    last_name: parts.length > 1 ? parts[parts.length - 1] : '',
    id_number: client.national_id_number || '',
    phone_number: client.phone || '',
    email: client.email || '',
    date_of_birth: String(client.date_of_birth || '').slice(0, 10),
    gender: gender || '',
    borrower_type: ['Secured', 'Unsecured'].includes(client.borrower_type) ? client.borrower_type : '',
  };
}

// What was typed in the customer search -> a head start on the form.
export function registrationFromTerm(term) {
  const text = String(term || '').trim();
  const digits = text.replace(/[\s+-]/g, '');
  if (!/^\d+$/.test(digits)) return registrationFromClient({ name: text });
  return registrationFromClient(digits.length >= 10 ? { phone: digits } : { national_id_number: digits });
}

// Registers a customer on Dime (or just marks them synced if Dime already has them).
export default function DimeRegisterForm({ initial, clientId = '', sample, onDone }) {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState(null);
  const [error, setError] = useState('');

  const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));
  const missing = REQUIRED.some((key) => !String(values[key] || '').trim());

  const submit = async () => {
    if (!sample && !(await confirmLive(`LIVE: register ${values.first_name} ${values.last_name} (ID ${values.id_number}) on Dime? It cannot be edited from here afterwards.`))) return;
    setBusy(true); setError(''); setReply(null);
    const res = await dimePost({ action: 'register', clientId, customer: values });
    setBusy(false);
    if (res?.status !== 'success') {
      const message = res?.message || 'The request failed.';
      setError(message);
      announce('fail', `Customer not created. ${message}`);
      return;
    }
    setReply(res);
    if (res.synced) announce('ok', res.note || 'Customer created.');
    else if (res.result?.ok) announce('warn', res.note || 'Sample only: no customer was created.');
    else announce('fail', `Customer not created. ${res.result?.message || res.note || ''}`);
    if (res.synced) onDone?.(res.customer);
  };

  return (
    <div className="mt-2">
      {sample && <div className="dui-note">Sample mode: a new customer is not sent to Dime and nothing is marked synced.</div>}
      <div className="dui-grid">
        {FIELDS.map(([key, label, type, maxLength]) => (
          <div key={key}>
            <label>{label}</label>
            <input type={type} className="dui-input" aria-label={label} maxLength={maxLength} value={values[key]} onChange={(e) => set(key, e.target.value)} />
          </div>
        ))}
        <div>
          <label>Gender</label>
          <select className="dui-input" aria-label="Gender" value={values.gender} onChange={(e) => set('gender', e.target.value)}>
            <option value="">Select</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
        </div>
        <div>
          <label>Borrower type</label>
          <select className="dui-input" aria-label="Borrower type" value={values.borrower_type || ''} onChange={(e) => set('borrower_type', e.target.value)}>
            <option value="">Select</option>
            <option value="Secured">Secured</option>
            <option value="Unsecured">Unsecured</option>
          </select>
        </div>
      </div>
      <button type="button" className="dui-btn mb-2" disabled={busy || missing || !!reply?.synced} onClick={submit}>
        <i className={`fa fa-${busy ? 'spinner fa-spin' : 'cloud-upload'} mr-1`} /> Register on Dime
      </button>
      {error && <div className="alert alert-danger">{error}</div>}
      {reply?.note && <div className={`alert ${reply.synced ? 'alert-success' : 'alert-warning'}`}>{reply.note}</div>}
      <DimeResultView result={reply?.result} label="Registration" />
    </div>
  );
}
