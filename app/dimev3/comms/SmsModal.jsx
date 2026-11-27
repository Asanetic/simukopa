'use client';
import { useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../AppRoutes/apiRoutesHandler';
import { Chip, DimeShell, Footer } from '../dime/dimeUi';
import RecipientPicker, { contactFromRow } from './RecipientPicker';

const apiRoutes = getApiRoutes();

// {name} and {first_name} are filled from the chosen contact.
const fill = (text, name) => (name
  ? text.replace(/\{name\}/g, name).replace(/\{first_name\}/g, name.trim().split(/\s+/)[0])
  : text);

export default function SmsModal({ row, onDone }) {
  const [contact, setContact] = useState(() => contactFromRow(row));
  const [phone, setPhone] = useState(contact?.phone || '');
  const [message, setMessage] = useState(row?.message || '');
  const [templates, setTemplates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState(null); // { ok, text }

  useEffect(() => {
    mosyGetData({ endpoint: apiRoutes.reminderstemplates.base, params: { pageSize: '20', src: btoa('suggest') } })
      .then((res) => setTemplates(res?.status === 'success' ? res.data || [] : []));
  }, []);

  const text = fill(message, contact?.name);
  const unfilled = /\{\w+\}/.test(text);

  const pick = (next) => { setContact(next); setPhone(next?.phone || ''); setReply(null); };

  const send = async () => {
    setBusy(true); setReply(null);
    const res = await mosyPostData({
      url: apiRoutes.smartapi.base,
      data: {
        action: 'sendReminderSms',
        payload: { recipient_phone: phone, recipient_name: contact?.name || 'Client', related_record_id: contact?.id || '', message_content: text, request_source: 'sms_popup' },
      },
    });
    setBusy(false);
    const ok = res?.status === 'success' && res.data?.success === true;
    setReply({ ok, text: ok ? `SMS sent to ${phone}.` : res?.data?.message || res?.message || 'The SMS was not sent.' });
    if (ok) onDone?.();
  };

  return (
    <DimeShell icon="comment" title="Send SMS" subtitle={contact?.name || 'Message a client'}>
      <RecipientPicker contact={contact} phone={phone} onPhone={(v) => { setPhone(v); setReply(null); }} onPick={pick} />

      <span className="dui-label">Message</span>
      {templates.length > 0 && (
        <div className="dui-chips mb-2">
          {templates.map((t) => (
            <button key={t.template_id || t.primkey} type="button" className="dui-chip dui-badge-btn" onClick={() => { setMessage(t.message || ''); setReply(null); }}>{t.template_name}</button>
          ))}
        </div>
      )}
      <textarea className="dui-input dui-area" rows={5} aria-label="Message" placeholder="Type your message" value={message} onChange={(e) => { setMessage(e.target.value); setReply(null); }} />
      <div className="dui-note">{text.length} characters{unfilled && ' · some {placeholders} are not filled in yet'}</div>

      <button type="button" className="dui-btn" disabled={busy || !phone.trim() || !text.trim() || unfilled || !!reply?.ok} onClick={send}>
        {busy ? 'Sending…' : 'Send SMS'}
      </button>
      <Footer />
      {reply && <div className="mt-2"><Chip tone={reply.ok ? 'green' : 'red'} dot>{reply.text}</Chip></div>}
    </DimeShell>
  );
}
