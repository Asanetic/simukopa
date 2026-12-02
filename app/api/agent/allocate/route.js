import { query, transaction, agentRoute, newId, AgentError } from '../agentDb';
import { findDevice } from '../terms';
import { readPhotos, savePhotos, removePhotos } from '../photos';
import { applyLoan, enrollDevice, customerForLoan, loanProduct, expiryFor } from '../dime';
import { quote, upfront } from '../../../agent/quote';

const inFlight = new Set(); // devices with an application running (double-submit guard)
const NEXT = { DAILY: ['INTERVAL 1 DAY', 'DAYS'], WEEKLY: ['INTERVAL 1 WEEK', 'WEEKS'], MONTHLY: ['INTERVAL 1 MONTH', 'MONTHS'] };

// Dime loan application, then loan + payment + application in one transaction, then enrolment
export const POST = agentRoute(async (request, { agentId, siteId }) => {
  const form = await request.formData();
  const { clientId, imei, mpesaCode, amountPaid, productId, productName, nextOfKin, mpesaStatement, notes } = Object.fromEntries(form);

  const code = String(mpesaCode || '').toUpperCase();
  const paid = Number(amountPaid) || 0;
  if (!/^[A-Z0-9]{10}$/.test(code)) throw new AgentError('Enter the 10-character M-Pesa code.');
  if (!productId) throw new AgentError('Pick a loan product.');

  if (![nextOfKin, mpesaStatement].every((answer) => ['Yes', 'No'].includes(answer))) throw new AgentError('Answer the next of kin and M-Pesa statement questions.');

  const client = await customerForLoan(String(clientId || ''), siteId);
  const { device, product } = await findDevice(imei, siteId);

  // the deposit and loan amount come from the device's price, not from the browser
  const { deposit, fee, due, loan: amount } = upfront(product.price);
  if (paid < due) throw new AgentError(`Collect at least the deposit of KSh ${deposit}.`);
  const extra = paid - due; // only money above the deposit reduces the balance

  // figures are worked out from Dime's own product settings, never taken from the browser
  const dimeProduct = await loanProduct(productId, productName);
  const terms = quote(dimeProduct.settings, amount);
  if (!terms) throw new AgentError('That Dime product has no usable loan terms.');
  if (Number(amount) < terms.minimum) throw new AgentError(`The minimum loan for this product is KSh ${terms.minimum}.`);
  if (extra > terms.total + fee) throw new AgentError('The amount paid is more than the loan total.');

  const [spent] = await query('SELECT primkey FROM loans_repayments WHERE ref_number = ? LIMIT 1', [code]);
  if (spent) throw new AgentError('That M-Pesa code has already been used.', 409);

  const photos = await readPhotos(form, { boxPhoto: 'box and IMEI photo', customerPhoto: 'customer photo' });
  if (inFlight.has(device.device_id)) throw new AgentError('An application for this device is already in progress.', 409);
  inFlight.add(device.device_id);

  let paths = {};
  let loan;
  try {
    paths = await savePhotos(photos);
    loan = await applyLoan(client, productId, amount);
  } catch (err) {
    inFlight.delete(device.device_id);
    await removePhotos(paths);
    throw err;
  }

  // sample mode returns a fixed fake id, so use our own there
  const loanId = loan.sample ? newId('LN-') : loan.loanId;
  const reply = loan.sample ? {} : loan.data;
  const total = Number(reply.total_amount) || terms.total;
  const installment = Number(reply.installment_amount) || terms.installment;
  const dueOn = /^\d{4}-\d{2}-\d{2}/.exec(String(reply.next_repayment_due_date || ''))?.[0] || null;
  const [nextDue, durationType] = NEXT[terms.frequency];
  const interest = Math.round(((total - terms.principal) / terms.principal) * 10000) / 100;
  const repayable = total + fee; // Dime's loan figures exclude our fee
  const balance = repayable - extra;
  const site = [device.hive_site_id, device.hive_site_name];
  const expiry = expiryFor(reply.next_repayment_due_date);

  await transaction(async (run) => {
    // claiming the device first stops two agents issuing the same one
    const claimed = await run("UPDATE devices_list SET status = 'issued' WHERE device_id = ? AND LOWER(status) = 'available'", [device.device_id]);
    if (!claimed.affectedRows) throw new AgentError('That device is no longer available.', 409);

    await run(
      `INSERT INTO loans (loan_id, client_id, device_id, date_issued, principal, interest, deposit, next_payment_date,
         payment_frequency, duration_type, installment_amount, total_paid, balance, last_payment_date, last_paid_amount, hive_site_id, hive_site_name)
       VALUES (?, ?, ?, NOW(), ?, ?, ?, COALESCE(?, DATE_ADD(NOW(), ${nextDue})), ?, ?, ?, ?, ?, IF(? > 0, NOW(), NULL), ?, ?, ?)`,
      [loanId, client.client_id, device.device_id, terms.principal, interest, deposit, dueOn, terms.frequency, durationType,
        Math.ceil((repayable / terms.count) * 100) / 100, extra, balance, extra, extra, ...site]
    );
      await run(
        `INSERT INTO loans_repayments (payment_id, payment_date, paid_amount, loan_id, client_id, device_id, payment_mode,
           previous_balance, new_balance, remark, hive_site_id, hive_site_name, ref_number)
         VALUES (?, NOW(), ?, ?, ?, ?, 'M-PESA', ?, ?, ?, ?, ?, ?)`,
        [newId('PAY-'), paid, loanId, client.client_id, device.device_id, repayable, balance,
          `Paid at application: deposit ${deposit}, to loan ${extra}`, ...site, code]
      );
    await run(
      `INSERT INTO device_applications (location_id, device_id, loan_id, allocation_date, status, hive_site_id, hive_site_name, client_id, allocated_by, box_photo, customer_photo, next_expiration_date, review_status, next_of_kin_provided, mpesa_statement_provided, rate_per_month, term_months, processing_fee, payday_note)
       VALUES (?, ?, ?, NOW(), 'ISSUED', ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?)`,
      [newId(), device.device_id, loanId, ...site, client.client_id, agentId, paths.boxPhoto, paths.customerPhoto, expiry.date, nextOfKin, mpesaStatement,
        terms.ratePerMonth ?? null, terms.months ?? null, fee, String(notes || '').trim().slice(0, 255) || null]
    );
  }).catch(async (err) => {
    await removePhotos(paths);
    if (loan.sample) throw err;
    console.error(`Dime loan ${loanId} applied but not saved:`, err);
    throw new AgentError(`The loan was applied (${loanId}) but could not be saved here. Do not apply again; contact support.`, 500);
  }).finally(() => inFlight.delete(device.device_id));

  const enrolled = await enrollDevice(device, imei, expiry.epoch);

  return { ref: loanId, product, terms: { ...terms, total, installment }, deposit, fee, paid, pending: !!loan.pending, sample: loan.sample, enrolled, expiresOn: expiry.date };
});
