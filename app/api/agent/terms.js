import { query, AgentError } from './agentDb';

// Used only when there is no active loan plan for the model.
const DEFAULT_TERMS = { depositRate: 0.2, monthlyRate: 0.05, months: 6 };

// an available device in the agent's site, priced for the customer
export async function findDevice(imei, siteId) {
  if (!/^\d{15}$/.test(imei || '')) throw new AgentError('Enter the 15-digit IMEI.');
  const [device] = await query(
    `SELECT device_id, model_name, selling_price, status, hive_site_id, hive_site_name FROM devices_list
     WHERE (imei1 = ? OR imei2 = ?) AND (? IS NULL OR hive_site_id = ?) LIMIT 1`,
    [imei, imei, siteId, siteId]
  );
  if (!device) throw new AgentError('No device found with that IMEI.', 404);
  if (String(device.status).toLowerCase() !== 'available') throw new AgentError(`${device.model_name} was found, but it is marked "${device.status || 'no status'}", not available.`, 409);

  const price = Number(device.selling_price);
  if (!(price > 0)) throw new AgentError('That device has no selling price yet.');

  const [plan] = await query(
    `SELECT deposit_amount, installment_amount, duration_count, repayment_frequency, total_loan_cost FROM loans_plans
     WHERE device_model_group = ? AND LOWER(COALESCE(is_active, '')) IN ('1', 'yes', 'true', 'active')
     AND (? IS NULL OR hive_site_id = ?) ORDER BY primkey DESC LIMIT 1`,
    [device.model_name, siteId, siteId]
  );

  let terms;
  if (plan && Number(plan.duration_count) > 0 && Number(plan.installment_amount) > 0) {
    const deposit = Number(plan.deposit_amount) || 0;
    const count = Number(plan.duration_count);
    const installment = Number(plan.installment_amount);
    const frequency = String(plan.repayment_frequency || 'MONTHLY').toUpperCase();
    terms = { deposit, count, installment, frequency, total: Number(plan.total_loan_cost) || deposit + installment * count };
  } else {
    const { depositRate, monthlyRate, months } = DEFAULT_TERMS;
    const deposit = Math.round(price * depositRate);
    const installment = Math.ceil(((price - deposit) * (1 + monthlyRate * months)) / months);
    terms = { deposit, count: months, installment, frequency: 'MONTHLY', total: deposit + installment * months };
  }

  return { device, product: { name: device.model_name, imei, price, ...terms } };
}
