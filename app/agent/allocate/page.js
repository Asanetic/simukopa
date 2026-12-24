'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FiCheck } from 'react-icons/fi';
import { Screen, Rows, Badge, ScanBox } from '../ui';
import OcrScanner, { extractImeis } from '../../components/OcrScanner';
import CustomerSearch from '../CustomerSearch';
import PhotoPicker from '../PhotoPicker';
import PhotoInput from '../PhotoInput';
import YesNo, { CHECKS } from '../YesNo';
import LoanStep from '../LoanStep';
import { quote, upfront, schedule, PROCESSING_FEE } from '../quote';
import { useAgent, ksh } from '../store';
import { agentFetch } from '../session';
import { Btn, usePopError } from '../feedback';
import { confirmLive } from '../../dimev3/dime/confirmLive';
import s from '../agent.module.css';
import { openSecurityPluginCard } from '../../components/SecurityPluginCard';

const STEPS = ['Device', 'Loan', 'Payment', 'Photos', 'Confirm'];
const TITLES = ['Allocate device', 'Loan application', 'Payment', 'Take photos', 'Confirm and issue'];
const termRows = (t) => {
  const total = t.total + PROCESSING_FEE;
  const { daily, weekly } = schedule(total, t.months);
  return [['Rate per month', `${t.ratePerMonth}%`], ['Term', `${t.months} months`], ['Total payable (with fee)', ksh(total)], ['Daily', ksh(daily)], ['Weekly', ksh(weekly)]];
};

export default function Allocate() {
  const router = useRouter();
  const { selected: customer, select, refresh } = useAgent();
  const [step, setStep] = useState(0);
  const [imei, setImei] = useState('');
  const [scanning, setScanning] = useState(false);
  const [shot, setShot] = useState(null);
  const [product, setProduct] = useState(null);
  const [found, setFound] = useState(false);
  const [loan, setLoan] = useState({ product: null, amount: '' });
  const [code, setCode] = useState('');
  const [paid, setPaid] = useState('');
  const [photos, setPhotos] = useState({});
  const [checks, setChecks] = useState({});
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  usePopError(error);
  const terms = loan.product ? quote(loan.product.settings, loan.amount) : null;
  const loanReady = terms && Number(loan.amount) >= terms.minimum;
  const fees = upfront(product?.price);
  const paymentReady = code.length === 10 && Number(paid) >= fees.due;

  const run = async (work) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const find = (value) => run(async () => {
    setImei(value);
    const res = await agentFetch(`device?imei=${value}`);
    setProduct(res.product);
    setFound(true);
  });
  const issue = async () => (await confirmLive(`Send for review: a ${loan.product.name} loan of ${ksh(loan.amount)} for ${customer.name}? It will be reviewed by the back office before approval.`)) && run(async () => {
    const body = new FormData();
    Object.entries({
      clientId: customer.id, imei, productId: loan.product.id, productName: loan.product.name, amount: loan.amount,
      mpesaCode: code, amountPaid: paid, ...checks, notes, ...photos,
    }).forEach(([key, value]) => body.append(key, value));
    const res = await agentFetch('allocate', { method: 'POST', body });
    setDone({ ...res, customer: customer.name });
    select(null);
    await refresh();
  });

  if (done) {
    const p = done.product;
    return (
      <Screen title="Application"
        footer={<>
          <button className={s.primary} onClick={() => router.push('/agent/customers')}>Back to my customers</button>
          <button className={s.outline} onClick={() => router.push('/agent/history')}>View application history</button>
        </>}>
        <div className={s.success}>
          <div className={s.tick}><FiCheck /></div>
          <h2>{done.pending ? 'Issued: loan pending approval' : 'Device issued'}</h2>
          <p>{done.enrolled ? 'The phone is enrolled.' : 'Enrolling the phone FAILED. Do not apply again; contact support to enroll it.'}</p>
          <button type="button" className={s.text} onClick={openSecurityPluginCard}>Install security plugin</button>
          {done.sample && <p className={s.error}>SAMPLE MODE: nothing was sent to Dime.</p>}
        </div>
        <div className={s.card}>
          <Rows items={[['Reference', done.ref], ['Customer', done.customer], ['Device', p.name], ['IMEI', p.imei], ...termRows(done.terms),
            ['Deposit', ksh(done.deposit)], ['Processing fee', ksh(done.fee)], ['Amount paid', ksh(done.paid)], ['Next expiry', done.expiresOn], ['Status', <Badge key="s" status="Issued" />]]} />
        </div>
      </Screen>
    );
  }

  if (!customer) {
    return (
      <Screen title="Allocate device"
        footer={<button className={s.primary} onClick={() => router.push('/agent/new')}>+ Add new customer</button>}>
        <p className={s.stepText}>Choose a customer</p>
        <CustomerSearch onSelect={select} />
      </Screen>
    );
  }

  const next = (to, why) => <Btn key={to} why={why} onClick={() => setStep(to)}>Continue</Btn>;
  const back = () => { setError(''); if (step) setStep(step - 1); else select(null); };
  const button = [
    null,
    next(2, !loan.product ? 'Pick a loan product first.' : !terms ? 'Enter the loan amount.' : !loanReady && `The minimum loan is ${ksh(terms.minimum)}.`),
    next(3, !paymentReady && `Enter the 10-character M-Pesa code and at least ${ksh(fees.due)} paid.`),
    next(4, CHECKS.some(([key]) => !checks[key]) ? 'Answer the next of kin and M-Pesa statement questions.' : !photos.boxPhoto ? 'Take the photo of the phone box with the IMEI.' : !photos.customerPhoto && 'Take the photo of the customer holding the phone and ID card.'),
    <button key="issue" className={s.primary} disabled={busy} onClick={issue}>{busy ? 'Sending for review…' : 'Send for review'}</button>,
  ][step];

  return (
    <Screen title={TITLES[step]} onBack={back} footer={button}>
      <div className={s.progress}>{STEPS.map((n, i) => <i key={n} className={i <= step ? s.on : ''} />)}</div>
      <p className={s.stepText}>Step {step + 1} of {STEPS.length} · {STEPS[step]} · {customer.name}</p>
      {error && <p className={s.error}>{error}</p>}

      {step === 0 && (
        <form onSubmit={(e) => { e.preventDefault(); find(imei); }}>
          <ScanBox title="Scan IMEI from a photo" hint="Dial *#06# or photograph the box label" onClick={() => { setError(''); setShot(null); setScanning(true); }} />
          <label className={s.field}>IMEI (15 digits)
            <input className={s.input} inputMode="numeric" maxLength={15} value={imei} onChange={(e) => { setImei(e.target.value.replace(/\D/g, '')); setError(''); }} />
          </label>
          <button type="button" className={s.text} onClick={openSecurityPluginCard}>Install security plugin</button>
          <Btn type="submit" busy={busy} why={imei.length !== 15 && `Enter all 15 digits of the IMEI (${imei.length} so far).`}>{busy ? 'Searching…' : 'Search'}</Btn>
        </form>
      )}

      {step === 1 && (
        <>
          <LoanStep loan={loan} onChange={setLoan} />
          {terms && <div className={s.card}><Rows items={termRows(terms)} /></div>}
          {terms && !loanReady && <p className={s.error}>The minimum loan is {ksh(terms.minimum)}.</p>}
          {loan.product && !terms && <p className={s.stepText}>Enter an amount to see the repayments.</p>}
        </>
      )}

      {step === 2 && (
        <>
          <div className={s.card}>
            <Rows items={[['Device', product.name], ['Cash price', ksh(product.price)], ['Deposit (20%)', ksh(fees.deposit)], ['Loan amount', ksh(loan.amount)]]} />
          </div>
          <div className={s.card}>
            <Rows items={[['To pay now (deposit)', ksh(fees.due)], ['Processing fee (added to total repaid)', ksh(fees.fee)]]} />
          </div>
          <label className={s.field}>M-Pesa code
            <input className={s.input} maxLength={10} placeholder="10 characters" value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          </label>
          <label className={s.field}>Amount paid (KSh)
            <input className={s.input} type="number" min={fees.due} placeholder={`At least ${fees.due}`} value={paid} onChange={(e) => setPaid(e.target.value)} />
          </label>
          <label className={s.field}>Payday / notes (optional)
            <input className={s.input} maxLength={255} placeholder="e.g. payday Thursdays" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </>
      )}

      {step === 3 && (
        <>
          {CHECKS.map(([key, label]) => (
            <YesNo key={key} label={label} value={checks[key]} onChange={(value) => setChecks((c) => ({ ...c, [key]: value }))} />
          ))}
          <PhotoInput label="Phone box with IMEI" value={photos.boxPhoto} onChange={(file) => setPhotos((p) => ({ ...p, boxPhoto: file }))} />
          <PhotoInput label="Customer holding the phone and ID card" value={photos.customerPhoto} onChange={(file) => setPhotos((p) => ({ ...p, customerPhoto: file }))} />
        </>
      )}

      {step === 4 && (
        <>
          <div className={s.card}>
            <Rows items={[['Customer', customer.name], ['ID number', customer.idNumber], ['Phone', customer.phone]]} />
          </div>
          <div className={s.card}>
            <Rows items={[['Device', product.name], ['IMEI', product.imei], ['Loan product', loan.product.name], ['Loan amount', ksh(loan.amount)], ...termRows(terms)]} />
          </div>
          <div className={s.card}>
            <Rows items={[['Deposit (20%)', ksh(fees.deposit)], ['Processing fee (added to total repaid)', ksh(fees.fee)], ['M-Pesa code', code], ['Amount paid', ksh(paid)],
              ['Next of kin', checks.nextOfKin], ['M-Pesa statement', checks.mpesaStatement], ['Notes', notes || '-']]} />
          </div>
        </>
      )}

      {scanning && (
        <div className={`${s.overlay} ${s.bottom}`} onClick={() => setScanning(false)}>
          <div className={s.sheet} onClick={(e) => e.stopPropagation()}>
            {/* same Tesseract reader the back office uses for device IMEIs */}
            <PhotoPicker onFile={setShot} />
            <OcrScanner initialFile={shot} extract={extractImeis} labels={['IMEI 1', 'IMEI 2']} applyLabel="Search this IMEI"
              onApply={([first]) => { setScanning(false); find(String(first || '').replace(/\D/g, '')); }} />
            <button type="button" className={s.text} onClick={() => setScanning(false)}>Cancel</button>
          </div>
        </div>
      )}

      {found && (
        <div className={`${s.overlay} ${s.bottom}`} onClick={() => setFound(false)}>
          <div className={s.sheet} onClick={(e) => e.stopPropagation()}>
            <span className={`${s.badge} ${s.green}`}>Product found</span>
            <h2>{product.name}</h2>
            <p>IMEI {product.imei}</p>
            <div className={s.highlight}><Rows items={[['Cash price', ksh(product.price)]]} /></div>
            <button className={s.primary} onClick={() => { setFound(false); setPhotos({}); setChecks({}); setNotes(''); setLoan({ product: null, amount: upfront(product.price).loan }); setStep(1); }}>Select this device</button>
            <button className={s.text} onClick={() => { setFound(false); setImei(''); }}>Not this one</button>
          </div>
        </div>
      )}
    </Screen>
  );
}
