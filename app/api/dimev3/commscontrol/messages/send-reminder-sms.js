import { magicRandomStr, mosySqlInsert } from '../../../apiUtils/dataControl/dataUtils';
import { sendUtilMessage } from './send-util-message';
import { mosySendSMS } from '../../../apiUtils/dataControl/send-sms';


// sendUtilMessage, plus a row in Notifications > Reminders for every SMS that went out.
export async function sendReminderSms({ auth = {}, payload = {} }) {
  const phone = String(payload.recipient_phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254'); // Dime wants international digits
  const message = String(payload.message_content || '').trim();
  if (!/^\+?\d{9,15}$/.test(phone)) return { success: false, message: 'Enter a valid phone number.' };
  if (!message) return { success: false, message: 'Type a message first.' };

  const sent = await sendUtilMessage({ auth, sms: (p, m) => mosySendSMS(p, m, auth), payload: { ...payload, channel: 'sms', message_channel: 'sms', recipient_phone: phone, message_content: message } });
  // show Dime's own reason, not just "failed via sms"
  if (!sent.success) return { ...sent, message: sent.data?.failed_channels?.[0]?.reason || sent.message };

  try {
    await mosySqlInsert('reminders_history', {
      notification_id: magicRandomStr(7),
      date_sent: new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), // EAT
      client_id: String(payload.related_record_id || ''),
      message,
      channel: 'sms',
      tel: phone,
      hive_site_id: auth.hive_site_id || '',
      hive_site_name: auth.hive_site_name || '',
    }, {});
  } catch (err) {
    console.error('SMS sent but not added to reminders:', err.message);
  }
  return sent;
}
