// Client Records: one row per device sale (issued, plus applications not yet approved).
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../validateRoleAccess';
import { query } from '../../../agent/agentDb';
import { schedule } from '../../../../agent/quote';

const COLUMNS = 'device_id, loan_id, client_id, allocation_date, status, hive_site_id, review_status, rate_per_month, term_months, processing_fee, payday_note';
const refuse = (message, status = 200) => Response.json({ status: 'error', message }, { status });

export async function GET(request) {
  try {
    const { valid, reason, data: user } = processAuthToken(request);
    if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
    const access = validateRoleAccess({ table: 'devices_allocations', source: 'clientrecords', action: 'select', role: 'view_devicesallocations', authData: user });
    if (!access.valid) return refuse(access.message);

    const site = user.hive_site_id || null;
    const rows = await query(
      `SELECT DATE_FORMAT(a.allocation_date, '%Y-%m-%d') AS saleDate, a.status, a.review_status AS review,
         a.rate_per_month AS rate, a.term_months AS term, a.processing_fee AS fee, a.payday_note AS notes,
         c.name, c.national_id_number AS idNumber, c.phone, c.next_of_kin_name AS kin, c.next_of_kin_phone AS kinPhone,
         d.model_name AS model, d.imei1, d.imei2, d.selling_price AS price,
         l.deposit, l.principal, l.total_paid AS loanPaid, l.balance
       FROM (SELECT ${COLUMNS} FROM devices_allocations
             UNION ALL SELECT ${COLUMNS} FROM device_applications WHERE COALESCE(review_status, '') <> 'Approved') a
       LEFT JOIN clients c ON c.client_id = a.client_id
       LEFT JOIN devices_list d ON d.device_id = a.device_id
       LEFT JOIN loans l ON l.loan_id = a.loan_id
       WHERE (? IS NULL OR a.hive_site_id = ?)
       ORDER BY a.allocation_date`,
      [site, site]
    );

    const number = (value) => (value == null ? null : Number(value));
    const data = rows.map((r) => {
      const fee = Number(r.fee) || 0;
      const hasLoan = r.balance != null;
      // the fee is paid at application, so it counts on both sides and the balance stays the loan balance
      const total = hasLoan ? Number(r.loanPaid) + Number(r.balance) + fee : null;
      let status = hasLoan && Number(r.balance) <= 0 ? 'Cleared' : 'Active';
      if (String(r.status).toLowerCase() === 'returned') status = 'Returned';
      if (r.review === 'Pending') status = 'Pending approval';
      if (r.review === 'Rejected') status = 'Rejected';
      return {
        saleDate: r.saleDate, name: r.name, idNumber: r.idNumber, phone: r.phone, model: r.model, imei1: r.imei1, imei2: r.imei2,
        price: number(r.price), rate: number(r.rate), term: number(r.term), deposit: number(r.deposit), financed: number(r.principal),
        fee, total, ...schedule(total, r.term),
        paid: hasLoan ? Number(r.loanPaid) + fee : null, balance: number(r.balance),
        status, kin: r.kin, kinPhone: r.kinPhone, notes: r.notes,
      };
    });
    return Response.json({ status: 'success', data });
  } catch (err) {
    console.error('Client records failed:', err);
    return refuse('Could not load client records.', 500);
  }
}
