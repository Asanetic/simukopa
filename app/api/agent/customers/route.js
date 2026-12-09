import { query, agentRoute, newId, AgentError, ALL_ISSUES } from '../agentDb';
import { ensureCustomer } from '../dime';
import { readPhotos, savePhotos, removePhotos } from '../photos';

// the signed-in agent's customers and the devices they issued
export const GET = agentRoute(async (request, { agentId }) => {
  const customers = await query(
    `SELECT c.client_id AS id, c.name, c.phone, c.national_id_number AS idNumber,
       (SELECT a.status FROM ${ALL_ISSUES} a WHERE a.client_id = c.client_id ORDER BY a.allocation_date DESC LIMIT 1) AS allocation
     FROM clients c WHERE c.registered_by = ? ORDER BY c.primkey DESC`,
    [agentId]
  );
  const allocations = await query(
    `SELECT a.location_id AS id, a.loan_id AS ref, a.status, DATE_FORMAT(a.allocation_date, '%e %b %Y') AS date,
       c.name AS customer, d.model_name AS device, d.imei1 AS imei, l.deposit,
       a.review_status AS review, a.review_remark AS remark, a.next_of_kin_provided AS nextOfKin, a.mpesa_statement_provided AS mpesaStatement, c.email, c.town, c.photo AS passport, a.box_photo AS boxPhoto, a.customer_photo AS customerPhoto
     FROM ${ALL_ISSUES} a
     LEFT JOIN clients c ON c.client_id = a.client_id
     LEFT JOIN devices_list d ON d.device_id = a.device_id
     LEFT JOIN loans l ON l.loan_id = a.loan_id
     WHERE a.allocated_by = ? ORDER BY a.allocation_date DESC`,
    [agentId]
  );

  const label = (status) => {
    if (status === null) return 'Needs device';
    return String(status).toLowerCase() === 'returned' ? 'Returned' : 'Issued';
  };
  return {
    customers: customers.map(({ allocation, ...c }) => ({ ...c, status: label(allocation) })),
    allocations: allocations.map((a) => ({ ...a, status: label(a.status ?? '') })),
  };
});

export const POST = agentRoute(async (request, { agentId, siteId, siteName }) => {
  const form = await request.formData();
  const body = Object.fromEntries(form);
  const text = (key) => String(body[key] ?? '').trim();

  const name = text('name');
  const idNumber = text('idNumber');
  const phone = text('phone').replace(/[\s-]/g, '');
  const dob = text('dob');
  if (!name) throw new AgentError('Enter the full name.');
  if (!/^\d{5,10}$/.test(idNumber)) throw new AgentError('Enter a valid ID number.');
  if (!/^\+?\d{9,15}$/.test(phone)) throw new AgentError('Enter a valid phone number.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new AgentError('Enter the date of birth.');
  if (!['Male', 'Female'].includes(text('gender'))) throw new AgentError('Choose a gender.');
  if (!['Secured', 'Unsecured'].includes(text('borrowerType'))) throw new AgentError('Choose the borrower type.');
  const kinPhone = text('kinPhone').replace(/[\s-]/g, '');
  if (!text('kinName')) throw new AgentError('Enter the next of kin name.');
  if (!/^\+?\d{9,15}$/.test(kinPhone)) throw new AgentError('Enter a valid next of kin number.');
  if (!text('kinRelationship')) throw new AgentError('Choose the next of kin relationship.');
  if (body.consent !== 'true') throw new AgentError('The customer must agree first.');

  const [existing] = await query(
    'SELECT client_id AS id, name, phone, national_id_number AS idNumber FROM clients WHERE national_id_number = ? AND (? IS NULL OR hive_site_id = ?) LIMIT 1',
    [idNumber, siteId, siteId]
  );
  if (existing) return { id: existing.id, existing }; // use the record we already have

  const photos = await readPhotos(form, { idFront: 'ID front photo', idBack: 'ID back photo', passport: 'passport photo' });
  // Dime first: no local customer unless Dime has them
  await ensureCustomer({ national_id_number: idNumber, name, phone, dob, gender: text('gender'), borrower_type: text('borrowerType'), email: text('email') });
  const id = newId('CLT-');
  const paths = await savePhotos(photos);
  await query(
    `INSERT INTO clients (client_id, name, gender, borrower_type, date_of_birth, phone, email, national_id_number, national_id_type,
       date_registered, registered_by, country, town, status, hive_site_id, hive_site_name, id_front, id_back, photo,
       next_of_kin_name, next_of_kin_phone, next_of_kin_relationship, dime_synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'National ID', NOW(), ?, 'Kenya', ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, 'true')`,
    [id, name, text('gender'), text('borrowerType'), dob, phone, text('email'), idNumber, agentId,
      [text('town'), text('county')].filter(Boolean).join(', '), siteId, siteName, paths.idFront, paths.idBack, paths.passport,
      text('kinName'), kinPhone, text('kinRelationship')]
  ).catch(async (err) => { await removePhotos(paths); throw err; });
  return { id };
});
