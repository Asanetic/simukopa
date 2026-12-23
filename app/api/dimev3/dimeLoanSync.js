// Brings a customer and their loans from Dime into Simu Kopa. Used by the "Sync client loans" button and by
// the M-Pesa payment flow (an old customer paying with an ID number we have never seen).
// Dime's money figures win over ours; every figure that changes is written to the system log for audit.
import { magicRandomStr, mmres, mosyFlexQuickSel, mosyRightNow, mosySqlInsert, mosySqlUpdate } from '../apiUtils/dataControl/dataUtils';
import { customerList, loanList } from '../../integrations/dime/client';
import { writeSystemLog } from './systemLog';

const quote = (value) => `'${mmres(String(value))}'`;
const siteRule = (siteId) => (siteId ? ` AND hive_site_id=${quote(siteId)}` : '');
const looksLikeRealNumber = (text) => /^\+?\d{9,15}$/.test(String(text || '').trim());
const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text);
const asDay = (value) => (value instanceof Date ? value.toISOString() : String(value ?? '')).slice(0, 10);

// What Dime's figures would change on our loan: { field: [ourValue, dimeValue] }. Empty when they already agree.
function figureChanges(existing, figures) {
  const changes = {};
  Object.entries(figures).forEach(([field, dimeValue]) => {
    const ourValue = existing[field];
    const same = field === 'next_payment_date' ? asDay(ourValue) === dimeValue : Number(ourValue) === Number(dimeValue);
    if (!same) changes[field] = [ourValue instanceof Date ? asDay(ourValue) : ourValue, dimeValue];
  });
  return changes;
}

// Copies one Dime loan into our Loans table ('added'), or refreshes its money figures ('updated' / 'unchanged').
// Fields only we know (device, deposit, installment, frequency) are never overwritten.
async function saveDimeLoan(dimeLoan, localClient, user) {
  // Only figures Dime really sent are used; a missing figure must never become zero over ours.
  const hasPrincipal = dimeLoan.principal !== null && dimeLoan.principal > 0;
  const hasTotalPayable = dimeLoan.total_payable !== null && dimeLoan.total_payable > 0;
  const figures = {};
  if (hasPrincipal) figures.principal = dimeLoan.principal;
  if (hasPrincipal && hasTotalPayable) {
    figures.interest = Math.max(0, Math.round(((dimeLoan.total_payable - dimeLoan.principal) / dimeLoan.principal) * 10000) / 100);
  }
  if (dimeLoan.total_paid !== null) figures.total_paid = dimeLoan.total_paid;
  if (dimeLoan.outstanding_balance !== null) figures.balance = dimeLoan.outstanding_balance;
  if (isDay(dimeLoan.next_due_day)) figures.next_payment_date = dimeLoan.next_due_day;
  const existing = await mosyFlexQuickSel('loans', '*', `WHERE loan_id=${quote(dimeLoan.loan_id)}${siteRule(localClient.hive_site_id)} LIMIT 1`, 'r');
  if (existing) {
    const changes = figureChanges(existing, figures);
    if (!Object.keys(changes).length) return 'unchanged';
    await mosySqlUpdate('loans', figures, {}, `primkey=${quote(existing.primkey)}`);
    await writeSystemLog({
      category: 'loans', action: 'Loan overridden by Dime', status: 'success',
      payload: JSON.stringify({ loan_id: dimeLoan.loan_id, client_id: localClient.client_id, changes }),
    }, user);
    return 'updated';
  }
  await mosySqlInsert('loans', {
    loan_id: dimeLoan.loan_id, client_id: localClient.client_id, device_id: '', deposit: 0, installment_amount: 0,
    date_issued: isDay(dimeLoan.issued_day) ? dimeLoan.issued_day : mosyRightNow(),
    hive_site_id: localClient.hive_site_id, hive_site_name: localClient.hive_site_name,
    principal: 0, interest: 0, total_paid: 0, balance: 0, ...figures,
  }, {});
  return 'added';
}

// Refreshes one loan we already have from Dime (Dime's figures win, changes are logged).
// Returns { result: 'updated' | 'unchanged' } or { problem }.
export async function pullOneLoan({ dimeClient, loan, user }) {
  const reply = await dimeClient.loanById({ loanId: loan.loan_id });
  if (!reply.ok) return { problem: 'Dime did not answer. Try again shortly.', reply };
  const dimeLoan = loanList(reply).find((found) => found.loan_id === String(loan.loan_id));
  if (!dimeLoan) return { problem: 'Dime has no loan with this loan id.', reply };
  return { result: await saveDimeLoan(dimeLoan, loan, user) };
}

// The Dime customer with this ID number, or null. { customer } | { problem } when Dime cannot be asked.
export async function findDimeCustomer(dimeClient, idNumber) {
  const reply = await dimeClient.customers({ idNumber });
  if (!reply.ok) return { problem: 'Dime could not be reached.' };
  const customer = customerList(reply).find((found) => String(found.id_number) === idNumber);
  return customer?.customer_id ? { customer } : { customer: null };
}

// Adds every loan Dime holds for this customer to Simu Kopa, or updates the ones we have.
// Returns { counts } or { problem }. A refused or cancelled application is not a loan the customer owes, so it is skipped.
export async function pullLoansForClient({ dimeClient, localClient, dimeCustomerId, user }) {
  const reply = await dimeClient.loansOfCustomer({ customerId: dimeCustomerId });
  if (!reply.ok) return { problem: 'Dime did not give the loans.', reply };

  const counts = { added: 0, updated: 0, unchanged: 0, skipped: 0 };
  for (const dimeLoan of loanList(reply)) {
    if (/reject|declin|cancel|fail/i.test(String(dimeLoan.status))) { counts.skipped += 1; continue; }
    counts[await saveDimeLoan(dimeLoan, localClient, user)] += 1;
  }
  return { counts };
}

// The client saved here with this ID number. When there is none, the customer is taken from Dime and saved as a new
// client of this business. Returns { client, created } or { problem }.
export async function ensureLocalClient({ dimeClient, idNumber, hiveSiteId, hiveSiteName, registeredBy }) {
  const existing = await mosyFlexQuickSel('clients', '*', `WHERE national_id_number=${quote(idNumber)}${siteRule(hiveSiteId)} LIMIT 1`, 'r');
  if (existing) return { client: existing, created: false };
  if (!hiveSiteId) return { problem: 'This paybill is not linked to a business yet, so the new client cannot be saved.' };

  const { customer, problem } = await findDimeCustomer(dimeClient, idNumber);
  if (problem) return { problem };
  if (!customer) return { problem: `No client with ID number ${idNumber} in Simu Kopa or on Dime.` };

  const newClient = {
    client_id: `CLT-${magicRandomStr(10).toUpperCase()}`, name: customer.full_name || 'Dime customer',
    phone: looksLikeRealNumber(customer.phone_number) ? customer.phone_number : '', // Dime may only give a scrambled number
    national_id_number: idNumber, national_id_type: 'NATIONAL_ID', date_registered: mosyRightNow(), registered_by: registeredBy,
    status: 'active', hive_site_id: hiveSiteId, hive_site_name: hiveSiteName || '',
    dime_synced: 'true', dime_customer_id: String(customer.customer_id),
  };
  await mosySqlInsert('clients', newClient, {});
  return { client: newClient, created: true };
}
