'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Screen, Badge } from '../ui';
import { useAgent } from '../store';
import s from '../agent.module.css';

const FILTERS = ['All', 'Needs device', 'Issued', 'Returned'];

export default function MyCustomers() {
  const router = useRouter();
  const { customers, select, error } = useAgent();
  const [q, setQ] = useState('');
  const { filter, setFilter } = useAgent();
  const list = customers.filter(
    (c) => (filter === 'All' || c.status === filter) && `${c.name} ${c.phone} ${c.idNumber}`.toLowerCase().includes(q.toLowerCase())
  );
  const allocate = (customer) => { select(customer); router.push('/agent/allocate'); };

  return (
    <Screen title="My customers"
      footer={<button className={s.primary} onClick={() => router.push('/agent/new')}>+ New customer</button>}>
      <input className={`${s.input} ${s.search}`} placeholder="Search name, phone or ID" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className={s.chips}>
        {FILTERS.map((f) => (
          <button key={f} className={filter === f ? s.chipOn : s.chip} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {error && <p className={s.error}>{error}</p>}
      {list.map((c) => (
        <div className={s.card} key={c.id}>
          <div className={s.cardHead}>
            <div><h2>{c.name}</h2><p>{c.phone} · ID {c.idNumber}</p></div>
            <Badge status={c.status} />
          </div>
          {c.status !== 'Issued' && <button className={s.outline} onClick={() => allocate(c)}>Allocate device</button>}
        </div>
      ))}
      {!list.length && <p className={s.empty}>No customers found.</p>}
    </Screen>
  );
}
