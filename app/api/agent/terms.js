import { query, AgentError } from './agentDb';

// an available device in the agent's site. Loan terms come from the Dime product, not from here.
export async function findDevice(imei, siteId) {
  if (!/^\d{15}$/.test(imei || '')) throw new AgentError('Enter the 15-digit IMEI.');
  const [device] = await query(
    `SELECT device_id, model_name, selling_price, status, hive_site_id, hive_site_name FROM devices_list
     WHERE (imei1 = ? OR imei2 = ?) AND (? IS NULL OR hive_site_id = ?) LIMIT 1`,
    [imei, imei, siteId, siteId]
  );
  if (!device) throw new AgentError('No device found with that IMEI.', 404);
  if (String(device.status).toLowerCase() !== 'available') {
    throw new AgentError(`${device.model_name} was found, but it is marked "${device.status || 'no status'}", not available.`, 409);
  }

  const price = Number(device.selling_price);
  if (!(price > 0)) throw new AgentError('That device has no selling price yet.');

  return { device, product: { name: device.model_name, imei, price } };
}
