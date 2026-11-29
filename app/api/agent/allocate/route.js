import { query, transaction, agentRoute, newId, AgentError } from '../agentDb';
import { findDevice } from '../terms';
import { readPhotos, savePhotos, removePhotos } from '../photos';

// loan + deposit payment + allocation + device marked issued, in one transaction
export const POST = agentRoute(async (request, { agentId, siteId }) => {
  const form = await request.formData();
  const { clientId, imei, mpesaCode } = Object.fromEntries(form);
  const code = String(mpesaCode || '').toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(code)) throw new AgentError('Enter the 10-character M-Pesa code.');

  const [client] = await query('SELECT client_id FROM clients WHERE client_id = ? AND registered_by = ?', [String(clientId || ''), agentId]);
  if (!client) throw new AgentError('Customer not found.', 404);

  const { device, product } = await findDevice(imei, siteId); // terms are priced here, never taken from the browser
  const loanId = newId('LN-');
  const site = [device.hive_site_id, device.hive_site_name];
  const interest = Math.round(((product.total - product.price) / product.price) * 10000) / 100;
  const balance = product.total - product.deposit;
  const nextDue = product.frequency.startsWith('WEEK') ? 'INTERVAL 1 WEEK' : product.frequency.startsWith('DA') ? 'INTERVAL 1 DAY' : 'INTERVAL 1 MONTH';

  const photos = await readPhotos(form, { boxPhoto: 'box and IMEI photo', customerPhoto: 'customer photo' });
  const paths = await savePhotos(photos);

  await transaction(async (run) => {
    // claiming the device first stops two agents issuing the same one
    const claimed = await run("UPDATE devices_list SET status = 'issued' WHERE device_id = ? AND LOWER(status) = 'available'", [device.device_id]);
    if (!claimed.affectedRows) throw new AgentError('That device is no longer available.', 409);

    const used = await run('SELECT primkey FROM loans_repayments WHERE ref_number = ? LIMIT 1 FOR UPDATE', [code]);
    if (used.length) throw new AgentError('That M-Pesa code has already been used.', 409);

    await run(
      `INSERT INTO loans (loan_id, client_id, device_id, date_issued, principal, interest, deposit, next_payment_date,
         payment_frequency, duration_type, installment_amount, total_paid, balance, last_payment_date, last_paid_amount, hive_site_id, hive_site_name)
       VALUES (?, ?, ?, NOW(), ?, ?, ?, DATE_ADD(NOW(), ${nextDue}), ?, ?, ?, ?, ?, NOW(), ?, ?, ?)`,
      [loanId, client.client_id, device.device_id, product.price, interest, product.deposit, product.frequency,
        product.frequency.startsWith('WEEK') ? 'WEEKS' : product.frequency.startsWith('DA') ? 'DAYS' : 'MONTHS',
        product.installment, product.deposit, balance, product.deposit, ...site]
    );
    await run(
      `INSERT INTO loans_repayments (payment_id, payment_date, paid_amount, loan_id, client_id, device_id, payment_mode,
         previous_balance, new_balance, remark, hive_site_id, hive_site_name, ref_number)
       VALUES (?, NOW(), ?, ?, ?, ?, 'M-PESA', ?, ?, 'Deposit (agent entry)', ?, ?, ?)`,
      [newId('PAY-'), product.deposit, loanId, client.client_id, device.device_id, product.total, balance, ...site, code]
    );
    await run(
      `INSERT INTO devices_allocations (location_id, device_id, loan_id, allocation_date, status, hive_site_id, hive_site_name, client_id, allocated_by, box_photo, customer_photo)
       VALUES (?, ?, ?, NOW(), 'ISSUED', ?, ?, ?, ?, ?, ?)`,
      [newId(), device.device_id, loanId, ...site, client.client_id, agentId, paths.boxPhoto, paths.customerPhoto]
    );
  }).catch(async (err) => { await removePhotos(paths); throw err; });

  return { ref: loanId, product };
});
