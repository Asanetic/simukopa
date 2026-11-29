// Admin sets / changes an agent's password (doubles as the portal PIN).
import { mosySqlUpdate } from '../../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../../auth/authManager';

export async function POST(request) {
  try {
    const { valid, reason } = processAuthToken(request);
    if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

    const { record_id, password } = await request.json();
    if (!/^[\w-]+$/.test(record_id || '') || String(password || '').length < 4) {
      return Response.json({ status: 'error', message: 'Enter at least 4 characters.' }, { status: 400 });
    }

    await mosySqlUpdate('agents', { login_password: '?' }, { login_password: String(password) }, `record_id='${record_id}'`);

    return Response.json({ status: 'success', message: 'Password / PIN saved.' });
  } catch (err) {
    console.error('Set agent password failed:', err);
    return Response.json({ status: 'error', message: 'Could not save the password.' }, { status: 500 });
  }
}
