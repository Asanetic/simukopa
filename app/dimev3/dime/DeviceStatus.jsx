'use client';
import { useEffect, useState } from 'react';
import { dimePost } from './dimeApi';
import { closeDimeCard } from './dimeUi';

// What PayTrigger and the phone report right now.
export default function DeviceStatus({ deviceId, onDone }) {
  const [res, setRes] = useState(null);

  useEffect(() => {
    dimePost({ action: 'state', deviceId }).then((reply) => { setRes(reply); if (reply?.result?.ok) onDone?.(); });
  }, [deviceId]);

  const close = (
    <div className="text-right">
      <button type="button" className="btn btn-secondary" onClick={closeDimeCard}>Close</button>
    </div>
  );
  if (!res) return <div className="p-3">Checking PayTrigger…{close}</div>;
  if (!res.result?.ok) return <div className="p-3"><div className="alert alert-danger">{res.result?.message || res.message || 'Could not read the device.'}</div>{close}</div>;

  const v = res.verdict;
  return (
    <div className="p-3">
      {res.result.sample && <div className="alert alert-warning">SAMPLE MODE: this is not the real phone.</div>}
      <div className="alert alert-info"><b>{v.headline}</b></div>
      <table className="table table-sm">
        <tbody>{v.details.map(([label, value]) => <tr key={label}><th>{label}</th><td>{value}</td></tr>)}</tbody>
      </table>
      {v.reasons.map((reason) => <p key={reason} className="small mb-1">{reason}</p>)}
      {close}
    </div>
  );
}
