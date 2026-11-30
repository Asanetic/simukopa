'use client';
import { useEffect, useState } from 'react';
import { Badge } from './ui';
import { useAgent } from './store';
import { agentFetch } from './session';
import { popInfo, usePopError } from './feedback';
import s from './agent.module.css';

// Shows my customers waiting for a device; typing searches the server.
export default function CustomerSearch({ onSelect }) {
  const { customers } = useAgent();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const term = q.trim();
  usePopError(error);

  useEffect(() => {
    setResults(null);
    setError('');
    if (term.length < 3) return undefined;
    let stale = false;
    const timer = setTimeout(() => {
      agentFetch(`search?q=${encodeURIComponent(term)}`)
        .then((res) => { if (!stale) setResults(res.results); })
        .catch((err) => { if (!stale) setError(err.message); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);

  const list = term.length < 3 ? customers.filter((c) => c.status !== 'Issued') : results;

  return (
    <>
      <input className={`${s.input} ${s.search}`} placeholder="Search name, phone or ID number" value={q} onChange={(e) => setQ(e.target.value)} />
      <br />
      {error && <p className={s.error}>{error}</p>}
      {term.length >= 3 && !results && !error && <p className={s.empty}>Searching…</p>}
      {list?.map((c) => (
        <button type="button" className={`${s.card} ${s.pick}`} key={c.id} aria-disabled={c.status === 'Issued'}
          onClick={() => (c.status === 'Issued' ? popInfo(`${c.name} already has a device.`) : onSelect(c))}>
          <div className={s.cardHead}><h2>{c.name}</h2><Badge status={c.status} /></div>
          <p>{c.phone} · ID {c.idNumber}</p>
        </button>
      ))}
      {list && !list.length && <p className={s.empty}>{term ? 'No customer found.' : 'No customers need a device.'}</p>}
    </>
  );
}
