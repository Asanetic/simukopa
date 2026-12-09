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
  const note = decision === 'Remark';

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await mosyPostData({
      url: `${hiveRoutes.hiveBaseRoute}/api/dimev3/applications`,
      data: { id: row.location_id, decision, remark },
    }).catch((err) => ({ message: err.message }));
    setBusy(false);
    if (res?.status !== 'success') { setMessage(res?.message || 'Could not save the review.'); return; }
    closeMosyCard();
    onDone?.();
  };

  return (
    <form onSubmit={save} className="p-3">
      <p>{reject ? 'Reject application for' : note ? 'Add a remark for' : 'Approve and add to Issued Devices:'} <b>{row.name}</b></p>
      {!note && <div className="alert alert-info">The agent will be sent an SMS with this decision{reject ? ' and your reason' : ' and your note, if any'}.</div>}
      {row.review_remark && <div className="alert alert-secondary">Last remark: {row.review_remark}</div>}
      <textarea className="form-control mb-3" rows={3} required={reject || note} placeholder={reject ? 'Why is it rejected?' : note ? 'Remark' : 'Remark (optional)'}
        value={remark} onChange={(e) => setRemark(e.target.value)} />
      {message && <div className="alert alert-danger">{message}</div>}
      <div className="text-right">
        <button type="button" className="btn btn-link" onClick={() => closeMosyCard()}>Cancel</button>
        <button className={`btn ${reject ? 'btn-danger' : 'btn-success'}`} disabled={busy}>{busy ? 'Saving…' : reject ? 'Reject' : note ? 'Save remark' : 'Approve'}</button>
      </div>
    </form>
  );
}
