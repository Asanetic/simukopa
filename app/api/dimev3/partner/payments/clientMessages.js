// The text messages a customer gets about their payment and their phone.
// M-Pesa hides the payer's real number (it arrives scrambled), so we use the phone saved on the client's record.
// Sending is best effort: a failed message must never stop a payment from being recorded.
import { mmres, mosyFlexQuickSel } from '../../../apiUtils/dataControl/dataUtils';
import { mosySendSMS } from '../../../apiUtils/dataControl/send-sms';

const quote = (value) => `'${mmres(String(value))}'`;
const looksLikeRealNumber = (text) => /^\+?\d{9,15}$/.test(String(text || '').trim());

// The client behind a loan or an ID number; name and phone for the message, and the site so it shows in that site's SMS list.
export async function findClientForMessage({ clientId, idNumber, hiveSiteId }) {
  if (!clientId && !String(idNumber || '').trim()) return null; // never match a client with an empty ID number
  const where = clientId
    ? `client_id=${quote(clientId)}`
    : `national_id_number=${quote(idNumber)}${hiveSiteId ? ` AND hive_site_id=${quote(hiveSiteId)}` : ''}`;
  return mosyFlexQuickSel('clients', 'client_id, name, phone, hive_site_id, hive_site_name', `WHERE ${where} LIMIT 1`, 'r').catch(() => null);
}

// Sends one message and says what happened ("sent", or why not), so it can be written on the payment.
// The fallback number is only used when it is a real number, not M-Pesa's scrambled one.
export async function textClient(client, text, fallbackNumber = '', fallbackSite = {}) {
  try {
    const phone = String(client?.phone || '').trim() || (looksLikeRealNumber(fallbackNumber) ? fallbackNumber : '');
    if (!phone) return 'not sent: no phone number saved for the client';
    const result = await mosySendSMS(phone, text, client || fallbackSite, client?.client_id);
    if (result.status === 'success') return 'sent';
    console.error('[LOAN PAYMENT] message not sent:', result.message);
    return `not sent: ${result.message}`;
  } catch (error) {
    console.error('[LOAN PAYMENT] message not sent:', error.message);
    return 'not sent: error';
  }
}

const firstName = (client) => String(client?.name || '').trim().split(/\s+/)[0] || 'Customer';

// Sent the moment a payment arrives, before we have checked anything.
export const paymentReceivedText = (client, amount, receiptNumber) =>
  `Hello ${firstName(client)}, we have received your payment of KES ${amount} (receipt ${receiptNumber}). Your request will be processed shortly.`;

// Sent as soon as the payment is on the loan.
export const balanceText = (client, amount, newBalance) =>
  `Hello ${firstName(client)}, KES ${amount} has been added to your loan. ` +
  (newBalance > 0 ? `Your remaining balance is KES ${newBalance}.` : 'Your loan is fully paid. Thank you!');

// Sent when the phone has been unlocked; expiryDay may be empty when the new date could not be set.
export const unlockedText = (client, expiryDay) =>
  `Hello ${firstName(client)}, your phone has been unlocked. ` +
  (expiryDay ? `It stays active until ${expiryDay}. Please pay your next installment before then.` : 'Thank you for paying.');
