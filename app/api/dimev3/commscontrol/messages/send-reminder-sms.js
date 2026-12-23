import { sendUtilMessage } from './send-util-message';
import { mosySendSMS } from '../../../apiUtils/dataControl/send-sms';


// Sends an SMS typed by a staff member. mosySendSMS adds it to Notifications > SMS.
export async function sendReminderSms({ auth = {}, payload = {} }) {
  const phone = String(payload.recipient_phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254'); // Dime wants international digits
  const message = String(payload.message_content || '').trim();
  if (!/^\+?\d{9,15}$/.test(phone)) return { success: false, message: 'Enter a valid phone number.' };
  if (!message) return { success: false, message: 'Type a message first.' };

  const sent = await sendUtilMessage({ auth, sms: (p, m) => mosySendSMS(p, m, auth, payload.related_record_id), payload: { ...payload, channel: 'sms', message_channel: 'sms', recipient_phone: phone, message_content: message } });
  // show Dime's own reason, not just "failed via sms"
  if (!sent.success) return { ...sent, message: sent.data?.failed_channels?.[0]?.reason || sent.message };

  return sent;
}
