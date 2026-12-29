// Locks phones whose payment date has passed while the loan still has a balance and the phone is not locked.
// Meant to run on a schedule (see app/api/dimev3/runlockoverdue). It only ever LOCKS; unlocking happens
// when a payment arrives. Each run handles a limited batch, the next run picks up the rest.
import { mmres, mosyFlexQuickSel, mosySqlUpdate } from '../../../apiUtils/dataControl/dataUtils';
import { dime, logPayTrigger } from './loanPayment';

const maxPhonesPerRun = 200;
// "unlock pending" still counts as unlocked: the phone has not locked yet
const statusesToLock = ['unlocked', 'unlock_pending'];

const quoteList = (values) => values.map((value) => `'${mmres(String(value))}'`).join(',');
// Not toISOString(): the database connection already shifts it to Kenya time, so adding hours counted twice.
const todayInEastAfrica = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Nairobi' });

// Allocations whose expiry date is before today, that belong to a loan.
async function findExpiredAllocations() {
  return mosyFlexQuickSel(
    'devices_allocations', 'device_id, loan_id, next_expiration_date',
    `WHERE next_expiration_date IS NOT NULL AND next_expiration_date < '${todayInEastAfrica()}'
       AND loan_id IS NOT NULL AND loan_id <> '' ORDER BY next_expiration_date ASC LIMIT ${maxPhonesPerRun * 3}`
  );
}

// From the expired allocations, the phones that are overdue (loan still owes money) and not yet locked.
async function findPhonesToLock() {
  const expired = await findExpiredAllocations();
  if (!expired.length) return [];

  const owingLoans = await mosyFlexQuickSel('loans', 'loan_id', `WHERE balance > 0 AND loan_id IN (${quoteList(expired.map((row) => row.loan_id))})`);
  const owingLoanIds = new Set(owingLoans.map((row) => row.loan_id));
  const overdueDeviceIds = [...new Set(expired.filter((row) => owingLoanIds.has(row.loan_id)).map((row) => row.device_id))];
  if (!overdueDeviceIds.length) return [];

  const statusList = quoteList(statusesToLock);
  return mosyFlexQuickSel(
    'devices_list', 'device_id, imei1, imei2, hive_site_id, hive_site_name',
    `WHERE device_id IN (${quoteList(overdueDeviceIds)}) AND LOWER(lock_status) IN (${statusList}) LIMIT ${maxPhonesPerRun}`
  );
}

// Locks one phone and marks it "lock pending" so the next run does not lock it again.
async function lockPhone(device) {
  const imei = String(device.imei1 || device.imei2 || '').replace(/\D/g, '');
  if (!/^\d{15,18}$/.test(imei)) return 'noImei';
  const result = await dime().toggleLock({ imei, flag: 'LOCK', reason: 'Installment overdue', by: 'overdue-check' });
  await logPayTrigger(device, 'LOCK', result);
  if (!result.ok) return 'failed';
  await mosySqlUpdate('devices_list', { lock_status: 'lock_pending' }, {}, `device_id='${mmres(device.device_id)}'`);
  return 'locked';
}

// Returns how many phones were locked, failed, or had no usable IMEI.
export async function lockOverduePhones() {
  const phones = await findPhonesToLock();
  const counts = { checked: phones.length, locked: 0, failed: 0, noImei: 0 };
  for (const phone of phones) {
    try {
      counts[await lockPhone(phone)] += 1;
    } catch (error) {
      console.error(`[OVERDUE LOCK] ${phone.device_id}:`, error.message);
      counts.failed += 1;
    }
  }
  return counts;
}
