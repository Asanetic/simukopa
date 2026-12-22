// Shared by the M-Pesa C2B links (c2b and validate).
// Checks that a request really uses our secret link, and saves each received payment in the `transactions` table.
// The paybill / till number is looked up in `payment_settings` to know which business the money belongs to.
import { magicRandomStr, mmres, mosyFlexQuickSel, mosyRightNow, mosySqlInsert } from '../../../apiUtils/dataControl/dataUtils';
import { settleLoanPayment } from './loanPayment';

const paymentProcessor = 'Daraja';

// Safaricom sends no password. While MPESA_IPN_KEY is not set, anyone who knows the link can post a payment.
// Once it is set, the link must end with ?key=<MPESA_IPN_KEY>.
export function hasValidLinkKey(request) {
  const secretKey = process.env.MPESA_IPN_KEY;
  return !secretKey || new URL(request.url).searchParams.get('key') === secretKey;
}

// Safaricom normally posts JSON; form posts are accepted too.
export function readPaymentBody(rawBody) {
  try {
    return JSON.parse(rawBody) || {};
  } catch {
    return Object.fromEntries(new URLSearchParams(rawBody));
  }
}

// "20261205143000" -> "2026-12-05 14:30:00"; the current time when Safaricom sends none.
function toDatabaseTime(mpesaTime) {
  const parts = String(mpesaTime || '').match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (!parts) return mosyRightNow();
  const [, year, month, day, hour, minute, second] = parts;
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

// The business that owns this paybill / till, or nothing when it is not in payment settings yet.
async function findShortCodeOwner(shortCode) {
  if (!shortCode) return null;
  return mosyFlexQuickSel('payment_settings', 'hive_site_id, hive_site_name', `WHERE mpesa_short_code='${mmres(shortCode)}' LIMIT 1`, 'r');
}

// Saves one payment. A receipt that was already saved is ignored (Safaricom may send it twice).
export async function saveMpesaPayment(payment, rawBody) {
  const asText = (value) => String(value ?? '').trim().slice(0, 500);
  const receiptNumber = asText(payment.TransID);
  const shortCode = asText(payment.BusinessShortCode);
  const paidAt = toDatabaseTime(payment.TransTime);

  // If this lookup fails the payment is still saved, just without a business: the money must not be lost.
  let owner = null;
  try {
    owner = await findShortCodeOwner(shortCode);
  } catch (e) {
    console.error('[MPESA IPN] payment settings lookup failed:', e.message);
  }

  try {
    await mosySqlInsert('transactions', {
      record_id: magicRandomStr(7),
      trx_id: receiptNumber,
      trx_date: paidAt,
      trx_month_year: paidAt.slice(0, 7),
      filter_date: paidAt.slice(0, 10),
      trx_timestamp: paidAt,
      amount: Number(payment.TransAmount) || 0,
      TransactionType: asText(payment.TransactionType),
      BusinessShortCode: shortCode,
      BillRefNumber: asText(payment.BillRefNumber),
      InvoiceNumber: '',
      MSISDN: asText(payment.MSISDN),
      FirstName: asText(payment.FirstName),
      MiddleName: asText(payment.MiddleName),
      LastName: asText(payment.LastName),
      OrgAccountBalance: Number(payment.OrgAccountBalance) || 0,
      ThirdPartyTransID: asText(payment.ThirdPartyTransID),
      trx_msg: asText(rawBody),
      trx_remark: '',
      trx_type: 'MPESA',
      payment_mode: 'MPESA',
      processor: paymentProcessor,
      currency: 'KES',
      business_id: '', client_id: '', admin_id: '', account_id: '', flw_id: '', flag_state: '',
      used_status: '0',
      reconciled: '0',
      station_id: '', // fuel-station columns carried over from octanev4; unused here
      shift_id: 'n/a',
      hive_site_id: owner?.hive_site_id || '',
      hive_site_name: owner?.hive_site_name || '',
    }, {});
  } catch (e) {
    if (/Duplicate entry/i.test(e.message)) return 'duplicate';
    throw e;
  }

  // The account number is the customer's ID number: apply the money to their loan (never throws).
  const loanNote = await settleLoanPayment({
    receiptNumber, idNumber: payment.BillRefNumber, amount: Number(payment.TransAmount) || 0,
    paidAt, hiveSiteId: owner?.hive_site_id || '', hiveSiteName: owner?.hive_site_name || '', payerNumber: asText(payment.MSISDN),
  });
  return `${owner ? 'saved' : 'saved, but the short code is not in payment settings'}; ${loanNote}`;
}
