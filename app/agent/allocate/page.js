'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FiCheck } from 'react-icons/fi';
import { Screen, Rows, Badge, ScanBox } from '../ui';
import OcrScanner, { extractImeis } from '../../components/OcrScanner';
import PhotoInput from '../PhotoInput';
import { useAgent, ksh } from '../store';
import { agentFetch } from '../session';
import s from '../agent.module.css';

const STEPS = ['Device', 'Deposit', 'Photos', 'Confirm'];
const TITLES = ['Allocate device', 'Collect deposit', 'Take photos', 'Confirm and issue'];
const PERIOD = { MONTHLY: ['Monthly', 'months'], WEEKLY: ['Weekly', 'weeks'], DAILY: ['Daily', 'days'] };
const instalment = (p) => {
  const [every, unit] = PERIOD[p.frequency] || PERIOD.MONTHLY;
  return [`${every}, ${p.count} ${unit}`, ksh(p.installment)];
};

export default function Allocate() {
  const router = useRouter();
  const { customers, selectedId, select, refresh } = useAgent();
  const [step, setStep] = useState(0);
  const [imei, setImei] = useState('');
  const [scanning, setScanning] = useState(false);
  const [product, setProduct] = useState(null);
  const [found, setFound] = useState(false);
  const [code, setCode] = useState('');
  const [done, setDone] = useState(null);
  const [photos, setPhotos] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const customer = customers.find((c) => c.id === selectedId);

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
  const issue = () => run(async () => {
    const body = new FormData();
      Object.entries({ clientId: customer.id, imei, mpesaCode: code, ...photos }).forEach(([key, value]) => body.append(key, value));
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
          <h2>Device issued</h2>
        </div>
        <div className={s.card}>
          <Rows items={[['Reference', done.ref], ['Customer', done.customer], ['Device', p.name], ['IMEI', p.imei],
            instalment(p), ['Status', <Badge key="s" status="Issued" />]]} />
        </div>
      </Screen>
    );
  }

  if (!customer) {
    const waiting = customers.filter((c) => c.status !== 'Issued' && `${c.name} ${c.phone} ${c.idNumber}`.toLowerCase().includes(q.trim().toLowerCase()));
    return (
      <Screen title="Allocate device">
        <p className={s.stepText}>Choose a customer</p>
        <input className={`${s.input} ${s.search}`} placeholder="Search name, phone or ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <br />
        {waiting.map((c) => (
          <button className={`${s.card} ${s.pick}`} key={c.id} onClick={() => select(c.id)}>
            <h2>{c.name}</h2><p>{c.phone} · ID {c.idNumber}</p>
          </button>
        ))}
        {!waiting.length && <p className={s.empty}>{q ? 'No match.' : 'No customers need a device.'}</p>}
      </Screen>
    );
  }

  const back = () => { setError(''); if (step) setStep(step - 1); else select(null); };
  const button = [
    null,
    <button key="next" className={s.primary} disabled={code.length !== 10} onClick={() => setStep(2)}>Continue</button>,
    <button key="photos" className={s.primary} disabled={!photos.boxPhoto || !photos.customerPhoto} onClick={() => setStep(3)}>Continue</button>,
    <button key="issue" className={s.primary} disabled={busy} onClick={issue}>{busy ? 'Issuing…' : 'Issue device'}</button>,
  ][step];

  return (
    <Screen title={TITLES[step]} onBack={back} footer={button}>
      <div className={s.progress}>{STEPS.map((n, i) => <i key={n} className={i <= step ? s.on : ''} />)}</div>
      <p className={s.stepText}>Step {step + 1} of {STEPS.length} · {STEPS[step]} · {customer.name}</p>
      {error && <p className={s.error}>{error}</p>}

      {step === 0 && (
        <form onSubmit={(e) => { e.preventDefault(); find(imei); }}>
          <ScanBox title="Scan IMEI from a photo" hint="Dial *#06# or photograph the box label" onClick={() => { setError(''); setScanning(true); }} />
          <label className={s.field}>IMEI (15 digits)
            <input className={s.input} inputMode="numeric" maxLength={15} value={imei} onChange={(e) => { setImei(e.target.value.replace(/D/g, '')); setError(''); }} />
          </label>
          <button className={s.primary} disabled={busy || imei.length !== 15}>{busy ? 'Searching…' : 'Search'}</button>
        </form>
      )}

      {step === 1 && (
        <>
          <div className={s.card}>
            <Rows items={[['Device', product.name], ['Deposit to collect', ksh(product.deposit)]]} />
          </div>
          <label className={s.field}>M-Pesa code
            <input className={s.input} maxLength={10} placeholder="10 characters" value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          </label>
        </>
      )}

      {step === 2 && (
        <>
          <PhotoInput label="Phone box with IMEI" value={photos.boxPhoto} onChange={(file) => setPhotos((p) => ({ ...p, boxPhoto: file }))} />
          <PhotoInput label="Customer holding the phone and ID card" value={photos.customerPhoto} onChange={(file) => setPhotos((p) => ({ ...p, customerPhoto: file }))} />
        </>
      )}

      {step === 3 && (
        <>
          <div className={s.card}>
            <Rows items={[['Customer', customer.name], ['ID number', customer.idNumber], ['Phone', customer.phone]]} />
          </div>
          <div className={s.card}>
            <Rows items={[['Device', product.name], ['IMEI', product.imei], ['Deposit', ksh(product.deposit)], ['M-Pesa code', code], instalment(product)]} />
          </div>
        </>
      )}

      {scanning && (
        <div className={`${s.overlay} ${s.bottom}`} onClick={() => setScanning(false)}>
          <div className={s.sheet} onClick={(e) => e.stopPropagation()}>
            {/* same Tesseract reader the back office uses for device IMEIs */}
            <OcrScanner extract={extractImeis} labels={['IMEI 1', 'IMEI 2']} applyLabel="Search this IMEI"
              onApply={([first]) => { setScanning(false); find(String(first || '').replace(/D/g, '')); }} />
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
            <Rows items={[['Cash price', ksh(product.price)], ['Deposit now', ksh(product.deposit)], ['Total after deposit', ksh(product.total - product.deposit)]]} />
            <div className={s.highlight}><Rows items={[instalment(product)]} /></div>
            <button className={s.primary} onClick={() => { setFound(false); setPhotos({}); setStep(1); }}>Select this device</button>
            <button className={s.text} onClick={() => { setFound(false); setImei(''); }}>Not this one</button>
          </div>
        </div>
      )}
    </Screen>
  );
}
