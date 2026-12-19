// Lists the M-Pesa payments of the signed-in business. Read-only: payments are only added by the c2b link.
import { mosySecureSelect } from '../../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../../auth/authManager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const columns = ['primkey', 'record_id', 'trx_date', 'trx_id', 'amount', 'BusinessShortCode', 'BillRefNumber', 'FirstName', 'LastName', 'MSISDN', 'hive_site_id'];
const toCamelCase = (column) => column.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const dictionary = { Node: 'primkey', NodeId: 'record_id', ...Object.fromEntries(columns.map((column) => [toCamelCase(column), column])) };

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
  // without a business nothing would be filtered, so show nothing
  if (!authData?.hive_site_id) return Response.json({ status: 'success', data: [] });

  try {
    const result = await mosySecureSelect({
      table: 'transactions', recordIdColumn: 'record_id', dictionary, authData,
      searchParams: new URL(request.url).searchParams, batchMutations: null, defaultOrderColumn: 'primkey',
    });
    return Response.json({ status: 'success', message: 'transactions data retrieved', ...result });
  } catch (e) {
    console.error('GET transactions failed:', e.message);
    return Response.json({ status: 'error', message: 'Could not load the payments. Please try again.' }, { status: 500 });
  }
}
