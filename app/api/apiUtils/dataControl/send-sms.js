/**
 * SMS sending utility. Every SMS in the app goes through Dime (POST /api/v1/sms/send/).
 * Dime stays in sample mode (nothing delivered) until DIME_SAMPLE=false, see integrations/dime/README.md.
 */
import { createDimeClient, dimeConfigFromEnv, dimeUserMessage, fileLogger } from '../../../integrations/dime/client';
import { dimeLogRow, writeSystemLog } from '../../dimev3/systemLog';

/**
 * @param {string} phone - Recipient phone number (07.., +254.. or 254..)
 * @param {string} message - SMS message content
 * @param {object} [user] - Signed-in user, recorded on the system log row
 * @returns {Promise<{status: 'success'|'error', message: string, data: object|null}>}
 */
export async function mosySendSMS(phone, message, user = {}) {
  try {
    const to = String(phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254'); // Dime wants international digits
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
