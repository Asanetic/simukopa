// Back office approves or rejects an application (a devices_allocations row). Paperwork only:
// it does not cancel the loan or lock the phone.
import { processAuthToken } from '../../../auth/authManager';
import { mosyQddata, mosySqlUpdate } from '../../../apiUtils/dataControl/dataUtils';
import { writeSystemLog } from '../../systemLog';

const refuse = (message, status = 400) => Response.json({ status: 'error', message }, { status });

export async function POST(request) {
  try {
    const { valid, reason, data: user } = processAuthToken(request);
    if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

    const body = await request.json();
    const id = String(body.location_id || '').replace(/[^\w-]/g, '');
    const decision = body.decision;
    const remark = String(body.remark || '').trim();
    if (!['Approved', 'Rejected'].includes(decision)) return refuse('Choose approve or reject.');
    if (decision === 'Rejected' && !remark) return refuse('Say why the application is rejected.');

    const row = id && (await mosyQddata('devices_allocations', 'location_id', id));
    if (!row || (user.hive_site_id && row.hive_site_id !== user.hive_site_id)) return refuse('Application not found.', 404);

    await mosySqlUpdate('devices_allocations', {
      review_status: decision,
      review_remark: remark,
      reviewed_by: String(user.name || user.email || ''),
      reviewed_at: new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), // EAT
    }, {}, `primkey='${Number(row.primkey)}'`);

    await writeSystemLog({
      category: 'agent', action: `Application ${decision.toLowerCase()}`, status: 'success', http: 200,
      url: '/api/dimev3/devicesallocations/review', payload: JSON.stringify({ location_id: id, remark }), response: decision,
    }, user);

    return Response.json({ status: 'success', message: `Application ${decision.toLowerCase()}.` });
  } catch (err) {
    console.error('Review failed:', err);
    return refuse('Could not save the review.', 500);
  }
}
