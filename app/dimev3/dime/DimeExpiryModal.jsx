'use client';
import { useEffect, useState } from 'react';
import DimeResultView from '../../integrations/dime/DimeResultView';
import { dimeGet, dimePost } from './dimeApi';
import { Chip, DimeLoading, DimeShell, Footer, Spinner } from './dimeUi';

// Sets the phone's expiry on PayTrigger (re-enrols the device) and saves it on the allocation.
export default function DimeExpiryModal({ deviceId, currentDate, onDone }) {
  const [context, setContext] = useState(null);
  const [expiryDate, setExpiryDate] = useState(String(currentDate || '').slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    dimeGet({ deviceId }).then((res) => (res?.status === 'success' ? setContext(res) : setError(res?.message || 'Could not load the device.')));
  }, [deviceId]);

  const send = async () => {
    setError(''); setOutcome(null); setBusy(true);
    const res = await dimePost({ action: 'setExpiry', deviceId, expiryDate });
    setBusy(false);
    if (res?.status !== 'success') { setError(res?.message || 'The request failed.'); return; }
    setOutcome(res.result);
    if (res.result?.ok) onDone?.();
  };

  if (!context) return <DimeLoading title="Set expiry" error={error} />;
  const { mode, imei, device } = context;

  return (
    <DimeShell icon="calendar" title="Set expiry" subtitle={`${device.model_name || 'Device'} · ${imei || 'IMEI missing'}`}>
      <div className="dui-chips">
        <Chip tone={mode.sample ? 'amber' : 'red'} dot>{mode.sample ? 'Sample mode · nothing changes on the phone' : 'Live mode · this changes the expiry on PayTrigger'}</Chip>
      </div>

      <span className="dui-label">New expiry date (end of day, East Africa Time)</span>
      <input type="date" className="dui-input" aria-label="Expiry date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />

      <button type="button" className="dui-btn dui-success" disabled={busy || !expiryDate} onClick={send}>Set expiry</button>
      <Footer />

      <div className="mt-3">
        {busy && <Spinner>Sending…</Spinner>}
        {error && <div className="alert alert-danger">{error}</div>}
        {outcome && (
          <div className={`alert ${outcome.ok ? 'alert-success' : 'alert-danger'}`}>
            {outcome.sample ? 'SAMPLE: nothing was sent to PayTrigger.' : outcome.ok ? `Expiry set to ${expiryDate} on PayTrigger.` : `Not changed: ${outcome.message}`}
          </div>
        )}
        {outcome && <DimeResultView result={outcome} label="Set expiry" />}
      </div>
    </DimeShell>
  );
}
