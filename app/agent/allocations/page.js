'use client';
import { useState } from 'react';
import { Screen, Rows } from '../ui';
import { useAgent } from '../store';
import { hiveRoutes } from '../../appConfigs/hiveRoutes';
import s from '../agent.module.css';

const mediaUrl = (path) => `${hiveRoutes.hiveBaseRoute}/api/mediaroom?media=${btoa(path)}`;
const PHOTOS = [['passport', 'Customer'], ['boxPhoto', 'Box & IMEI'], ['customerPhoto', 'With phone & ID']];

export default function AllocationHistory() {
  const { allocations } = useAgent();
  const [q, setQ] = useState('');
  const list = allocations.filter((a) => `${a.customer} ${a.device} ${a.imei} ${a.ref}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Screen title="Allocation history">
      <input className={`${s.input} ${s.search}`} placeholder="Search customer, device, IMEI or reference" value={q} onChange={(e) => setQ(e.target.value)} />
      <br />
      {list.map((a) => (
        <div className={s.card} key={a.id}>
          <h2>{a.device}</h2>
          <Rows items={[['Customer', a.customer], ['IMEI', a.imei], ['Date', a.date]]} />
          <div className={s.photos}>
            {PHOTOS.filter(([key]) => a[key]).map(([key, label]) => (
              <a key={key} href={mediaUrl(a[key])} target="_blank" rel="noreferrer">
                <img src={mediaUrl(a[key])} alt={label} loading="lazy" />
                <small>{label}</small>
              </a>
            ))}
          </div>
        </div>
      ))}
      {!list.length && <p className={s.empty}>{q ? 'No match.' : 'Nothing here yet.'}</p>}
    </Screen>
  );
}
