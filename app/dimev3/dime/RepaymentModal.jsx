'use client';
import { useEffect, useState } from 'react';
import { repaymentGet, repaymentPost } from './dimeApi';
import { Chip, DimeLoading, DimeShell, Footer, Spinner } from './dimeUi';

const money = (value) => `KES ${Number(value || 0).toLocaleString()}`;

// Records a repayment by hand for a loan. Opened from a device, an allocation or a client:
// `source` is { loanId } or { deviceId } or { clientId }, and the screen lists the loans that still owe money.
export default function RepaymentModal({ source, title, onDone }) {
  const [loans, setLoans] = useState(null);
  const [paymentModes, setPaymentModes] = useState([]);
  const [loanId, setLoanId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');

  useEffect(() => {
    repaymentGet(source).then((res) => {
      if (res?.status !== 'success') { setError(res?.message || 'Could not load the loans.'); return; }
      setLoans(res.loans);
      setPaymentModes(res.paymentModes);
      setLoanId(res.loans[0]?.loan_id || '');
    });
  }, [source]);

  const save = async () => {
    setError(''); setBusy(true);
    const res = await repaymentPost({ loanId, amount, paymentMode, referenceNumber });
    setBusy(false);
    if (res?.status !== 'success') { setError(res?.message || 'The repayment could not be saved.'); return; }
    setSavedMessage(res.message);
    onDone?.();
  };

  if (!loans) return <DimeLoading title="Add repayment" error={error} />;
  const loan = loans.find((open) => open.loan_id === loanId);

  return (
    <DimeShell icon="money" title="Add repayment" subtitle={title}>
      {!loans.length && <div className="alert alert-info">There is no unpaid loan here, so there is nothing to pay.</div>}

      {loans.length > 1 && (
        <>
          <span className="dui-label">Which loan?</span>
          <select className="dui-input" aria-label="Loan" value={loanId} onChange={(e) => setLoanId(e.target.value)}>
            {loans.map((open) => <option key={open.loan_id} value={open.loan_id}>{open.client_name || open.loan_id} · balance {money(open.balance)}</option>)}
          </select>
        </>
      )}

      {loan && (
        <div className="dui-chips">
          <Chip tone="amber">Balance {money(loan.balance)}</Chip>
          <Chip tone="grey">Installment {money(loan.installment_amount)}</Chip>
          <Chip tone="grey">Expires {loan.expiry_date || 'not set'}</Chip>
        </div>
      )}

      {loan && !savedMessage && (
        <>
          <span className="dui-label">Amount paid (KES)</span>
          <input type="number" min="0" step="0.01" className="dui-input" aria-label="Amount paid" value={amount} onChange={(e) => setAmount(e.target.value)} />

          <span className="dui-label">How did they pay?</span>
          <select className="dui-input" aria-label="Payment type" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
            {paymentModes.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
          </select>

          <span className="dui-label">Receipt or reference (optional)</span>
          <input type="text" className="dui-input" aria-label="Reference" maxLength={100} value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} />

          <div className="small mt-2">Paying at least one installment moves the phone's expiry forward and unlocks it. The customer is sent a text with the new balance.</div>
          <button type="button" className="dui-btn dui-success" disabled={busy || !(Number(amount) > 0)} onClick={save}>Save repayment</button>
        </>
      )}
      <Footer />

      <div className="mt-3">
        {busy && <Spinner>Saving…</Spinner>}
        {error && <div className="alert alert-danger">{error}</div>}
        {savedMessage && <div className="alert alert-success">{savedMessage}</div>}
      </div>
    </DimeShell>
  );
}
