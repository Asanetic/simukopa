// POST /api/dimev3/partner/payments/c2b   (add ?key=... only when MPESA_IPN_KEY is set)
// The M-Pesa "confirmation URL": Safaricom calls it after a customer pays, and the payment is saved in `transactions`.
// STK push results are accepted on the same link: add &shortcode=<paybill or till>&account=<reference> to it.
import fs from 'fs';
import path from 'path';
import { hasValidLinkKey, readPaymentBody, saveMpesaPayment } from '../mpesaStore';

const accepted = () => Response.json({ ResultCode: 0, ResultDesc: 'Accepted' });
const failed = (status) => Response.json({ ResultCode: 1, ResultDesc: 'Failed' }, { status });

// STK push results come in a different shape; turn one into the same fields as a normal C2B payment.
function fromStkResult(stkResult, requestUrl) {
  const details = Object.fromEntries((stkResult.CallbackMetadata?.Item || []).map((item) => [item.Name, item.Value]));
  const { searchParams } = new URL(requestUrl);
  return {
    TransactionType: 'STK Push',
    TransID: details.MpesaReceiptNumber,
    TransTime: details.TransactionDate,
    TransAmount: details.Amount,
    BusinessShortCode: searchParams.get('shortcode') || '',
    BillRefNumber: searchParams.get('account') || '',
    MSISDN: details.PhoneNumber,
  };
}

// Last resort when the database is unavailable: keep the payment in a file so it can be entered later.
function keepUnsavedPayment(rawBody) {
  try {
    const logFolder = path.join(process.cwd(), 'logs');
    fs.mkdirSync(logFolder, { recursive: true });
    fs.appendFileSync(path.join(logFolder, 'mpesa-ipn-unsaved.log'), JSON.stringify({ at: nairobiTime(), rawBody }) + '\n');
    return true;
  } catch (e) {
    console.error('[MPESA IPN] could not keep the unsaved payment:', e.message);
    return false;
  }
}

const nairobiTime = () => new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Nairobi' });

export async function POST(request) {
  if (!hasValidLinkKey(request)) return failed(401);

  const rawBody = await request.text().catch(() => '');
  let payment = readPaymentBody(rawBody);

  const stkResult = payment?.Body?.stkCallback;
  if (stkResult) {
    // cancelled or failed prompt: nothing was paid
    if (Number(stkResult.ResultCode) !== 0) return accepted();
    payment = fromStkResult(stkResult, request.url);
  }

  // without a receipt number this is not a payment (empty test call, wrong format)
  if (!payment.TransID) return accepted();

  try {
    const outcome = await saveMpesaPayment(payment, rawBody);
    console.log(`[MPESA IPN] ${payment.TransID} ${outcome}`);
  } catch (e) {
    console.error(`[MPESA IPN] ${payment.TransID} not saved:`, e.message);
    if (!keepUnsavedPayment(rawBody)) return failed(500);
  }
  return accepted();
}
