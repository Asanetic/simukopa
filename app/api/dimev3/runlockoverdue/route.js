// Cron entry point: locks phones that are past their payment date, still owe money and are not locked yet.
// Call it from a scheduler (for example once an hour):
//   https://your-site/api/dimev3/runlockoverdue?key=<CRON_KEY>        (browser or plain GET)
//   curl -H "x-cron-key: <CRON_KEY>" https://your-site/api/dimev3/runlockoverdue
// It refuses to run unless CRON_KEY is set in the environment and the call carries the same key.
import { lockOverduePhones } from '../partner/payments/overdueLock';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function run(request) {
  const secretKey = process.env.CRON_KEY;
  if (!secretKey) return Response.json({ status: 'error', message: 'CRON_KEY is not set on the server.' }, { status: 500 });
  const givenKey = request.headers.get('x-cron-key') || new URL(request.url).searchParams.get('key');
  if (givenKey !== secretKey) return Response.json({ status: 'unauthorized' }, { status: 401 });

  try {
    const counts = await lockOverduePhones();
    return Response.json({ status: 'success', ...counts });
  } catch (error) {
    console.error('[OVERDUE LOCK] run failed:', error.message);
    return Response.json({ status: 'error', message: 'The overdue check failed.' }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
