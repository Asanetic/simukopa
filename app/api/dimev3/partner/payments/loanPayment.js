// Turns an M-Pesa payment into a loan repayment.
// The customer pays to the paybill using their ID number as the account. We ask Dime which loans that
// customer has, find the one that also exists here (Dime's loan id is the same in both systems), record
// the payment, move the phone's expiry forward, and unlock the phone if it is locked.
// Anything we cannot match is flagged on the payment so a person can deal with it. Money is never lost.
import { magicRandomStr, mmres, mosyFlexQuickSel, mosyRightNow, mosySqlInsert, mosySqlUpdate } from '../../../apiUtils/dataControl/dataUtils';
import { createDimeClient, customerList, dimeConfigFromEnv, fileLogger, loanList } from '../../../../integrations/dime/client';
import { dimeLogRow, writeSystemLog } from '../../systemLog';
import { interpretDeviceState } from '../../../../integrations/dime/interpret';
import { balanceText, findClientForMessage, paymentReceivedText, textClient, unlockedText } from './clientMessages';

const needsReviewFlag = 'NEEDS REVIEW';
const eastAfricaOffsetSeconds = 3 * 3600;
const mpesaPaymentMode = 'M-PESA';

// Payments always act on the real phone (never sample mode), whatever DIME_SAMPLE says.
// Every Dime call is logged (file + system log), so a payment that does not go through can be traced.
let dimeClient; // one instance keeps the login token
export const dime = () => {
  if (!dimeClient) {
    const config = { ...dimeConfigFromEnv(), sample: false };
    const toFile = fileLogger(config.logFile);
    const logger = async (entry) => {
      const row = dimeLogRow(entry);
      if (row) await writeSystemLog(row);
      await toFile(entry);
    };
    dimeClient = createDimeClient(config, { logger });
  }
  return dimeClient;
};

const quote = (value) => `'${mmres(String(value))}'`;
const roundMoney = (value) => Math.round(value * 100) / 100;
const todayInEastAfrica = () => new Date(Date.now() + eastAfricaOffsetSeconds * 1000).toISOString().slice(0, 10);

// How far one paid installment pushes the expiry. Read from the loan's frequency, else its duration type.
function periodOf(loan) {
  const text = `${loan.payment_frequency || ''} ${loan.duration_type || ''}`.toUpperCase();
  if (text.includes('DAY')) return { days: 1, months: 0 };
  if (text.includes('WEEK')) return { days: 7, months: 0 };
  if (text.includes('MONTH')) return { days: 0, months: 1 };
  return null;
}

// "2026-12-22" plus a number of periods -> a new "YYYY-MM-DD".
function addPeriods(dayText, period, count) {
  const date = new Date(`${dayText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + period.days * count);
  date.setUTCMonth(date.getUTCMonth() + period.months * count);
  return date.toISOString().slice(0, 10);
}

// Saves what happened on the payment row itself, so it shows up in the payments list.
async function markPayment(receiptNumber, { flag = '', remark, clientId = '' }) {
  await mosySqlUpdate('transactions', {
    flag_state: flag, trx_remark: remark, client_id: clientId, used_status: flag ? '0' : '1',
  }, {}, `trx_id=${quote(receiptNumber)} AND processor='Daraja'`);
}

// Finds the one open loan here that Dime also holds for this ID number. Returns { loan } or { problem }.
async function findOpenLoanOnDime(idNumber, hiveSiteId) {
  const customers = await dime().customers({ idNumber });
  if (!customers.ok) return { problem: 'Dime could not be reached. Record this payment by hand.' };
  const customer = customerList(customers).find((found) => String(found.id_number) === idNumber);
  if (!customer?.customer_id) return { problem: `Dime has no customer with ID number ${idNumber}.` };

  const dimeLoans = await dime().loansOfCustomer({ customerId: customer.customer_id });
  if (!dimeLoans.ok) return { problem: 'Dime could not list this customer\'s loans. Record this payment by hand.' };
  const dimeLoanIds = loanList(dimeLoans).map((dimeLoan) => quote(dimeLoan.loan_id));
  if (!dimeLoanIds.length) return { problem: 'Dime shows no loans for this customer.' };

  const siteRule = hiveSiteId ? ` AND hive_site_id=${quote(hiveSiteId)}` : '';
  const openLoans = await mosyFlexQuickSel(
    'loans',
    'loan_id, client_id, device_id, balance, total_paid, installment_amount, payment_frequency, duration_type, hive_site_id, hive_site_name',
    `WHERE loan_id IN (${dimeLoanIds.join(',')}) AND balance > 0${siteRule} ORDER BY primkey DESC LIMIT 5`
  );
  if (!openLoans.length) return { problem: 'This customer has no unpaid loan in Simu Kopa.' };
  if (openLoans.length > 1) return { problem: 'This customer has more than one unpaid loan. Choose the loan by hand.' };
  return { loan: openLoans[0] };
}

// Backup when Dime cannot answer or does not list the loan: the client saved here with this ID number.
async function findOpenLoanByClient(idNumber, hiveSiteId) {
  const siteRule = hiveSiteId ? ` AND hive_site_id=${quote(hiveSiteId)}` : '';
  const clients = await mosyFlexQuickSel('clients', 'client_id', `WHERE national_id_number=${quote(idNumber)}${siteRule} LIMIT 5`);
  if (!clients.length) return { problem: 'No client with this ID number is saved in Simu Kopa.' };
  const openLoans = await mosyFlexQuickSel(
    'loans',
    'loan_id, client_id, device_id, balance, total_paid, installment_amount, payment_frequency, duration_type, hive_site_id, hive_site_name',
    `WHERE client_id IN (${clients.map((found) => quote(found.client_id)).join(',')}) AND balance > 0 ORDER BY primkey DESC LIMIT 5`
  );
  if (!openLoans.length) return { problem: 'This customer has no unpaid loan in Simu Kopa.' };
  if (openLoans.length > 1) return { problem: 'This customer has more than one unpaid loan. Choose the loan by hand.' };
  return { loan: openLoans[0] };
}

// Dime first; if that finds no loan, the client's own saved loans.
async function findOpenLoan(idNumber, hiveSiteId) {
  const onDime = await findOpenLoanOnDime(idNumber, hiveSiteId);
  if (onDime.loan) return onDime;
  const byClient = await findOpenLoanByClient(idNumber, hiveSiteId);
  return byClient.loan ? { loan: byClient.loan, viaClient: true } : onDime;
}

// Adds the payment to the loan. A payment above the balance simply clears the loan.
// Shared with the manual "Add repayment" screen (manualRepayment.js).
export async function recordRepayment(loan, { amount, referenceNumber, paidAt, paymentMode, remark }) {
  const previousBalance = Number(loan.balance) || 0;
  const newBalance = roundMoney(Math.max(previousBalance - amount, 0));
  const extraPaid = roundMoney(Math.max(amount - previousBalance, 0));

  await mosySqlInsert('loans_repayments', {
    payment_id: magicRandomStr(7), payment_date: paidAt, paid_amount: String(amount), loan_id: loan.loan_id,
    client_id: loan.client_id, device_id: loan.device_id, payment_mode: paymentMode,
    previous_balance: String(previousBalance), new_balance: String(newBalance),
    remark: `${remark}${extraPaid ? `. KES ${extraPaid} above the balance, loan cleared` : ''}`,
    hive_site_id: loan.hive_site_id || '', hive_site_name: loan.hive_site_name || '', ref_number: referenceNumber,
  }, {});

  await mosySqlUpdate('loans', {
    balance: String(newBalance), total_paid: String(roundMoney((Number(loan.total_paid) || 0) + amount)),
    last_payment_date: paidAt, last_paid_amount: String(amount),
  }, {}, `loan_id=${quote(loan.loan_id)}`);
  return { newBalance, extraPaid };
}

export async function logPayTrigger(device, logType, result) {
  await mosySqlInsert('paytrigger_logs', {
    log_id: magicRandomStr(7), date: mosyRightNow(), device_id: device.device_id, log_type: logType,
    payload: result.payload || '', response: result.raw || result.message, status: result.ok ? 'success' : 'failed',
    hive_site_id: device.hive_site_id || '', hive_site_name: device.hive_site_name || '',
  }, {}).catch((error) => console.error('[LOAN PAYMENT] PayTrigger log not saved:', error.message));
}

// One installment (or more) paid: the phone may work for that many more periods, counted from the later of
// its current expiry and today. Returns the new expiry day, or '' when it could not be pushed.
async function pushExpiry(loan, device, imei, installmentsPaid) {
  const period = periodOf(loan);
  if (!period) return '';
  const allocation = await mosyFlexQuickSel(
    'devices_allocations', 'primkey, next_expiration_date',
    `WHERE device_id=${quote(loan.device_id)} AND loan_id=${quote(loan.loan_id)} ORDER BY primkey DESC LIMIT 1`, 'r'
  );
  const currentExpiry = String(allocation?.next_expiration_date || '').slice(0, 10);
  const startDay = currentExpiry > todayInEastAfrica() ? currentExpiry : todayInEastAfrica();
  const newExpiry = addPeriods(startDay, period, installmentsPaid);

  const expiration = Math.floor(Date.parse(`${newExpiry}T23:59:59+03:00`) / 1000);
  const result = await dime().enroll([{ imei, expiration }]);
  await logPayTrigger(device, 'ENROLL', result);
  if (!result.ok) return '';

  await mosySqlUpdate('loans', { next_payment_date: newExpiry }, {}, `loan_id=${quote(loan.loan_id)}`);
  if (allocation) await mosySqlUpdate('devices_allocations', { next_expiration_date: newExpiry }, {}, `primkey=${Number(allocation.primkey)}`);
  return newExpiry;
}

// Our record says locked -> unlock. Otherwise ask the phone, and unlock unless it confirms it is already unlocked.
async function unlockIfLocked(device, imei) {
  if (!/^locked$/i.test(device.lock_status || '')) {
    const phoneState = await dime().deviceState({ imei });
    if (phoneState.ok && interpretDeviceState(phoneState.data, 'UNLOCK').state === 'UNLOCKED') return 'already unlocked';
  }
  const result = await dime().toggleLock({ imei, flag: 'UNLOCK', reason: 'Installment paid', by: 'mpesa-payment' });
  await logPayTrigger(device, 'UNLOCK', result);
  if (!result.ok) return 'unlock FAILED';
  // "pending" until the phone confirms; the overdue check treats it as unlocked, so it is locked again if the date passes
  await mosySqlUpdate('devices_list', { lock_status: 'unlock_pending' }, {}, `device_id=${quote(device.device_id)}`);
  return 'unlock sent';
}

// Expiry first, then unlock, so the phone does not lock again straight away on an old date.
async function releaseDevice(loan, installmentsPaid) {
  const device = await mosyFlexQuickSel(
    'devices_list', 'device_id, imei1, imei2, lock_status, hive_site_id, hive_site_name',
    `WHERE device_id=${quote(loan.device_id)} LIMIT 1`, 'r'
  );
  const imei = String(device?.imei1 || device?.imei2 || '').replace(/\D/g, '');
  if (!/^\d{15,18}$/.test(imei)) return 'phone has no valid IMEI';

  const newExpiry = await pushExpiry(loan, device, imei, installmentsPaid);
  const unlockNote = await unlockIfLocked(device, imei);
  if (unlockNote === 'unlock sent') {
    const client = await findClientForMessage({ clientId: loan.client_id });
    await textClient(client, unlockedText(client, newExpiry));
  }
  return `${newExpiry ? `expiry ${newExpiry}` : 'expiry NOT changed'}, ${unlockNote}`;
}

// The installment is what the customer must pay to keep the phone working; a cleared loan counts as paid.
// Enough paid -> move the expiry and unlock; less -> leave the phone alone. Shared with the Dime payment link (ipn).
export async function updatePhoneForPayment(loan, amount, newBalance) {
  const installment = Number(loan.installment_amount) || 0;
  let installmentsPaid = installment > 0 ? Math.floor((amount + 0.005) / installment) : 0;
  if (newBalance === 0) installmentsPaid = Math.max(installmentsPaid, 1);
  if (installmentsPaid < 1) return `less than one installment (KES ${installment}), phone left as it is`;
  return releaseDevice(loan, installmentsPaid).catch((error) => `phone step failed (${error.message})`);
}

// Entry point, called right after a payment is saved. Never throws: whatever happens ends up in the payment's remark.
export async function settleLoanPayment({ receiptNumber, idNumber, amount, paidAt, hiveSiteId, payerNumber = '' }) {
  try {
    const accountId = String(idNumber || '').trim();
    const idOwner = await findClientForMessage({ idNumber: accountId, hiveSiteId });
    await textClient(idOwner, paymentReceivedText(idOwner, amount, receiptNumber), payerNumber);

    if (!/^[A-Za-z0-9-]{4,20}$/.test(accountId)) {
      await markPayment(receiptNumber, { flag: needsReviewFlag, remark: 'The account number is not a valid ID number.' });
      return 'flagged: bad account number';
    }

    const found = await findOpenLoan(accountId, hiveSiteId);
    if (found.problem) {
      await markPayment(receiptNumber, { flag: needsReviewFlag, remark: found.problem });
      return `flagged: ${found.problem}`;
    }

    const { loan } = found;
    const { newBalance, extraPaid } = await recordRepayment(loan, {
      amount, referenceNumber: receiptNumber, paidAt, paymentMode: mpesaPaymentMode,
      remark: `M-Pesa receipt ${receiptNumber}, paid with ID ${accountId}`,
    });

    const loanOwner = await findClientForMessage({ clientId: loan.client_id });
    const balanceTextResult = await textClient(loanOwner, balanceText(loanOwner, amount, newBalance), payerNumber);

    const phoneNote = await updatePhoneForPayment(loan, amount, newBalance);

    const summary = `Loan ${loan.loan_id}${found.viaClient ? ' (found by client ID, Dime gave no loan)' : ''}: balance now ${newBalance}${extraPaid ? `, extra ${extraPaid}` : ''}; balance text: ${balanceTextResult}; ${phoneNote}`;
    await markPayment(receiptNumber, { remark: summary, clientId: loan.client_id });
    return summary;
  } catch (error) {
    console.error('[LOAN PAYMENT] not applied:', error.message);
    await markPayment(receiptNumber, { flag: needsReviewFlag, remark: 'The payment was saved but could not be applied to a loan. Check it by hand.' }).catch(() => {});
    return 'flagged: could not apply';
  }
}
