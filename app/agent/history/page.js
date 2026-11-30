'use client';
import { useState } from 'react';
import { Screen, Badge } from '../ui';
import FixForm from '../FixForm';
import { useAgent, ksh } from '../store';
import s from '../agent.module.css';

const FILTERS = ['All', 'Pending', 'Rejected', 'Approved'];
const rank = (a) => FILTERS.indexOf(a.review) + 1 || FILTERS.length + 1; // pending first

export default function ApplicationHistory() {
  const { allocations, error } = useAgent();
  const [q, setQ] = useState('');
  const [fixing, setFixing] = useState('');
  const [filter, setFilter] = useState('All');
  const list = allocations
    .filter((a) => (filter === 'All' || a.review === filter) && `${a.customer} ${a.device} ${a.imei} ${a.ref} ${a.review}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((x, y) => rank(x) - rank(y));

  return (
    <Screen title="Application history">
      {error && <p className={s.error}>{error}</p>}
      <input className={`${s.input} ${s.search}`} placeholder="Search customer, device, IMEI or status" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className={s.chips}>
        {FILTERS.map((f) => (
          <button type="button" key={f} className={filter === f ? s.chipOn : s.chip} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {list.map((a) => (
        <div className={s.card} key={a.id}>
          <div className={s.cardHead}><h2>{a.customer}</h2><Badge status={a.review || a.status} /></div>
          <p>{a.device} · paid {ksh(a.deposit)}</p>
          <p>{a.ref} · {a.date}</p>
          {a.review === 'Rejected' && (
            <>
              <p className={s.error}>{a.remark}</p>
              {fixing === a.id
                ? <FixForm application={a} onClose={() => setFixing('')} />
                : <button type="button" className={s.outline} onClick={() => setFixing(a.id)}>Fix and resubmit</button>}
            </>
          )}
        </div>
      ))}
      {!list.length && <p className={s.empty}>{q || filter !== 'All' ? 'No match.' : 'Nothing here yet.'}</p>}
    </Screen>
  );
}
