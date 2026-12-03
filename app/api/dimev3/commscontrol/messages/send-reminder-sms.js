import { magicRandomStr, mosySqlInsert } from '../../../apiUtils/dataControl/dataUtils';
import { sendUtilMessage } from './send-util-message';
import { createDimeClient, dimeConfigFromEnv, dimeUserMessage, fileLogger } from '../../../../integrations/dime/client';
import { dimeLogRow, writeSystemLog } from '../../systemLog';

// Sends through Dime, and records the call in the log file and system_logs.
const dimeSender = (user) => async (phone, message) => {
  const config = dimeConfigFromEnv();
  const toFile = fileLogger(config.logFile);
  const logger = async (entry) => {
    const row = dimeLogRow(entry);
    if (row) await writeSystemLog({ ...row, category: 'sms' }, user);
    await toFile(entry);
  };
  const result = await createDimeClient(config, { logger }).sendSms({ phone, message });
  if (result.ok && result.sample) return { status: 'error', message: 'Sample mode: the SMS was not sent.' };
  return { status: result.ok ? 'success' : 'error', message: result.ok ? result.message : dimeUserMessage(result) };
};

// sendUtilMessage, plus a row in Notifications > Reminders for every SMS that went out.
export async function sendReminderSms({ auth = {}, payload = {} }) {
  const phone = String(payload.recipient_phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254'); // Dime wants international digits
  const message = String(payload.message_content || '').trim();
  if (!/^\+?\d{9,15}$/.test(phone)) return { success: false, message: 'Enter a valid phone number.' };
  if (!message) return { success: false, message: 'Type a message first.' };

  const sent = await sendUtilMessage({ auth, sms: dimeSender(auth), payload: { ...payload, channel: 'sms', message_channel: 'sms', recipient_phone: phone, message_content: message } });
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
