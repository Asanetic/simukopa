// Agent-portal use of the shared Dime client (same rules as /api/dimev3/dime).
import { createDimeClient, fileLogger, customerList, dimeConfigFromEnv, loanOutcome } from '../../integrations/dime/client';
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

// registers the customer on Dime when Dime does not know the ID number yet
async function ensureCustomer(customer) {
  const idNumber = String(customer.national_id_number || '').trim();
  if (!idNumber || idNumber.length > 10) throw new AgentError('The customer needs an ID number of at most 10 characters.');

  const lookup = await dime().customers({ idNumber });
  if (customerList(lookup).some((c) => String(c.id_number) === idNumber)) return idNumber;

  const names = String(customer.name || '').trim().split(/\s+/);
  if (names.length < 2) throw new AgentError('Dime needs a first and last name for this customer.');
  const body = {
    id_number: idNumber,
    first_name: names[0].slice(0, 30),
    last_name: names[names.length - 1].slice(0, 30),
    phone_number: String(customer.phone || '').replace(/[\s+-]/g, '').replace(/^0/, '254'),
    date_of_birth: customer.dob,
    gender: customer.gender,
    ...(names.length > 2 && { middle_name: names.slice(1, -1).join(' ').slice(0, 30) }),
    ...(customer.email && { email: customer.email }),
  };
  if (!body.date_of_birth || !['Male', 'Female'].includes(body.gender)) {
    throw new AgentError('The customer needs a date of birth and gender before applying.');
  }
  const result = await dime().registerCustomer(body);
  // "already exists" means Dime has them: carry on and apply
  if (!result.ok && !/already|exist|duplicate/i.test(`${result.message} ${result.raw}`)) {
    const looked = lookup.ok ? 'Dime has no customer with this ID number' : `the Dime customer check failed (${lookup.message})`;
    throw new AgentError(`Not applied: ${looked}, and registering them failed: ${result.message}`, 502);
  }
  return idNumber;
}

export async function applyLoan(customer, productId, amount) {
  const idNumber = await ensureCustomer(customer);
  const loan = await dime().applyLoan({ idNumber, productId, amount });
  const outcome = loanOutcome(loan);
  if (!outcome.approved) throw new AgentError(`${outcome.reason} ${loan.message || ''} The device was not issued.`, 502);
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
    `SELECT client_id, name, phone, email, gender, national_id_number, DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS dob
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
