// App glue between this platform's data and the reusable Dime client (app/integrations/dime).
// The browser only sends record ids: IMEI and ID number are always read from the database here.

import { processAuthToken } from '../../auth/authManager';
import { magicRandomStr, mosyFlexQuickSel, mosySqlInsert, mosySqlUpdate, mmres } from '../../apiUtils/dataControl/dataUtils';
import { validateRoleAccess } from '../validateRoleAccess';
import { syncDeviceStatus } from '../devicesallocations/syncDeviceStatus';
import { AsyncLocalStorage } from 'node:async_hooks';
import { dimeLogRow, writeSystemLog } from '../systemLog';
import { createDimeClient, fileLogger, customerList, loanList, customerQuery, dimeConfigFromEnv, loanOutcome, dimeUserMessage, isAdult, ADULT_PROBLEM } from '../../../integrations/dime/client';
import { interpretDeviceState } from '../../../integrations/dime/interpret';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let client; // one instance keeps the token cache; module scope, so a code reload rebuilds it
const caller = new AsyncLocalStorage(); // who the current request belongs to, for the logs

// every call goes to the log file; the ones worth keeping also go to system_logs
function dimeLogger(config) {
  const toFile = fileLogger(config.logFile);
  return async (entry) => {
    const row = dimeLogRow(entry);
    if (row) await writeSystemLog(row, caller.getStore());
    await toFile(entry);
  };
}
const dime = () => {
  if (!client) {
    const config = dimeConfigFromEnv();
    client = createDimeClient(config, { logger: dimeLogger(config) });
  }
  return client;
};
const allocating = new Set(); // devices with an application in flight (double-click guard)

const q = (v) => `'${mmres(String(v))}'`;
const one = async (table, where) => (await mosyFlexQuickSel(table, '*', `WHERE ${where} LIMIT 1`))[0] || null;
const sqlNow = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '); // EAT
// failed Dime results reach the screen as a plain sentence (the logs keep the full reply)
const readable = (r) => (r && r.ok === false ? { ...r, message: dimeUserMessage(r) } : r);
const reply = (body, status = 200) => Response.json({
  status: 'success', ...body,
  ...Object.fromEntries(['result', 'loan', 'enroll'].filter((k) => body[k]).map((k) => [k, readable(body[k])])),
}, { status });
const refuse = (message) => Response.json({ status: 'error', message });

function authorize(request, action) {
  const { valid, reason, data } = processAuthToken(request);
  if (!valid) return { error: Response.json({ status: 'unauthorized', message: reason }, { status: 403 }) };
  const access = validateRoleAccess({ table: 'devices_list', source: 'dime', action, role: 'manage_deviceslist', authData: data });
  if (!access.valid) return { error: refuse(access.message) };
  caller.enterWith(data);
  return { user: data };
}

// Same tenant rule as the list screens: a user only reaches their own site's records.
const inSite = (siteId) => (siteId ? ` AND hive_site_id=${q(siteId)}` : '');

// The device, its IMEI, and its current (not returned) allocation with that client.
async function loadContext(deviceId, siteId) {
  const device = deviceId ? await one('devices_list', `device_id=${q(deviceId)}${inSite(siteId)}`) : null;
  if (!device) return null;
  const allocation = await one('devices_allocations', `device_id=${q(deviceId)} AND LOWER(COALESCE(status,'')) <> 'returned' ORDER BY primkey DESC`);
  const client = allocation?.client_id ? await one('clients', `client_id=${q(allocation.client_id)}`) : null;
  return { device, allocation, client, imei: String(device.imei1 || device.imei2 || '').replace(/\D/g, '') };
}

// Live actions are also recorded in the app's own Lock Logs. The call log file has the full detail.
async function recordLog(device, type, result) {
  if (result.sample) return;
  try {
    await mosySqlInsert('paytrigger_logs', {
      log_id: magicRandomStr(7), date: sqlNow(), device_id: device.device_id, log_type: type,
      payload: result.payload || '', response: result.raw || result.message, status: result.ok ? 'success' : 'failed',
      hive_site_id: device.hive_site_id, hive_site_name: device.hive_site_name,
    }, {});
  } catch (err) {
    console.error('Lock log not saved:', err.message);
  }
}

// Live only: keep a local allocation that points at the Dime loan.
async function recordAllocation({ device, allocation }, client, loanId, expiration) {
  const expiresOn = new Date((expiration + 3 * 3600) * 1000).toISOString().slice(0, 10); // EAT
  const fields = { loan_id: loanId, client_id: client.client_id, status: 'ISSUED', next_expiration_date: expiresOn };
  if (allocation) {
    await mosySqlUpdate('devices_allocations', fields, {}, `primkey=${q(allocation.primkey)}`);
  } else {
    await mosySqlInsert('devices_allocations', {
      location_id: magicRandomStr(7), device_id: device.device_id, allocation_date: sqlNow(), ...fields,
      hive_site_id: device.hive_site_id, hive_site_name: device.hive_site_name,
    }, {});
  }
  await syncDeviceStatus(device.device_id);
}

// Live only: the approved loan in our own Loans table. Figures come from Dime's reply where it gives them;
// loans.interest is a percentage, so it is only filled when the reply shows a total above the principal.
async function recordLoan({ device }, client, loanId, amount, reply_) {
  if (await one('loans', `loan_id=${q(loanId)}${inSite(device.hive_site_id)}`)) return;
  const data = reply_ && typeof reply_ === 'object' ? reply_ : {};
  const principal = Number(data.principal ?? data.amount ?? amount) || 0;
  const balance = Number(data.balance ?? data.outstanding_balance ?? data.total_amount ?? principal) || principal;
  const dueOn = String(data.next_repayment_due_date || '').slice(0, 10);
  await mosySqlInsert('loans', {
    loan_id: loanId, client_id: client.client_id, device_id: device.device_id, date_issued: sqlNow(),
    principal, interest: balance > principal ? Math.round(((balance - principal) / principal) * 10000) / 100 : 0,
    deposit: 0, total_paid: 0, balance, installment_amount: Number(data.installment_amount) || 0,
    ...(/^\d{4}-\d{2}-\d{2}$/.test(dueOn) ? { next_payment_date: dueOn } : {}),
    hive_site_id: device.hive_site_id, hive_site_name: device.hive_site_name,
  }, {});
}

const findOnDime = async (idNumber) => customerList(await dime().customers({ idNumber })).find((c) => String(c.id_number) === idNumber);

function checkRegistration(input = {}) {
  const text = (key) => String(input[key] ?? '').trim();
  const body = {
    id_number: text('id_number'), first_name: text('first_name'), middle_name: text('middle_name'), last_name: text('last_name'),
    phone_number: text('phone_number').replace(/[\s+-]/g, '').replace(/^0/, '254'), email: text('email'),
    date_of_birth: text('date_of_birth'), gender: text('gender'), borrower_type: text('borrower_type'),
  };
  let problem = '';
  if (!body.id_number || body.id_number.length > 10) problem = 'ID number is required (at most 10 characters).';
  else if (!body.first_name || !body.last_name) problem = 'First and last name are required.';
  else if ([body.first_name, body.middle_name, body.last_name].some((n) => n.length > 30)) problem = 'Each name can be at most 30 characters.';
  else if (!/^\d{9,15}$/.test(body.phone_number)) problem = 'Enter a valid phone number.';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date_of_birth) || !(Date.parse(body.date_of_birth) < Date.now())) problem = 'Enter a valid date of birth.';
  else if (!isAdult(body.date_of_birth)) problem = ADULT_PROBLEM;
  else if (!['Male', 'Female'].includes(body.gender)) problem = 'Gender must be Male or Female.';
  else if (!['Secured', 'Unsecured'].includes(body.borrower_type)) problem = 'Borrower type must be Secured or Unsecured.';
  if (!body.middle_name) delete body.middle_name;
  if (!body.email) delete body.email;
  return { body, problem };
}

// Marks the matching local client (if any) as synced with Dime.
async function markSynced(clientId, body, dimeId, siteId) {
  const local = await one('clients', (clientId ? `client_id=${q(clientId)}` : `national_id_number=${q(body.id_number)}`) + inSite(siteId));
  if (!local) return;
  await mosySqlUpdate('clients', {
    dime_synced: 'true', dime_customer_id: String(dimeId || ''), date_of_birth: body.date_of_birth,
    gender: local.gender || body.gender, borrower_type: body.borrower_type, national_id_number: local.national_id_number || body.id_number,
  }, {}, `primkey=${q(local.primkey)}`);
}

async function register({ clientId, customer }, siteId) {
  const { body, problem } = checkRegistration(customer);
  if (problem) return refuse(problem);
  const picked = (found) => ({ name: found?.full_name || [body.first_name, body.middle_name, body.last_name].filter(Boolean).join(' '), national_id_number: body.id_number });

  const existing = await findOnDime(body.id_number); // a real read, also in sample mode
  if (existing) {
    await markSynced(clientId, body, existing.customer_id, siteId);
    return reply({ synced: true, customer: picked(existing), result: null, note: `Dime already has this ID number (${existing.full_name}), so nothing was registered. Marked as synced.` });
  }

  const result = await dime().registerCustomer(body);
  if (!result.ok) return reply({ synced: false, result, note: 'Registration failed.' });
  if (result.sample) return reply({ synced: false, result, note: 'Sample only: nothing was registered or marked synced.' });

  let note = 'Registered on Dime.';
  try {
    await markSynced(clientId, body, result.data?.customer_id, siteId);
  } catch (err) {
    console.error('Client not marked synced:', err.message);
    note = 'Registered on Dime, but the local client could not be marked synced.';
  }
  return reply({ synced: true, customer: picked(), result, note });
}

// Freeze / unfreeze / set loan limit for a local client. The ID number is read from the database, never from the browser.
async function customerControl({ action, clientId, reason, loanLimit }, siteId) {
  const local = clientId ? await one('clients', `client_id=${q(clientId)}${inSite(siteId)}`) : null;
  const idNumber = String(local?.national_id_number || '').trim();
  if (!local) return refuse('Customer not found.');
  if (!idNumber || idNumber.length > 10) return refuse('The customer needs an ID number of at most 10 characters.');

  const dimeClient = dime();
  let result;
  if (action === 'freeze') {
    const freezeReason = String(reason || '').trim().slice(0, 255);
    if (!freezeReason) return refuse('Enter a reason for freezing the customer.');
    result = await dimeClient.freezeCustomer({ idNumber, reason: freezeReason });
  } else if (action === 'unfreeze') {
    result = await dimeClient.unfreezeCustomer({ idNumber });
  } else {
    const limitText = String(loanLimit ?? '').trim();
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(limitText)) return refuse('Enter the new loan limit in KES: zero or more, at most two decimals.');
    result = await dimeClient.setLoanLimit({ idNumber, loanLimit: limitText });
  }
  return reply({ result, note: result.ok ? (result.sample ? 'Sample only: nothing was sent to Dime.' : 'Done on Dime.') : 'Dime did not accept the change.' });
}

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

// Copies one Dime loan into our Loans table. When we already have it, Dime's money figures win, and every
// figure that changed is written to the system log (old value and new) so it can be audited later.
// Fields only we know (device, deposit, installment, frequency) are never overwritten.
async function saveDimeLoan(dimeLoan, local, user) {
  const interestPercent = dimeLoan.total_payable > dimeLoan.principal && dimeLoan.principal > 0
    ? Math.round(((dimeLoan.total_payable - dimeLoan.principal) / dimeLoan.principal) * 10000) / 100 : 0;
  const nextDue = /^\d{4}-\d{2}-\d{2}$/.test(dimeLoan.next_due_day) ? { next_payment_date: dimeLoan.next_due_day } : {};
  const figures = {
    principal: dimeLoan.principal, interest: interestPercent, total_paid: dimeLoan.total_paid, balance: dimeLoan.outstanding_balance, ...nextDue,
  };
  const existing = await one('loans', `loan_id=${q(dimeLoan.loan_id)}${inSite(local.hive_site_id)}`);
  if (existing) {
    const changes = figureChanges(existing, figures);
    if (!Object.keys(changes).length) return 'unchanged';
    await mosySqlUpdate('loans', figures, {}, `primkey=${q(existing.primkey)}`);
    await writeSystemLog({
      category: 'loans', action: 'Loan overridden by Dime', status: 'success',
      payload: JSON.stringify({ loan_id: dimeLoan.loan_id, client_id: local.client_id, changes }),
    }, user);
    return 'updated';
  }
  await mosySqlInsert('loans', {
    loan_id: dimeLoan.loan_id, client_id: local.client_id, device_id: '', deposit: 0, installment_amount: 0,
    date_issued: /^\d{4}-\d{2}-\d{2}$/.test(dimeLoan.issued_day) ? dimeLoan.issued_day : sqlNow(),
    hive_site_id: local.hive_site_id, hive_site_name: local.hive_site_name, ...figures,
  }, {});
  return 'added';
}

// Pulls every loan Dime holds for a local client (found by ID number) into Loans: new ones are added, known ones updated.
async function syncLoans({ clientId }, user) {
  const siteId = user?.hive_site_id;
  const local = clientId ? await one('clients', `client_id=${q(clientId)}${inSite(siteId)}`) : null;
  if (!local) return refuse('Customer not found.');
  const idNumber = String(local.national_id_number || '').trim();
  if (!idNumber) return refuse('Save the client with an ID number first.');

  const customer = await findOnDime(idNumber);
  if (!customer?.customer_id) return refuse('Dime has no customer with this ID number.');
  const dimeReply = await dime().loansOfCustomer({ customerId: customer.customer_id });
  if (!dimeReply.ok) return reply({ result: dimeReply, note: 'Dime did not give the loans.' });

  const counts = { added: 0, updated: 0, unchanged: 0, skipped: 0 };
  for (const dimeLoan of loanList(dimeReply)) {
    // a refused or cancelled application is not a loan the customer owes
    if (/reject|declin|cancel|fail/i.test(String(dimeLoan.status))) { counts.skipped += 1; continue; }
    counts[await saveDimeLoan(dimeLoan, local, user)] += 1;
  }
  const note = `Loans from Dime: ${counts.added} added, ${counts.updated} updated by Dime (logged), ${counts.unchanged} already the same, ${counts.skipped} skipped (refused or cancelled).`;
  return reply({ ...counts, note });
}

// A customer picked from the Dime search: confirmed against Dime, then matched to a local client if there is one.
async function dimeCustomer(idNumber, siteId) {
  const found = await findOnDime(idNumber);
  if (!found) return null;
  const local = await one('clients', `national_id_number=${q(idNumber)}${inSite(siteId)}`);
  return { client_id: local?.client_id || found.customer_id, national_id_number: idNumber };
}

async function allocate(context, { idNumber: picked, productId, amount }, siteId) {
  const client_ = dime();
  const { device, allocation, imei } = context;
  const client = picked ? await dimeCustomer(String(picked).trim(), siteId) : context.client;

  const idNumber = String(client?.national_id_number || '').trim();
  if (!client) return refuse(picked ? 'Dime has no customer with that ID number.' : 'Pick the customer first.');
  if (!idNumber || idNumber.length > 10) return refuse('The customer needs an ID number of at most 10 characters.');
  if (!/^\d{15,18}$/.test(imei)) return refuse('This device has no valid IMEI (15-18 digits).');
  if (!productId || !(Number(amount) > 0)) return refuse('Pick a product and enter an amount above zero.');
  if (!client_.sample && allocation?.loan_id) return refuse('This device is already issued with a loan.');
  if (allocating.has(device.device_id)) return refuse('An application for this device is already in progress.');

  allocating.add(device.device_id);
  try {
    const loan = await client_.applyLoan({ idNumber, productId, amount });
    const outcome = loanOutcome(loan);
    if (!outcome.approved) return reply({ loan, enroll: null, note: `${outcome.reason} The device was NOT enrolled.` });

    const dueAt = Math.floor(Date.parse(loan.data?.next_repayment_due_date || '') / 1000);
    const now = Math.floor(Date.now() / 1000);
    const expiration = dueAt > now ? dueAt : now + client_.enrollExpiryDays * 86400;

    let note = outcome.pending ? `The loan is PENDING APPROVAL on Dime (${outcome.loanId}). Do not apply again. ` : '';
    if (!client_.sample) {
      try {
        await recordLoan(context, client, outcome.loanId, amount, loan.data);
      } catch (err) {
        console.error('Loan not saved:', err.message);
        note = `The loan was created (${outcome.loanId}) but could not be added to Loans here. Do not apply again. `;
      }
      try {
        await recordAllocation(context, client, outcome.loanId, expiration);
      } catch (err) {
        console.error('Issue record not saved:', err.message);
        note += `The loan was created (${outcome.loanId}) but the issue record could not be saved here. Do not apply again. `;
      }
    }

    const enroll = await client_.enroll([{ imei, expiration }]);
    await recordLog(device, 'ENROLL', enroll);
    if (!enroll.ok) note += 'The loan went through but enrolling FAILED. Do not apply again; enroll the device separately.';
    return reply({ loan, enroll, expiration, note });
  } finally {
    allocating.delete(device.device_id);
  }
}

export async function GET(request) {
  const auth = authorize(request, 'select');
  if (auth.error) return auth.error;
  try {
    const params = new URL(request.url).searchParams;
    const client_ = dime();
    const mode = { sample: client_.sample, allowLoanApply: client_.allowLoanApply };
    if (params.get('view') === 'mode') return reply({ mode });
    if (params.get('view') === 'products') return reply({ mode, result: await client_.products({ name: (params.get('term') || '').trim() }) });

    if (params.get('view') === 'customers') {
      const query = customerQuery(params.get('term'));
      if (!query) return reply({ customers: [], result: null });
      const result = await client_.customers(query);
      const words = query.name ? params.get('term').toLowerCase().split(/\s+/).filter(Boolean) : [];
      const customers = customerList(result).filter((c) => words.every((w) => c.full_name.toLowerCase().includes(w)));
      return reply({ customers, result });
    }

    const context = await loadContext(params.get('deviceId'), auth.user?.hive_site_id);
    if (!context) return refuse('Device not found.');
    const { device, allocation, client, imei } = context;
    return reply({
      mode,
      imei,
      device: { device_id: device.device_id, model_name: device.model_name, selling_price: device.selling_price },
      allocation: allocation ? { loan_id: allocation.loan_id } : null,
      client: client ? { client_id: client.client_id, name: client.name, national_id_number: client.national_id_number } : null,
    });
  } catch (err) {
    console.error('Dime GET failed:', err);
    return Response.json({ status: 'error', message: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = authorize(request, 'update');
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    if (body.action === 'register') return await register(body, auth.user?.hive_site_id);
    if (body.action === 'syncLoans') return await syncLoans(body, auth.user);
    if (['freeze', 'unfreeze', 'loanLimit'].includes(body.action)) return await customerControl(body, auth.user?.hive_site_id);
    const context = await loadContext(body.deviceId, auth.user?.hive_site_id);
    if (!context) return refuse('Device not found.');

    if (body.action === 'allocate') return await allocate(context, body, auth.user?.hive_site_id);

    const { device, imei } = context;
    if (!/^\d{15,18}$/.test(imei)) return refuse('This device has no valid IMEI (15-18 digits).');
    const flag = body.flag === 'LOCK' || body.flag === 'UNLOCK' ? body.flag : '';

    if (body.action === 'enroll') {
      // keep the allocation's expiry when it is still ahead, else the default period
      const now = Math.floor(Date.now() / 1000);
      const due = Math.floor(Date.parse(`${String(context.allocation?.next_expiration_date || '').slice(0, 10)}T23:59:59+03:00`) / 1000);
      const expiration = due > now ? due : now + dime().enrollExpiryDays * 86400;
      const result = await dime().enroll([{ imei, expiration }]);
      await recordLog(device, 'ENROLL', result);
      return reply({ result, expiration });
    }

    if (body.action === 'setExpiry') {
      const expiryDate = String(body.expiryDate || '').slice(0, 10);
      const expiration = Math.floor(Date.parse(`${expiryDate}T23:59:59+03:00`) / 1000);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) || !(expiration > Date.now() / 1000)) return refuse('Pick an expiry date in the future.');
      if (!context.allocation) return refuse('This device has no current allocation.');
      const result = await dime().enroll([{ imei, expiration }]);
      await recordLog(device, 'ENROLL', result);
      // the record only follows the phone when PayTrigger accepted the date
      if (result.ok && !result.sample) {
        await mosySqlUpdate('devices_allocations', { next_expiration_date: expiryDate }, {}, `primkey=${q(context.allocation.primkey)}`);
      }
      return reply({ result, expiration, expiryDate });
    }

    if (body.action === 'toggle') {
      if (!flag) return refuse('flag must be LOCK or UNLOCK.');
      const result = await dime().toggleLock({
        imei, flag,
        reason: String(body.reason || (flag === 'LOCK' ? 'Payment overdue' : 'Payment received')),
        by: String(auth.user?.name || auth.user?.username || auth.user?.email || 'dimev3'),
      });
      await recordLog(device, flag, result);
      return reply({ result });
    }

    if (body.action === 'state') {
      const result = await dime().deviceState({ imei });
      const verdict = result.ok ? interpretDeviceState(result.data, flag) : null;
      // lock_status follows what the PHONE reports, live mode only
      if (!result.sample && verdict && verdict.state !== 'UNKNOWN') {
        await mosySqlUpdate('devices_list', { lock_status: verdict.state.toLowerCase() }, {}, `device_id=${q(device.device_id)}`);
      }
      return reply({ result, verdict });
    }

    return refuse('Unknown action.');
  } catch (err) {
    console.error('Dime POST failed:', err);
    return Response.json({ status: 'error', message: err.message }, { status: 500 });
  }
}
