'use client';
import { useRouter } from 'next/navigation';
import { Screen } from './ui';
import { useAgent } from './store';
import s from './agent.module.css';
import { openSecurityPluginCard } from '../components/SecurityPluginCard';

export default function Home() {
  const router = useRouter();
  const { agent, customers, select, setFilter, error } = useAgent();
  const count = (status) => customers.filter((c) => c.status === status).length;
  const stats = [
    ['All', 'My customers', customers.length, '#1c4ed8'],
    ['Needs device', 'Need a device', count('Needs device'), '#b45309'],
    ['Issued', 'Devices issued', count('Issued'), '#166534'],
    ['Returned', 'Returned', count('Returned'), '#b91c1c'],
  ];
  const todo = customers.filter((c) => c.status === 'Needs device')
    .map((c) => [c.id, c.name, 'Waiting for a device', 'Allocate', () => { select(c); router.push('/agent/allocate'); }]);

  return (
    <Screen title="Home"
      footer={<button className={s.primary} onClick={() => router.push('/agent/new')}>+ New customer</button>}>
      <h2 className={s.hello}>Hello, {agent?.name}</h2>
      <p>Tap a number to open it.</p>
      {error && <p className={s.error}>{error}</p>}
      <div className={s.stats}>
        {stats.map(([filter, label, n, color]) => (
          <button key={filter} className={s.stat} onClick={() => { setFilter(filter); router.push('/agent/customers'); }}>
            <b>{n}</b>
            <span><i style={{ background: color }} />{label}</span>
          </button>
        ))}
      </div>
      <button type="button" className={s.outline} onClick={openSecurityPluginCard}>Install security plugin</button>
      <h2>Do next</h2>
      <div className={s.todo}>
        {todo.map(([key, name, why, action, go]) => (
          <button key={key} className={s.task} onClick={go}>
            <span><b>{name}</b><small>{why}</small></span>
            <em>{action}</em>
          </button>
        ))}
      </div>
      {!todo.length && <p className={s.empty}>All caught up.</p>}
    </Screen>
  );
}
