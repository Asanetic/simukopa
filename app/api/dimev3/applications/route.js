// Back office: remark, reject or approve an agent application.
// Approving copies the application into devices_allocations (Issued Devices).
// Paperwork only: rejecting does not cancel the loan or lock the phone.
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../validateRoleAccess';
import { transaction, AgentError } from '../../agent/agentDb';
import { writeSystemLog } from '../systemLog';
import { mosySendSMS } from '../../apiUtils/dataControl/send-sms';

const COLUMNS = 'location_id, device_id, loan_id, allocation_date, status, hive_site_id, hive_site_name, client_id, allocated_by, box_photo, customer_photo, next_expiration_date, review_status, review_remark, reviewed_by, reviewed_at, next_of_kin_provided, mpesa_statement_provided, rate_per_month, term_months, processing_fee, payday_note';
const refuse = (message, status = 400) => Response.json({ status: 'error', message }, { status });

// same roles as Issued Devices
function authorize(request, action, role) {
  const { valid, reason, data: user } = processAuthToken(request);
  if (!valid) return { error: Response.json({ status: 'unauthorized', message: reason }, { status: 403 }) };
  const access = validateRoleAccess({ table: 'devices_allocations', source: 'devices_allocations', action, role, authData: user });
  return access.valid ? { user, site: user.hive_site_id || null } : { error: refuse(access.message, 200) };
}

export async function POST(request) {
  try {
    const { error, user, site } = authorize(request, 'update', 'manage_devicesallocations');
    if (error) return error;

    const body = await request.json();
    const id = String(body.id || '');
    const decision = body.decision; // Approved | Rejected | Remark
    const remark = String(body.remark || '').trim();
    if (!['Approved', 'Rejected', 'Remark'].includes(decision)) return refuse('Choose an action.');
    if (decision !== 'Approved' && !remark) return refuse('Write a remark first.');

    let notify = null;
    await transaction(async (run) => {
      // the row lock stops two reviewers issuing the same application twice
      const [row] = await run(
        'SELECT primkey, review_status FROM device_applications WHERE location_id = ? AND (? IS NULL OR hive_site_id = ?) FOR UPDATE',
        [id, site, site]
      );
      if (!row) throw new AgentError('Application not found.', 404);
      if (row.review_status === 'Approved') throw new AgentError('This application is already approved.', 409);

      await run(
        `UPDATE device_applications SET review_status = ?, review_remark = ?, reviewed_by = ?, reviewed_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 3 HOUR)
         WHERE primkey = ?`,
        [decision === 'Remark' ? row.review_status : decision, remark, String(user.name || user.email || ''), row.primkey]
      );
      if (decision === 'Approved') {
        await run(`INSERT INTO devices_allocations (${COLUMNS}) SELECT ${COLUMNS} FROM device_applications WHERE primkey = ?`, [row.primkey]);
      }
      if (decision !== 'Remark') {
        const [info] = await run(
          `SELECT g.tel, c.name AS customer FROM device_applications d
           LEFT JOIN agents g ON g.user_no = d.allocated_by LEFT JOIN clients c ON c.client_id = d.client_id WHERE d.primkey = ?`,
          [row.primkey]
        );
        notify = info;
      }
    });

    // the decision is already saved: a failed SMS must not undo it
    if (notify?.tel) {
      const who = notify.customer || 'your customer';
      const text = decision === 'Approved'
        ? `Your application for ${who} has been APPROVED.${remark ? ` Note: ${remark}` : ''}`
        : `Your application for ${who} has been REJECTED. Reason: ${remark}`;
      const phone = String(notify.tel).replace(/[\s+-]/g, '').replace(/^0/, '254');
      await mosySendSMS(phone, text, user).catch((err) => console.error('Decision SMS failed:', err.message));
    }

    const message = { Approved: 'Approved and added to Issued Devices.', Rejected: 'Application rejected.', Remark: 'Remark saved.' }[decision];
    await writeSystemLog({
      category: 'agent', action: `Application ${decision.toLowerCase()}`, status: 'success', http: 200,
      url: '/api/dimev3/applications', payload: JSON.stringify({ id, remark }), response: message,
    }, user);

    return Response.json({ status: 'success', message });
  } catch (err) {
    if (err instanceof AgentError) return refuse(err.message, err.status);
    console.error('Application review failed:', err);
    return refuse('Could not save the review.', 500);
  }
}
