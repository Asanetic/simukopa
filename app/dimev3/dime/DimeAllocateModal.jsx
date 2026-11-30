'use client';
import { useEffect, useState } from 'react';
import DimeResultView from '../../integrations/dime/DimeResultView';
import { confirmLive } from './confirmLive';
import { announce } from './announce';
import { eatDateTime } from '../../integrations/dime/interpret';
import { dimeGet, dimePost } from './dimeApi';
import { DEFAULT_PRODUCT, pickDefault } from '../../agent/quote';
import DimeRegisterForm, { registrationFromTerm } from './DimeRegisterForm';
import { Avatar, Chip, DimeLoading, DimeShell, Footer, SearchBox, Spinner } from './dimeUi';

// Searches Dime's customers (name, ID number or phone).
function CustomerPicker({ onPick, onCreate }) {
  const [term, setTerm] = useState('');
  const [found, setFound] = useState(null); // { customers, result }
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setFound(null);
    if (term.trim().length < 3) { setSearching(false); return undefined; }
    let stale = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const res = await dimeGet({ view: 'customers', term: term.trim() });
      if (stale) return;
      setSearching(false);
      setFound(res?.status === 'success' ? res : { customers: [], result: { ok: false, http: 0, message: res?.message || 'Search failed.' } });
    }, 500);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);

  const count = found?.result?.ok ? found.customers.length : null;

  return (
    <>
      <div className="dui-drop-anchor">
        <SearchBox value={term} onChange={setTerm} busy={searching} placeholder="Name, ID number or phone" meta={count !== null && `${count} match${count === 1 ? '' : 'es'}`} />
        {(searching || count > 0) && (
          <div className="dui-list dui-drop">
            {searching && <Spinner>Searching customer…</Spinner>}
            {found?.customers.map((c) => (
              <button key={c.customer_id || c.id_number} type="button" className="dui-person" onClick={() => onPick({ name: c.full_name, national_id_number: c.id_number })}>
                <Avatar name={c.full_name} />
                <span className="dui-grow">
                  <b>{c.full_name}</b>
                  <small>ID {c.id_number || '-'} · {c.phone_number || '-'}</small>
                </span>
                {c.status && <Chip tone={/^active$/i.test(c.status) ? 'green' : 'grey'}>{c.status}</Chip>}
              </button>
            ))}
          </div>
        )}
      </div>
      {found?.result && !found.result.ok && <DimeResultView result={found.result} label="Customer search" />}
      {count === 0 && (
        <>
          <div className="dui-note">“{term.trim()}” not found.</div>
          <button type="button" className="dui-btn dui-btn-sm" onClick={() => onCreate(term)}>
            <i className="fa fa-user-plus mr-1" /> Create account instead
          </button>
        </>
      )}
    </>
  );
}

function ProductCard({ product, selected, onSelect }) {
  const s = product.settings || {};
  const facts = [
    s.interest !== undefined && `${s.interest}${s.interest_type === 'percentage' ? '%' : ''} per ${s.interest_period}`,
    s.duration_frequency !== undefined && `${s.duration_frequency} ${s.duration_period}`,
    s.num_of_repayments !== undefined && `${s.num_of_repayments} repayments`,
    s.minimum_amount !== undefined && `min KES ${s.minimum_amount}`,
  ].filter(Boolean);
  return (
    <button type="button" className={`dui-card${selected ? ' dui-on' : ''}`} aria-pressed={selected} onClick={() => onSelect(product)}>
      <span className="dui-card-top">
        <span className="dui-grow"><b>{product.name}</b><small>{product.description}</small></span>
        <span className="dui-radio" />
      </span>
      <span className="dui-chips">{facts.map((f) => <Chip key={f}>{f}</Chip>)}</span>
    </button>
  );
}

// preset: the customer chosen before the popup opened (allocating from a client)
export default function DimeAllocateModal({ deviceId, preset = null, onDone }) {
  const [context, setContext] = useState(null);
  const [products, setProducts] = useState(null); // DimeResult
  const [product, setProduct] = useState(null);
  const [dropped, setDropped] = useState(false); // product dropdown open
  const [client, setClient] = useState(null);
  const [changing, setChanging] = useState(false);
  const [creating, setCreating] = useState(null); // text to prefill the new account form with
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(DEFAULT_PRODUCT);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await dimeGet({ deviceId });
      if (res?.status !== 'success') { setError(res?.message || 'Could not load the device.'); return; }
      setContext(res);
      setClient(preset || res.client);
      setAmount(String(Number(res.device.selling_price) || ''));
    })();
  }, [deviceId]);

  // products are fetched only when searched for (Dime matches part of the name)
  useEffect(() => {
    setProducts(null);
    setProduct(null);
    setDropped(true);
    if (search.trim().length < 2) { setSearching(false); return undefined; }
    let stale = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const res = await dimeGet({ view: 'products', term: search.trim() });
      if (stale) return;
      setSearching(false);
      setProducts(res?.status === 'success' ? res.result : { ok: false, http: 0, message: res?.message || 'Product search failed.' });
      const found = res?.status === 'success' ? res.result?.data?.results || res.result?.data : null;
      if (search === DEFAULT_PRODUCT && Array.isArray(found) && found.length) { setProduct(pickDefault(found)); setDropped(false); }
    }, 500);
    return () => { stale = true; clearTimeout(timer); };
  }, [search]);

  const choose = (c) => { setClient(c); setChanging(false); setCreating(null); };

  const apply = async () => {
    const { sample } = context.mode;
    if (!sample && !(await confirmLive(`LIVE: apply for a "${product.name}" loan of ${amount} for ${client.name}?`))) return;
    setBusy(true); setError(''); setOutcome(null);
    const res = await dimePost({ action: 'allocate', deviceId, idNumber: client === context.client ? '' : client.national_id_number, productId: product.id, amount });
    setBusy(false);
    if (res?.status !== 'success') {
      const message = res?.message || 'The request failed. Check the call log before trying again.';
      setError(message);
      announce('fail', `Loan not created. ${message}`);
      return;
    }
    setOutcome(res);
    if (!res.loan?.ok) announce('fail', `Loan not created. ${res.loan?.message || res.note || ''}`);
    else if (res.loan.sample) announce('warn', 'Sample only: no loan was created and nothing was enrolled.');
    else if (!res.enroll) announce('warn', res.note || 'The loan was not completed. The device was not enrolled.');
    else if (!res.enroll.ok || res.note) announce('warn', res.note || `Loan created, but enrolling failed. ${res.enroll.message}`);
    else announce('ok', 'Loan created and device enrolled.');
    onDone?.();
  };

  if (!context) return <DimeLoading title="Issue device" error={error} />;

  const { mode, imei, allocation } = context;
  const list = products?.data?.results || (Array.isArray(products?.data) ? products.data : []);
  const total = products?.data?.count;
  const paused = !mode.sample && !mode.allowLoanApply;
  // after a live application the button stays locked, so it cannot be sent twice
  const sent = !mode.sample && !!outcome?.loan.ok;
  const ready = !paused && !sent && !busy && !!client && !!product && Number(amount) > 0;
  let hint = '';
  if (paused) hint = 'Paused in live mode. Enable loan applications to continue.';
  else if (sent) hint = 'Application sent.';
  else if (!client) hint = 'Choose a customer to continue.';
  else if (!(Number(amount) > 0)) hint = 'Enter the loan amount.';
  else if (!product) hint = 'Choose a loan product to continue.';

  return (
    <DimeShell title="Issue device" subtitle={`${context.device.model_name || 'Device'} · ${imei || 'IMEI missing'}`}>
      <div className="dui-chips">
        {!paused && (
          <Chip tone={mode.sample ? 'amber' : 'red'} dot>{mode.sample ? 'Sample mode · nothing is changed' : 'Live mode · creates a real loan'}</Chip>
        )}
        {allocation?.loan_id && <Chip tone="red" dot>Already has loan {allocation.loan_id}</Chip>}
      </div>

      <div className="dui-row">
        <span className="dui-label">Customer</span>
        <button type="button" className="dui-chip dui-badge-btn" onClick={() => setCreating(creating === null ? '' : null)}>
          <i className={`fa fa-${creating === null ? 'plus' : 'times'}`} /> {creating === null ? 'Create customer' : 'Close form'}
        </button>
      </div>
      {client && (
        <div className="dui-person">
          <Avatar name={client.name} dark />
          <span className="dui-grow"><b>{client.name}</b><small>ID {client.national_id_number || 'missing'}</small></span>
          <button type="button" className="dui-link" onClick={() => setChanging(!changing)}>{changing ? 'Done' : 'Change'}</button>
        </div>
      )}
      {creating === null
        ? (changing || !client) && <CustomerPicker onPick={choose} onCreate={setCreating} />
        : <DimeRegisterForm initial={registrationFromTerm(creating)} sample={mode.sample} onDone={choose} />}

      <span className="dui-label">Loan amount</span>
      <div className="dui-field">
        KES
        <input type="number" min="0" step="0.01" aria-label="Loan amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div className="dui-note">Starts at the device selling price.</div>

      <span className="dui-label">Loan product</span>
      <div className="dui-drop-anchor">
        <div onFocus={() => setDropped(true)}>
          <SearchBox value={search} onChange={setSearch} busy={searching} placeholder="Type a product name" meta={products?.ok && `${list.length} found`} />
        </div>
        {dropped && list.length > 0 && (
          <div className="dui-list dui-drop">
            {list.map((p) => <ProductCard key={p.id} product={p} selected={product?.id === p.id} onSelect={(picked) => { setProduct(picked); setDropped(false); }} />)}
          </div>
        )}
      </div>
      {products?.ok && !list.length && <div className="dui-note">No product matches that name.</div>}
      {total > list.length && <div className="dui-note">Dime has {total}; refine the search.</div>}
      {products && !products.ok && <DimeResultView result={products} label="Products" />}
      {product && <ProductCard product={product} selected onSelect={() => setDropped(true)} />}

      <button type="button" className="dui-btn" disabled={!ready} onClick={apply}>Apply for loan and enroll device</button>
      <Footer hint={hint} />

      {busy && <Spinner>Applying for the loan, then enrolling… keep this open.</Spinner>}
      {error && <div className="alert alert-danger mt-2">{error}</div>}
      {outcome && (
        <div className="mt-3">
          {outcome.note && <div className="alert alert-warning">{outcome.note}</div>}
          <DimeResultView result={outcome.loan} label="Loan" />
          {outcome.enroll && (
            <>
              <div className="dui-note">Enrollment expires {eatDateTime(outcome.expiration)}</div>
              <DimeResultView result={outcome.enroll} label="Enroll" />
            </>
          )}
        </div>
      )}
    </DimeShell>
  );
}
