'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_PRODUCT, pickDefault } from './quote';
import { agentFetch } from './session';
import { usePopError } from './feedback';
import s from './agent.module.css';

// pick the Dime loan product and confirm the amount
export default function LoanStep({ loan, onChange }) {
  const [term, setTerm] = useState(DEFAULT_PRODUCT);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  usePopError(error);

  const search = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { products: list } = await agentFetch(`products?term=${encodeURIComponent(term)}`);
      setProducts(list);
      // on opening, pre-select the default product (never replacing the agent's own choice)
      if (!e && !loan.product && list.length) onChange({ ...loan, product: pickDefault(list) });
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  useEffect(() => { search(); }, []);

  return (
    <>
      <form onSubmit={search}>
        <label className={s.field}>Loan product
          <input className={s.input} placeholder="Product name" value={term} onChange={(e) => setTerm(e.target.value)} />
        </label>
        <button className={s.outline} disabled={busy}>{busy ? 'Searching…' : 'Search products'}</button>
      </form>
      <br />
      {error && <p className={s.error}>{error}</p>}
      {products?.map((p) => (
        <button type="button" key={p.id} className={`${s.card} ${s.pick} ${loan.product?.id === p.id ? s.chosen : ''}`}
          onClick={() => onChange({ ...loan, product: p })}>
          <h2>{p.name}</h2>
          {p.settings && <p>{p.settings.interest}{p.settings.interest_type === 'percentage' ? '%' : ''} per {p.settings.interest_period} · {p.settings.num_of_repayments} repayments</p>}
        </button>
      ))}
      {products && !products.length && <p className={s.empty}>No product matches that name.</p>}
      {loan.product && <p className={s.stepText}>Selected: {loan.product.name}</p>}
      <label className={s.field}>Loan amount (KSh)
        <input className={s.input} type="number" min="1" value={loan.amount} onChange={(e) => onChange({ ...loan, amount: e.target.value })} />
      </label>
    </>
  );
}
