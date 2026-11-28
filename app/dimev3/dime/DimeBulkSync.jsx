'use client';
// Syncs the ticked clients one after another, through the same register call as the single form.
import { useState } from 'react';
import { confirmLive } from './confirmLive';
import { dimePost } from './dimeApi';
import { registrationFromClient } from './DimeRegisterForm';
import { Avatar, Chip, DimeShell, Footer } from './dimeUi';

const isSynced = (client) => String(client.dime_synced) === 'true';

export default function DimeBulkSync({ clients, sample, onDone }) {
  const [status, setStatus] = useState({}); // client_id -> { tone, label, note }
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const todo = clients.filter((c) => !isSynced(c));

  const sync = async () => {
    if (!sample && !(await confirmLive(`LIVE: sync ${todo.length} client(s) with Dime? Anyone Dime does not have yet will be registered.`))) return;
    setBusy(true);
    for (const client of todo) {
      const set = (tone, label, note = '') => setStatus((s) => ({ ...s, [client.client_id]: { tone, label, note } }));
      set('grey', 'Syncing…');
      const res = await dimePost({ action: 'register', clientId: client.client_id, customer: registrationFromClient(client) });
      if (res?.status !== 'success') set('red', 'Not synced', res?.message || 'The request failed.');
      else if (res.synced) set('green', 'Synced');
      else if (res.result?.ok) set('amber', 'Sample only', res.note);
      else set('red', 'Not synced', res.result?.message || res.note);
    }
    setBusy(false);
    setDone(true);
    onDone?.();
  };

  return (
    <DimeShell icon="refresh" title="Sync to Dime" subtitle={`${clients.length} client(s) selected · ${todo.length} to sync`}>
      {sample && <div className="dui-chips"><Chip tone="amber" dot>Sample mode · new customers are not sent</Chip></div>}
      {clients.map((client) => {
        const state = status[client.client_id] || (isSynced(client) ? { tone: 'green', label: 'Already synced' } : { tone: 'grey', label: 'Waiting' });
        return (
          <div key={client.client_id} className="dui-person mt-2">
            <Avatar name={client.name} />
            <span className="dui-grow">
              <b>{client.name}</b>
              <small>ID {client.national_id_number || 'missing'}</small>
              {state.note && <small className="text-danger">{state.note}</small>}
            </span>
            <Chip tone={state.tone}>{state.label}</Chip>
          </div>
        );
      })}
      <button type="button" className="dui-btn" disabled={busy || done || !todo.length} onClick={sync}>
        {busy ? 'Syncing… keep this open' : `Sync ${todo.length} client(s)`}
      </button>
      <Footer />
    </DimeShell>
  );
}
