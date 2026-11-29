'use client';
import { useState } from 'react';
import { mosyPostData } from '../../../MosyUtils/hiveUtils';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';

export default function SetPasswordForm({ agent }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await mosyPostData({
      url: `${hiveRoutes.hiveBaseRoute}/api/dimev3/agents/password`,
      data: { record_id: agent.record_id, password },
    }).catch((err) => ({ message: err.message }));
    setMessage(res?.message || 'Could not save the password.');
    if (res?.status === 'success') setPassword('');
    setBusy(false);
  };

  return (
    <form onSubmit={save} className="p-3">
      <p>New password / PIN for <b>{agent.name}</b></p>
      <input type="password" className="form-control mb-3" autoComplete="new-password" minLength={4} required
        value={password} onChange={(e) => setPassword(e.target.value)} />
      {message && <div className="alert alert-info">{message}</div>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
    </form>
  );
}
