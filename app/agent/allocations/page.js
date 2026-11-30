'use client';
import { useState } from 'react';
import { agentFetch } from '../session';
import { popError } from '../feedback';
import { Screen, Rows } from '../ui';
import { useAgent } from '../store';
import { hiveRoutes } from '../../appConfigs/hiveRoutes';
import s from '../agent.module.css';

const mediaUrl = (path) => `${hiveRoutes.hiveBaseRoute}/api/mediaroom?media=${btoa(path)}`;
const PHOTOS = [['passport', 'Customer'], ['boxPhoto', 'Box & IMEI'], ['customerPhoto', 'With phone & ID']];

export default function AllocationHistory() {
  const { allocations } = useAgent();
  const [q, setQ] = useState('');
  const [states, setStates] = useState({}); // PayTrigger reply per allocation
  const [checking, setChecking] = useState('');
  const check = async (id) => {
    setChecking(id);
    try {
      const reply = await agentFetch(`status?allocation=${encodeURIComponent(id)}`);
      setStates((all) => ({ ...all, [id]: reply }));
    } catch (err) {
      popError(err.message);
    }
    setChecking('');
  };
  const list = allocations.filter((a) => `${a.customer} ${a.device} ${a.imei} ${a.ref}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Screen title="Allocation history">
      <input className={`${s.input} ${s.search}`} placeholder="Search customer, device, IMEI or reference" value={q} onChange={(e) => setQ(e.target.value)} />
      <br />
      {list.map((a) => (
        <div className={s.card} key={a.id}>
          <h2>{a.device}</h2>
          <Rows items={[['Customer', a.customer], ['IMEI', a.imei], ['Date', a.date]]} />
          <button type="button" className={s.outline} disabled={checking === a.id} onClick={() => check(a.id)}>
            {checking === a.id ? 'Checking…' : 'Check device status'}
          </button>
          {states[a.id] && (
            <>
              {states[a.id].sample && <p className={s.error}>SAMPLE MODE: this is not the real phone.</p>}
              <h2>{states[a.id].headline}</h2>
              <Rows items={states[a.id].details} />
              {states[a.id].reasons.map((reason) => <p key={reason}>{reason}</p>)}
            </>
          )}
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
