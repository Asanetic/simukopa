// Read-only: system logs cannot be created, edited or deleted over the API.
import { mosySecureSelect } from '../../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../../auth/authManager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const columns = ['primkey', 'log_id', 'created_at', 'category', 'action', 'status', 'http', 'url', 'payload', 'response', 'trace', 'user_name', 'hive_site_id'];
const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const dictionary = { Node: 'primkey', NodeId: 'log_id', recordId: 'log_id', ...Object.fromEntries(columns.map((c) => [camel(c), c])) };

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
  // without a site nothing would be filtered, so show nothing
  if (!authData?.hive_site_id) return Response.json({ status: 'success', data: [] });
  try {
    const result = await mosySecureSelect({
      table: 'system_logs', recordIdColumn: 'log_id', dictionary, authData,
      searchParams: new URL(request.url).searchParams, batchMutations: null, defaultOrderColumn: 'primkey',
    });
    return Response.json({ status: 'success', message: 'system_logs data retrieved', ...result });
  } catch (err) {
    console.error('GET system_logs failed:', err);
    return Response.json({ status: 'error', message: 'Could not load the logs.' }, { status: 500 });
  }
}
