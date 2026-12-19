// POST /api/dimev3/partner/payments/validate   (add ?key=... only when MPESA_IPN_KEY is set)
// The M-Pesa "validation URL": Safaricom asks before completing a payment, and every payment is allowed.
// Nothing is saved here; the c2b (confirmation) link does that.
import { hasValidLinkKey } from '../mpesaStore';

export async function POST(request) {
  if (!hasValidLinkKey(request)) return Response.json({ ResultCode: 1, ResultDesc: 'Failed' }, { status: 401 });
  return Response.json({ ResultCode: 0, ResultDesc: 'Accepted' });
}
