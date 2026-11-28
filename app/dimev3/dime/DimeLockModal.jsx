'use client';
import { useEffect, useRef, useState } from 'react';
import DimeResultView, { Details } from '../../integrations/dime/DimeResultView';
import { dimeGet, dimePost } from './dimeApi';
import { Avatar, Chip, DimeLoading, DimeShell, Footer, Spinner } from './dimeUi';

const CHECKS = 3;        // state checks after sending
const WAIT_MS = 8000;    // between checks (live only)

function Verdict({ verdict, flag, sample }) {
  const tone = verdict.applied ? 'alert-success' : 'alert-warning';
  return (
    <div className={`alert ${tone}`}>
      <h6 className="mb-1">
        {sample ? 'SAMPLE: nothing was sent to the phone'
          : verdict.applied === null ? `${flag}: cannot tell whether the phone applied it`
            : verdict.applied ? `${flag} APPLIED ON THE PHONE` : `${flag} NOT APPLIED ON THE PHONE (yet)`}
      </h6>
      <div>{verdict.headline}</div>
    </div>
  );
}

export default function DimeLockModal({ deviceId, flag, onDone }) {
  const [context, setContext] = useState(null);
  const [reason, setReason] = useState(flag === 'LOCK' ? 'Payment overdue' : 'Payment received');
  const [progress, setProgress] = useState('');
  const [sent, setSent] = useState(null);   // toggle result
  const [state, setState] = useState(null); // { result, verdict }
  const [error, setError] = useState('');
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    dimeGet({ deviceId }).then((res) => (res?.status === 'success' ? setContext(res) : setError(res?.message || 'Could not load the device.')));
    return () => { open.current = false; }; // stops polling when the popup closes
  }, [deviceId]);

  // Reads the phone state until it applied the request or the tries run out.
  const check = async (sample) => {
    for (let n = 1; n <= (sample ? 1 : CHECKS) && open.current; n += 1) {
      if (!sample) {
        setProgress(`Checking the phone (${n} of ${CHECKS})…`);
        await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      }
      const res = await dimePost({ action: 'state', deviceId, flag });
      if (res?.status !== 'success') { setError(res?.message || 'Could not read the phone state.'); break; }
      setState(res);
      if (!res.result.ok || res.verdict?.applied) break;
    }
    setProgress('');
    onDone?.();
  };

  const send = async () => {
    setError(''); setState(null); setSent(null); setProgress(`Sending ${flag}…`);
    const res = await dimePost({ action: 'toggle', deviceId, flag, reason });
    if (res?.status !== 'success') { setProgress(''); setError(res?.message || 'The request failed.'); return; }
    setSent(res.result);
    if (res.result.ok) await check(res.result.sample);
    else setProgress('');
  };

  const title = flag === 'LOCK' ? 'Lock device' : 'Unlock device';
  if (!context) return <DimeLoading title={title} error={error} />;

  const { mode, client, imei, device } = context;

  return (
    <DimeShell icon={flag === 'LOCK' ? 'lock' : 'unlock'} title={title} subtitle={`${device.model_name || 'Device'} · ${imei || 'IMEI missing'}`}>
      <div className="dui-chips">
        <Chip tone={mode.sample ? 'amber' : 'red'} dot>{mode.sample ? 'Sample mode · nothing changes on the phone' : `Live mode · this will ${flag} the phone`}</Chip>
      </div>

      {client && (
        <>
          <span className="dui-label">Customer</span>
          <div className="dui-person">
            <Avatar name={client.name} dark />
            <span className="dui-grow"><b>{client.name}</b><small>ID {client.national_id_number || 'missing'}</small></span>
          </div>
        </>
      )}

      <span className="dui-label">Reason</span>
      <input type="text" className="dui-input" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />

      <button type="button" className={`dui-btn ${flag === 'LOCK' ? 'dui-danger' : 'dui-success'}`} disabled={!!progress} onClick={send}>Send {flag}</button>
      <Footer hint={sent?.ok && !progress && <button type="button" className="dui-link" onClick={() => check(sent.sample)}>Check again</button>} />

      <div className="mt-3">
        {progress && <Spinner>{progress}</Spinner>}
        {error && <div className="alert alert-danger">{error}</div>}
        {sent && !sent.ok && <div className="alert alert-danger">REJECTED by the server. The phone was not changed.</div>}
        {state?.verdict && <Verdict verdict={state.verdict} flag={flag} sample={state.result.sample} />}
        {sent && !sent.ok && <div className="small mb-2" style={{ wordBreak: 'break-word' }}>{sent.message}</div>}
        {sent && (
          <Details key={flag}>
            {state?.verdict?.details.map(([label, value]) => <div key={label} className="small"><b>{label}:</b> {value}</div>)}
            {state?.verdict?.reasons.length > 0 && <ul className="small mt-2">{state.verdict.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            <DimeResultView result={sent} label={`${flag} request`} expanded />
            <DimeResultView result={state?.result} label="Device state" expanded />
          </Details>
        )}
      </div>
    </DimeShell>
  );
}
