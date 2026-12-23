/**
 * SMS sending utility. Every SMS in the app goes through Dime (POST /api/v1/sms/send/).
 * Every attempt, sent or failed, is written to the SMS list in the sidebar (table reminders_history).
 * Dime stays in sample mode (nothing delivered) until DIME_SAMPLE=false, see integrations/dime/README.md.
 */
import { createDimeClient, dimeConfigFromEnv, dimeUserMessage, fileLogger } from '../../../integrations/dime/client';
import { dimeLogRow, writeSystemLog } from '../../dimev3/systemLog';
import { magicRandomStr, mmres, mosyFlexQuickSel, mosySqlInsert } from './dataUtils';

const eastAfricaOffsetMs = 3 * 60 * 60 * 1000;

// Finds who owns a phone number, so the SMS shows their name and lands in the right site's list.
async function findClientByPhone(phone, hiveSiteId) {
  const lastNineDigits = phone.slice(-9); // the same number is saved as 07.., 254.. or +254..
  if (!/^\d{9}$/.test(lastNineDigits)) return null;
  const siteFilter = hiveSiteId ? ` AND hive_site_id='${mmres(String(hiveSiteId))}'` : '';
  return mosyFlexQuickSel('clients', 'client_id, hive_site_id, hive_site_name',
    `WHERE REPLACE(REPLACE(phone,' ',''),'-','') LIKE '%${lastNineDigits}'${siteFilter} LIMIT 1`, 'r').catch(() => null);
}

// Writes one outgoing SMS to the SMS list. A logging problem must never stop the message itself.
async function recordOutgoingSms({ phone, message, outcome, user, clientId }) {
  try {
    const client = await findClientByPhone(phone, user.hive_site_id);
    await mosySqlInsert('reminders_history', {
      notification_id: magicRandomStr(7),
      date_sent: new Date(Date.now() + eastAfricaOffsetMs).toISOString().slice(0, 19).replace('T', ' '),
      client_id: String(clientId || client?.client_id || ''),
      message: String(message || ''),
      channel: 'sms',
      tel: phone.slice(0, 50),
      subject: (outcome.status === 'success' ? 'Sent' : `Not sent: ${outcome.message}`).slice(0, 255), // shown as "Status"
      hive_site_id: user.hive_site_id || client?.hive_site_id || '',
      hive_site_name: user.hive_site_name || client?.hive_site_name || '',
    }, {});
  } catch (err) {
    console.error('[SMS] message not added to the SMS list:', err.message);
  }
}

/**
 * @param {string} phone - Recipient phone number (07.., +254.. or 254..)
 * @param {string} message - SMS message content
 * @param {object} [user] - Signed-in user, recorded on the system log row
 * @param {string} [clientId] - Client the message is about, if the caller knows it
 * @returns {Promise<{status: 'success'|'error', message: string, data: object|null}>}
 */
export async function mosySendSMS(phone, message, user = {}, clientId = '') {
  const to = String(phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254'); // Dime wants international digits
  const outcome = await deliverSms(to, message, user);
  await recordOutgoingSms({ phone: to, message, outcome, user, clientId });
  return outcome;
}

// Hands the message to Dime and says whether it went.
async function deliverSms(to, message, user) {
  try {
    if (!/^\d{9,15}$/.test(to)) return { status: 'error', message: 'Enter a valid phone number.', data: null };

    const config = dimeConfigFromEnv();
    const toFile = fileLogger(config.logFile);
    const logger = async (entry) => {
      const row = dimeLogRow(entry);
      if (row) await writeSystemLog({ ...row, category: 'sms' }, user);
      await toFile(entry);
    };

    const result = await createDimeClient(config, { logger }).sendSms({ phone: to, message });
    if (result.ok && result.sample) return { status: 'error', message: 'Sample mode: the SMS was not sent.', data: null };
    if (!result.ok) return { status: 'error', message: dimeUserMessage(result), data: null };
    return { status: 'success', message: result.message || 'SMS sent successfully', data: { recipient: to, timestamp: new Date().toISOString() } };
  } catch (err) {
    console.error(`[SMS ERROR] ${err.message}`);
    return { status: 'error', message: 'Failed to send SMS', data: null };
  }
}
