'use client';
import { useState } from 'react';
import { Screen, Badge } from '../ui';
import { useAgent, ksh } from '../store';
import s from '../agent.module.css';

export default function ApplicationHistory() {
  const { allocations, error } = useAgent();
  const [q, setQ] = useState('');
  const list = allocations.filter((a) => `${a.customer} ${a.device} ${a.imei} ${a.ref}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Screen title="Application history">
      {error && <p className={s.error}>{error}</p>}
      <input className={`${s.input} ${s.search}`} placeholder="Search customer, device, IMEI or reference" value={q} onChange={(e) => setQ(e.target.value)} />
      <br />
      {list.map((a) => (
        <div className={s.card} key={a.id}>
          <div className={s.cardHead}><h2>{a.customer}</h2><Badge status={a.status} /></div>
          <p>{a.device} · deposit {ksh(a.deposit)}</p>
          <p>{a.ref} · {a.date}</p>
        </div>
      ))}
      {!list.length && <p className={s.empty}>{q ? 'No match.' : 'Nothing here yet.'}</p>}
    </Screen>
  );
}
