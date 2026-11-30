'use client';
import { useState } from 'react';
import { mosyPostData } from '../../../MosyUtils/hiveUtils';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import { closeMosyCard } from '../../../components/MosyCard';

export default function ReviewForm({ row, decision, onDone }) {
  const [remark, setRemark] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const reject = decision === 'Rejected';

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await mosyPostData({
      url: `${hiveRoutes.hiveBaseRoute}/api/dimev3/devicesallocations/review`,
      data: { location_id: row.location_id, decision, remark },
    }).catch((err) => ({ message: err.message }));
    setBusy(false);
    if (res?.status !== 'success') { setMessage(res?.message || 'Could not save the review.'); return; }
    closeMosyCard();
    onDone?.();
  };

  return (
    <form onSubmit={save} className="p-3">
      <p>{reject ? 'Tell the agent what to correct.' : 'Approve this application?'} <b>{row.name}</b></p>
      {row.review_remark && <div className="alert alert-secondary">Last remark: {row.review_remark}</div>}
      <textarea className="form-control mb-3" rows={3} required={reject} placeholder={reject ? 'Why is it rejected?' : 'Remark (optional)'}
        value={remark} onChange={(e) => setRemark(e.target.value)} />
      {message && <div className="alert alert-danger">{message}</div>}
      <div className="text-right">
        <button type="button" className="btn btn-link" onClick={() => closeMosyCard()}>Cancel</button>
        <button className={`btn ${reject ? 'btn-danger' : 'btn-success'}`} disabled={busy}>{busy ? 'Saving…' : reject ? 'Reject' : 'Approve'}</button>
      </div>
    </form>
  );
}
