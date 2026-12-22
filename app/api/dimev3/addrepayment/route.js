// Backs the Add repayment screen on devices, allocations and clients.
// GET  ?loanId= | ?deviceId= | ?clientId=  -> the loans that still owe money
// POST { loanId, amount, paymentMode, referenceNumber } -> records the repayment (see partner/payments/manualRepayment.js)
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../validateRoleAccess';
import { addManualRepayment, listOpenLoans, paymentModes } from '../partner/payments/manualRepayment';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function authorize(request, action) {
  const { valid, reason, data } = processAuthToken(request);
  if (!valid) return { error: Response.json({ status: 'unauthorized', message: reason }, { status: 403 }) };
  const access = validateRoleAccess({ table: 'loans_repayments', source: 'repayment', action, role: 'manage_loansrepayments', authData: data });
  if (!access.valid) return { error: Response.json({ status: 'error', message: access.message }) };
  return { user: data };
}

export async function GET(request) {
  const auth = authorize(request, 'select');
  if (auth.error) return auth.error;
  try {
    const params = new URL(request.url).searchParams;
    const loans = await listOpenLoans({ loanId: params.get('loanId'), deviceId: params.get('deviceId'), clientId: params.get('clientId') }, auth.user?.hive_site_id);
    return Response.json({ status: 'success', loans, paymentModes });
  } catch (error) {
    console.error('Add repayment GET failed:', error.message);
    return Response.json({ status: 'error', message: 'Could not load the loans.' }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = authorize(request, 'insert');
  if (auth.error) return auth.error;
  try {
    const result = await addManualRepayment(await request.json(), auth.user);
    if (result.problem) return Response.json({ status: 'error', message: result.problem });
    return Response.json({ status: 'success', ...result });
  } catch (error) {
    console.error('Add repayment POST failed:', error.message);
    return Response.json({ status: 'error', message: 'The repayment could not be saved.' }, { status: 500 });
  }
}
