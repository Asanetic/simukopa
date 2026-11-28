'use client';
// Allocate from the client's side: pick an available device, then the normal allocate flow with this client.
import { useEffect, useState } from 'react';
import { mosyGetData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';
import DimeAllocateModal from './DimeAllocateModal';
import { Chip, DimeShell, Footer, SearchBox, Spinner } from './dimeUi';

const apiRoutes = getApiRoutes();

export default function ClientAllocate({ client, onDone }) {
  const [deviceId, setDeviceId] = useState('');
  const [term, setTerm] = useState('');
  const [devices, setDevices] = useState(null);

  useEffect(() => {
    let stale = false;
    setDevices(null);
    const timer = setTimeout(async () => {
      let q = '';
      try { q = btoa(term.trim()); } catch { /* non-latin text */ }
      const res = await mosyGetData({ endpoint: apiRoutes.deviceslist.base, params: { searchAny: q, pageSize: '50', src: btoa('suggest') } });
      if (!stale) setDevices(res?.status === 'success' ? (res.data || []).filter((d) => d.status !== 'issued') : []);
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);

  if (deviceId) {
    return <DimeAllocateModal deviceId={deviceId} preset={{ client_id: client.client_id, name: client.name, national_id_number: client.national_id_number }} onDone={onDone} />;
  }

  return (
    <DimeShell title="Allocate device" subtitle={`${client.name} · ID ${client.national_id_number}`}>
      <span className="dui-label">Choose a device</span>
      <SearchBox value={term} onChange={setTerm} busy={!devices} placeholder="Model, brand or IMEI" meta={devices && `${devices.length} available`} />
      {!devices && <Spinner>Searching devices…</Spinner>}
      {devices && !devices.length && <div className="dui-note">No available device found.</div>}
      <div className="dui-list">
        {devices?.map((d) => (
          <button key={d.device_id} type="button" className="dui-person" onClick={() => setDeviceId(d.device_id)}>
            <span className="dui-avatar"><i className="fa fa-mobile" /></span>
            <span className="dui-grow">
              <b>{d.model_name || d.device_id}</b>
              <small>IMEI {d.imei1 || d.imei2 || 'missing'}</small>
            </span>
            {Number(d.selling_price) > 0 && <Chip>KES {Number(d.selling_price).toLocaleString()}</Chip>}
          </button>
        ))}
      </div>
      <Footer />
    </DimeShell>
  );
}
