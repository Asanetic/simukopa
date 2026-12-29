// Cron entry point: builds the daily closing report and sends it by SMS (through Dime) to the owners.
// Call it once a day from a scheduler, at closing time:
//   https://your-site/api/dimev3/runclosingreport?key=<CRON_KEY>
//   curl -H "x-cron-key: <CRON_KEY>" https://your-site/api/dimev3/runclosingreport
// Add &preview=1 to read the report without sending anything.
// It refuses to run unless CRON_KEY is set in the environment and the call carries the same key.
import { mosySendSMS } from '../../../apiUtils/dataControl/send-sms';
import { buildClosingReport } from '../closingReport';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reportRecipients = ['254721898255', '254710766390'];

async function run(request) {
  const secretKey = process.env.CRON_KEY;
  if (!secretKey) return Response.json({ status: 'error', message: 'CRON_KEY is not set on the server.' }, { status: 500 });
  const { searchParams } = new URL(request.url);
  const givenKey = request.headers.get('x-cron-key') || searchParams.get('key');
  if (givenKey !== secretKey) return Response.json({ status: 'unauthorized' }, { status: 401 });

  try {
    const report = await buildClosingReport();
    if (searchParams.get('preview') === '1') return new Response(report, { headers: { 'content-type': 'text/plain; charset=utf-8' } });

    let sentCount = 0;
    const problems = [];
    for (const phone of reportRecipients) {
      const outcome = await mosySendSMS(phone, report);
      if (outcome.status === 'success') sentCount += 1;
      else problems.push(outcome.message);
    }
    // a failed send answers with an error status, so the cron service shows the run as failed
    const isAllSent = sentCount === reportRecipients.length;
    return Response.json({ status: isAllSent ? 'success' : 'error', sentCount, problems }, { status: isAllSent ? 200 : 502 });
  } catch (error) {
    console.error('[CLOSING REPORT] run failed:', error.message);
    return Response.json({ status: 'error', message: 'The closing report failed.' }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
