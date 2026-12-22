// Adds a repayment by hand (cash, bank, M-Pesa received elsewhere) from the Add repayment screen.
// It does exactly what an M-Pesa payment does: records it on the loan, texts the customer the balance,
// and moves the phone's expiry and unlocks it when at least one installment is covered.
import { mmres, mosyFlexQuickSel, mosyRightNow } from '../../../apiUtils/dataControl/dataUtils';
import { balanceText, findClientForMessage, textClient } from './clientMessages';
import { recordRepayment, updatePhoneForPayment } from './loanPayment';

export const paymentModes = ['Cash', 'M-PESA', 'Bank', 'Other'];
const largestPayment = 10000000; // a typo guard: more than this is certainly a mistake
const longestReference = 100;

const quote = (value) => `'${mmres(String(value))}'`;
const loanColumns = 'loan_id, client_id, device_id, balance, total_paid, installment_amount, payment_frequency, duration_type, hive_site_id, hive_site_name';

// The loans that still owe money for a loan, a device or a client (whichever the screen was opened from).
export async function listOpenLoans({ loanId, deviceId, clientId }, hiveSiteId) {
  const column = loanId ? 'loan_id' : deviceId ? 'device_id' : clientId ? 'client_id' : '';
  if (!column) return [];
  const siteRule = hiveSiteId ? ` AND hive_site_id=${quote(hiveSiteId)}` : '';
  const loans = await mosyFlexQuickSel('loans', loanColumns, `WHERE ${column}=${quote(loanId || deviceId || clientId)} AND balance > 0${siteRule} ORDER BY primkey DESC LIMIT 20`);

  // the screen shows who owes and when the phone expires, so the person can pick the right loan
  return Promise.all(loans.map(async (loan) => {
    const owner = await findClientForMessage({ clientId: loan.client_id });
    const allocation = await mosyFlexQuickSel('devices_allocations', 'next_expiration_date', `WHERE loan_id=${quote(loan.loan_id)} ORDER BY primkey DESC LIMIT 1`, 'r');
    return { ...loan, client_name: owner?.name || '', expiry_date: String(allocation?.next_expiration_date || '').slice(0, 10) };
  }));
}

// Returns { problem } when something is wrong with what was typed, else { ok, newBalance, message }.
export async function addManualRepayment({ loanId, amount, paymentMode, referenceNumber }, user) {
  const paidAmount = Math.round(Number(amount) * 100) / 100;
  const reference = String(referenceNumber || '').trim();
  if (!(paidAmount > 0) || paidAmount > largestPayment) return { problem: 'Enter the amount paid, above zero.' };
  if (!paymentModes.includes(paymentMode)) return { problem: 'Choose how the customer paid.' };
  if (reference.length > longestReference) return { problem: 'The reference is too long.' };

  const [loan] = await mosyFlexQuickSel('loans', loanColumns, `WHERE loan_id=${quote(loanId)} AND balance > 0${user?.hive_site_id ? ` AND hive_site_id=${quote(user.hive_site_id)}` : ''} LIMIT 1`);
  if (!loan) return { problem: 'This loan was not found or is already fully paid.' };

  if (reference && await mosyFlexQuickSel('loans_repayments', 'payment_id', `WHERE ref_number=${quote(reference)} LIMIT 1`, 'r')) {
    return { problem: 'A payment with this reference was already recorded.' };
  }

  const { newBalance, extraPaid } = await recordRepayment(loan, {
    amount: paidAmount, referenceNumber: reference, paidAt: mosyRightNow(), paymentMode,
    remark: `Added by ${user?.name || user?.email || 'staff'}${reference ? `, reference ${reference}` : ''}`,
  });

  // best effort from here: the repayment is already saved
  const owner = await findClientForMessage({ clientId: loan.client_id });
  await textClient(owner, balanceText(owner, paidAmount, newBalance));
  const phoneNote = await updatePhoneForPayment(loan, paidAmount, newBalance).catch((error) => `phone step failed (${error.message})`);
  return { ok: true, newBalance, message: `Repayment saved. Balance is now KES ${newBalance}${extraPaid ? ` (KES ${extraPaid} extra)` : ''}. Phone: ${phoneNote}.` };
}
