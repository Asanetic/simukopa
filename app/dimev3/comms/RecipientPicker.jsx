'use client';
// Chosen contact, or a floating search over local clients. The phone stays editable.
import { useEffect, useState } from 'react';
import { mosyGetData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';
import { Avatar, SearchBox, Spinner } from '../dime/dimeUi';

const apiRoutes = getApiRoutes();

export const contactFromRow = (row) => (row?.client_id || row?.tel || row?.phone
  ? { id: row.client_id || '', name: row.name || '', phone: row.tel || row.phone || '' }
  : null);

export default function RecipientPicker({ contact, phone, onPhone, onPick }) {
  const [term, setTerm] = useState('');
  const [found, setFound] = useState(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setFound(null);
    if (term.trim().length < 2) { setSearching(false); return undefined; }
    let stale = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      let q = '';
      try { q = btoa(term.trim()); } catch { /* non-latin text */ }
      const res = await mosyGetData({ endpoint: apiRoutes.clients.base, params: { searchAny: q, pageSize: '10', src: btoa('suggest') } });
      if (stale) return;
      setSearching(false);
      setFound(res?.status === 'success' ? res.data || [] : []);
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);

  const pick = (row) => {
    onPick({ id: row.client_id, name: row.name, phone: row.phone || '' });
    setTerm('');
  };

  return (
    <>
      <span className="dui-label">Recipient</span>
      {contact?.name && (
        <div className="dui-person">
          <Avatar name={contact.name} dark />
          <span className="dui-grow"><b>{contact.name}</b><small>{contact.phone || 'No phone saved'}</small></span>
          <button type="button" className="dui-link" onClick={() => onPick(null)}>Change</button>
        </div>
      )}
      {!contact?.name && (
        <div className="dui-drop-anchor">
          <SearchBox value={term} onChange={setTerm} busy={searching} placeholder="Search a client" meta={found && `${found.length} found`} />
          {(searching || found?.length > 0) && (
            <div className="dui-list dui-drop">
              {searching && <Spinner>Searching clients…</Spinner>}
              {found?.map((row) => (
                <button key={row.client_id || row.primkey} type="button" className="dui-person" onClick={() => pick(row)}>
                  <Avatar name={row.name} />
                  <span className="dui-grow"><b>{row.name}</b><small>{row.phone || 'No phone saved'}</small></span>
                </button>
              ))}
            </div>
          )}
          {found && !found.length && <div className="dui-note">“{term.trim()}” not found. Type the phone number below.</div>}
        </div>
      )}
      <span className="dui-label">Phone</span>
      <input type="tel" className="dui-input" aria-label="Phone" placeholder="07XX XXX XXX" value={phone} onChange={(e) => onPhone(e.target.value)} />
    </>
  );
}
