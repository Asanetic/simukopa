// Agent-portal use of the shared Dime client (same rules as /api/dimev3/dime).
import { createDimeClient, fileLogger, customerList, dimeUserMessage, isAdult, ADULT_PROBLEM, dimeConfigFromEnv, loanOutcome } from '../../integrations/dime/client';
import { dimeLogRow, writeSystemLog } from '../dimev3/systemLog';
import { mosySqlInsert } from '../apiUtils/dataControl/dataUtils';
import { query, newId, caller, AgentError } from './agentDb';

let client; // one instance keeps the token cache

export function dime() {
  if (!client) {
    const config = dimeConfigFromEnv();
    const toFile = fileLogger(config.logFile);
    client = createDimeClient(config, {
      logger: async (entry) => {
        const row = dimeLogRow(entry);
        if (row) await writeSystemLog(row, caller.getStore());
        await toFile(entry);
      },
    });
  }
  return client;
}

// Dime's own record for this person: searched by phone number first, then by ID number.
// Returns the ID number to apply with, or '' when Dime does not have them.
async function findOnDime(customer, phone, idNumber) {
  const lastNine = (v) => String(v || '').replace(/\D/g, '').slice(-9);
  const words = (v) => String(v || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);

  const byPhone = await dime().customers({ phone });
  if (!byPhone.ok) throw new AgentError(`Could not search for the customer. ${dimeUserMessage(byPhone)}`, 502);
  const match = customerList(byPhone).find((c) => c.id_number && lastNine(c.phone_number) === lastNine(phone));
  if (match) {
    // a loan is never put on someone else: a different ID must at least share a name
    const sameName = words(customer.name).some((w) => words(match.full_name).includes(w));
    if (String(match.id_number) !== idNumber && !sameName) {
      throw new AgentError(`Not applied: on Dime, phone ${customer.phone} belongs to ${match.full_name}. Check the customer's phone and name.`, 409);
    }
    return String(match.id_number);
  }

  const byId = await dime().customers({ idNumber });
  if (!byId.ok) throw new AgentError(`Could not search for the customer. ${dimeUserMessage(byId)}`, 502);
  return customerList(byId).some((c) => String(c.id_number) === idNumber) ? idNumber : '';
}

// registers the customer on Dime when neither search finds them; throws unless Dime has them afterwards
export async function ensureCustomer(customer) {
  const idNumber = String(customer.national_id_number || '').trim();
  if (!idNumber || idNumber.length > 10) throw new AgentError('The customer needs an ID number of at most 10 characters.');

  const phone = String(customer.phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254');
  const known = await findOnDime(customer, phone, idNumber);
  if (known) return known;

  const names = String(customer.name || '').trim().split(/\s+/);
  if (names.length < 2) throw new AgentError('Dime needs a first and last name for this customer.');
  const body = {
    id_number: idNumber,
    first_name: names[0].slice(0, 30),
    last_name: names[names.length - 1].slice(0, 30),
    phone_number: Number(phone.slice(-9)),
    date_of_birth: customer.dob,
    gender: customer.gender,
    borrower_type: 'Secured',
    salutation: customer.gender === 'Female' ? 'Ms' : 'Mr',
    address: 'Nairobi',
    working_status: 'Employee',
    country: 'KE',
    ...(names.length > 2 && { middle_name: names.slice(1, -1).join(' ').slice(0, 30) }),
    ...(customer.email && { email: customer.email }),
  };
  if (!body.date_of_birth || !['Male', 'Female'].includes(body.gender)) {
    throw new AgentError("Dime needs the customer's date of birth and gender.");
  }
  if (!isAdult(body.date_of_birth)) throw new AgentError(ADULT_PROBLEM);
  const result = await dime().registerCustomer(body);
  // "already exists" means Dime has them: carry on and apply
  if (!result.ok && !/already|exist|duplicate/i.test(`${result.message} ${result.raw}`)) {
    throw new AgentError(`The customer could not be registered on Dime. ${dimeUserMessage(result)}`, 502);
  }
  return idNumber;
}

export async function applyLoan(customer, productId, amount) {
  const idNumber = await ensureCustomer(customer);
  const loan = await dime().applyLoan({ idNumber, productId, amount });
  const outcome = loanOutcome(loan);
  if (!outcome.approved) {
    const detail = loan.ok ? '' : dimeUserMessage(loan);
    throw new AgentError(`${outcome.reason} ${detail} The device was not issued.`, 502);
  }
  return { ...outcome, sample: !!loan.sample, data: loan.data || {} };
}

// the phone's expiry: the next repayment date, else the default number of days from now
export function expiryFor(nextDueDate) {
  const now = Math.floor(Date.now() / 1000);
  const due = Math.floor(Date.parse(nextDueDate || '') / 1000);
  const epoch = due > now ? due : now + dime().enrollExpiryDays * 86400;
  return { epoch, date: new Date((epoch + 3 * 3600) * 1000).toISOString().slice(0, 10) }; // EAT
}

// never throws: the loan already exists, so a failed enrolment is only reported
export async function enrollDevice(device, imei, expiration) {
  try {
    const result = await dime().enroll([{ imei, expiration }]);
    if (!result.sample) {
      await mosySqlInsert('paytrigger_logs', {
        log_id: newId(), date: new Date(), device_id: device.device_id, log_type: 'ENROLL',
        payload: result.payload || '', response: result.raw || result.message, status: result.ok ? 'success' : 'failed',
        hive_site_id: device.hive_site_id, hive_site_name: device.hive_site_name,
      }, {}).catch((err) => console.error('Enroll log not saved:', err.message));
    }
    return result.ok;
  } catch (err) {
    console.error('Enroll failed:', err);
    return false;
  }
}

export async function customerForLoan(clientId, siteId) {
  const [customer] = await query(
    `SELECT client_id, name, phone, email, gender, borrower_type, national_id_number, DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS dob
     FROM clients WHERE client_id = ? AND (? IS NULL OR hive_site_id = ?)`,
    [clientId, siteId, siteId]
  );
  if (!customer) throw new AgentError('Customer not found.', 404);
  return customer;
}

// the product as Dime has it now (its settings drive the loan figures)
export async function loanProduct(productId, name) {
  const result = await dime().products({ name: String(name || '') });
  const list = result.data?.results || (Array.isArray(result.data) ? result.data : []);
  const found = list.find((p) => String(p.id) === String(productId));
  if (!found) throw new AgentError('That Dime loan product could not be confirmed. Search it again.', 502);
  return found;
}
