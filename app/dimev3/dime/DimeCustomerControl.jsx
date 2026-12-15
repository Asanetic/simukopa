'use client';
import { useState } from 'react';
import DimeResultView from '../../integrations/dime/DimeResultView';
import { dimePost } from './dimeApi';
import { Chip, DimeShell, Footer, Spinner } from './dimeUi';

const MODES = {
  freeze: { icon: 'pause-circle', title: 'Freeze customer', send: 'Freeze customer', tone: 'dui-danger', hint: 'Blocks new borrowing on Dime. Existing loans are not changed.' },
  unfreeze: { icon: 'play-circle', title: 'Unfreeze customer', send: 'Unfreeze customer', tone: 'dui-success', hint: 'Removes the borrowing freeze. Eligibility and loan limit still apply.' },
  loanLimit: { icon: 'sliders', title: 'Adjust loan limit', send: 'Set loan limit', tone: 'dui-success', hint: 'The new absolute limit in KES, not an increment. For a customer with active loans, enter the new amount plus what they already owe.' },
};

// mode: 'freeze' | 'unfreeze' | 'loanLimit'. The server reads the ID number from the client record.
export default function DimeCustomerControl({ mode, client, sample, onDone }) {
  const [reason, setReason] = useState('');
  const [loanLimit, setLoanLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState(null);
  const copy = MODES[mode];

  const send = async () => {
    setError(''); setOutcome(null); setBusy(true);
    const res = await dimePost({ action: mode, clientId: client.client_id, reason, loanLimit });
    setBusy(false);
    if (res?.status !== 'success') { setError(res?.message || 'The request failed.'); return; }
    setOutcome(res);
    if (res.result?.ok) onDone?.();
  };

  return (
    <DimeShell icon={copy.icon} title={copy.title} subtitle={`${client.name || 'Customer'} · ID ${client.national_id_number || 'missing'}`}>
      <div className="dui-chips">
        <Chip tone={sample ? 'amber' : 'red'} dot>{sample ? 'Sample mode · nothing is sent to Dime' : 'Live mode · this changes the customer on Dime'}</Chip>
      </div>
      <div className="small mb-2">{copy.hint}</div>

      {mode === 'freeze' && (
        <>
          <span className="dui-label">Reason</span>
          <input type="text" className="dui-input" aria-label="Reason" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
        </>
      )}
      {mode === 'loanLimit' && (
        <>
          <span className="dui-label">New loan limit (KES)</span>
          <input type="number" min="0" step="0.01" className="dui-input" aria-label="New loan limit" value={loanLimit} onChange={(e) => setLoanLimit(e.target.value)} />
        </>
      )}

      <button type="button" className={`dui-btn ${copy.tone}`} disabled={busy} onClick={send}>{copy.send}</button>
      <Footer />

      <div className="mt-3">
        {busy && <Spinner>Sending…</Spinner>}
        {error && <div className="alert alert-danger">{error}</div>}
        {outcome && (
          <div className={`alert ${outcome.result?.ok ? 'alert-success' : 'alert-danger'}`}>
            {outcome.result?.ok ? outcome.note : `${outcome.note} ${outcome.result?.message || ''}`}
          </div>
        )}
        {outcome && <DimeResultView result={outcome.result} label={copy.title} />}
      </div>
    </DimeShell>
  );
}
