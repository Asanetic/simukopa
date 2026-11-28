'use client';
import { useEffect, useRef, useState } from 'react';
import { mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';
import { Chip, DimeShell, Footer, Spinner } from '../dime/dimeUi';
import RecipientPicker, { contactFromRow } from './RecipientPicker';

const apiRoutes = getApiRoutes();
const OUTCOMES = [['answered', 'Answered'], ['no_answer', 'No answer'], ['busy', 'Busy'], ['voicemail', 'Voicemail'], ['wrong_number', 'Wrong number']];

const international = (raw) => {
  const digits = String(raw).replace(/\D/g, '');
  return `+${digits.startsWith('0') ? `254${digits.slice(1)}` : digits}`;
};
//

const logCall = (payload) => mosyPostData({ url: apiRoutes.smartapi.base, data: { action: 'logUtilCall', payload } });

export default function CallModal({ row, onDone }) {
  const [contact, setContact] = useState(() => contactFromRow(row));
  const [phone, setPhone] = useState(contact?.phone || '');
  const [call, setCall] = useState(null); // { token, startedAt }
  const [seconds, setSeconds] = useState(0);
  const [outcome, setOutcome] = useState('answered');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState(null); // { ok, text }
  const pending = useRef(''); // call reference not yet saved

  useEffect(() => {
    if (!call) return undefined;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - call.startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [call]);

  // closing the popup without saving marks the call abandoned
  useEffect(() => () => { if (pending.current) logCall({ call_stage: 'abandon', smart_calls_dataNode: pending.current }); }, []);

  const start = async (channel) => {
    const number = international(phone);
    // opened before any await, or the browser blocks the new window
    const chat = channel === 'whatsapp' ? window.open('', '_blank') : null;
    setBusy(true); setReply(null);
    const res = await logCall({ call_stage: 'initiate', call_channel: channel, recipient_phone: number, recipient_name: contact?.name || 'Client', related_record_id: contact?.id || '', request_source: 'call_popup' });
    setBusy(false);
    const id = res?.data?.data?.record_id;
    if (!id) {
      chat?.close();
      setReply({ ok: false, text: res?.data?.message || res?.message || 'Could not start the call log.' });
      return;
    }
    pending.current = btoa(String(id));
    setSeconds(0);
    setCall({ token: pending.current, startedAt: Date.now() });
    if (chat) chat.location.href = `https://wa.me/${number.slice(1)}`;
    else window.location.href = `tel:${number}`;
  };

  const save = async () => {
    setBusy(true);
    const res = await logCall({ call_stage: 'complete', smart_calls_dataNode: call.token, call_outcome: outcome, call_notes: notes, duration_seconds: seconds });
    setBusy(false);
    const ok = res?.status === 'success' && res.data?.success !== false;
    setReply({ ok, text: ok ? 'Call saved.' : res?.data?.message || res?.message || 'The call was not saved.' });
    if (!ok) return;
    pending.current = '';
    setCall(null);
    setNotes('');
    onDone?.();
  };

  const dialable = phone.replace(/\D/g, '').length >= 9;

  return (
    <DimeShell icon="phone" title="Call client" subtitle={contact?.name || 'Place and record a call'}>
      {!call && (
        <>
          <RecipientPicker contact={contact} phone={phone} onPhone={setPhone} onPick={(next) => { setContact(next); setPhone(next?.phone || ''); }} />
          <button type="button" className="dui-btn" disabled={busy || !dialable} onClick={() => start('phone')}><i className="fa fa-phone mr-1" /> Call phone</button>
          <button type="button" className="dui-btn dui-success dui-btn-sm" disabled={busy || !dialable} onClick={() => start('whatsapp')}><i className="fa fa-whatsapp mr-1" /> Call on WhatsApp</button>
        </>
      )}
      {call && (
        <>
          <Spinner>On call with {contact?.name || phone} · {Math.floor(seconds / 60)}m {seconds % 60}s</Spinner>
          <span className="dui-label">Outcome</span>
          <div className="dui-chips">
            {OUTCOMES.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={outcome === value} className={`dui-chip ${outcome === value ? 'dui-chip-on' : 'dui-grey'}`} onClick={() => setOutcome(value)}>{label}</button>
            ))}
          </div>
          <span className="dui-label">Notes</span>
          <textarea className="dui-input dui-area" rows={3} aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button type="button" className="dui-btn" disabled={busy} onClick={save}>Save call</button>
        </>
      )}
      <Footer />
      {reply && <div className="mt-2"><Chip tone={reply.ok ? 'green' : 'red'} dot>{reply.text}</Chip></div>}
    </DimeShell>
  );
}
