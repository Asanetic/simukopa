// Lists, adds, changes and removes the paybill / till numbers of the signed-in business.
// Every read and write is limited to that business, so one business can never touch another's short code.
import { base64Decode, magicRandomStr, mosyFlexQuickSel, mosySecureSelect, mosySqlDelete, mosySqlInsert, mosySqlUpdate, mmres } from '../../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../../auth/authManager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const tableName = 'payment_settings';
const dictionary = {
  Node: 'primkey', NodeId: 'record_id', primkey: 'primkey', recordId: 'record_id',
  mpesaShortCode: 'mpesa_short_code', settingsName: 'settings_name', createdAt: 'created_at', hiveSiteId: 'hive_site_id',
};

const reply = (status, message, extra = {}, httpStatus = 200) => Response.json({ status, message, ...extra }, { status: httpStatus });

// Runs one request for a signed-in business and turns failures into plain messages.
async function forBusiness(request, handle) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, {}, 403);
  if (!authData?.hive_site_id) return reply('error', 'Your account is not linked to a business. Ask your administrator.', { data: [] });

  try {
    return await handle(authData);
  } catch (e) {
    if (/Duplicate entry/i.test(e.message)) return reply('error', 'That paybill or till number is already registered.');
    console.error(`${tableName} request failed:`, e.message);
    return reply('error', 'Something went wrong. Please try again.', {}, 500);
  }
}

// The typed values, or an error message saying what to fix.
async function readShortCode(request) {
  const body = await request.json();
  const shortCode = String(body.mpesa_short_code ?? '').trim();
  const settingsName = String(body.settings_name ?? '').trim().slice(0, 200);
  if (!/^\d{5,10}$/.test(shortCode)) return { error: 'Enter the paybill or till number using 5 to 10 digits.' };
  if (!settingsName) return { error: 'Enter a name for this short code.' };
  return { body, values: { mpesa_short_code: shortCode, settings_name: settingsName } };
}

// The row number of a record, only if it belongs to this business.
async function findOwnRecord(token, authData) {
  const primkey = Number(base64Decode(String(token || '')));
  if (!Number.isInteger(primkey) || primkey <= 0) return 0;
  const row = await mosyFlexQuickSel(tableName, 'primkey', `WHERE primkey=${primkey} AND hive_site_id='${mmres(String(authData.hive_site_id))}'`, 'r');
  return row ? primkey : 0;
}

export const GET = (request) => forBusiness(request, async (authData) => {
  const result = await mosySecureSelect({
    table: tableName, recordIdColumn: 'record_id', dictionary, authData,
    searchParams: new URL(request.url).searchParams, batchMutations: null, defaultOrderColumn: 'primkey',
  });
  return reply('success', 'payment_settings data retrieved', result);
});

export const POST = (request) => forBusiness(request, async (authData) => {
  const { error, values } = await readShortCode(request);
  if (error) return reply('error', error);
  const result = await mosySqlInsert(tableName, {
    ...values,
    record_id: magicRandomStr(7),
    hive_site_id: authData.hive_site_id,
    hive_site_name: authData.hive_site_name || '',
  }, {});
  return reply('success', 'Short code added', { payment_settings_dataNode: result.record_id });
});

export const PUT = (request) => forBusiness(request, async (authData) => {
  const { error, values, body } = await readShortCode(request);
  if (error) return reply('error', error);
  const primkey = await findOwnRecord(body.payment_settings_dataNode, authData);
  if (!primkey) return reply('error', 'Short code not found.');
  await mosySqlUpdate(tableName, values, {}, `primkey=${primkey}`);
  return reply('success', 'Short code saved', { payment_settings_dataNode: primkey });
});

export const DELETE = (request) => forBusiness(request, async (authData) => {
  const primkey = await findOwnRecord(new URL(request.url).searchParams.get('Node'), authData);
  if (!primkey) return reply('error', 'Short code not found.');
  const result = await mosySqlDelete(tableName, `WHERE primkey=${primkey}`);
  if (result.status !== 'success') throw new Error(result.message);
  return reply('success', 'Short code deleted');
});
