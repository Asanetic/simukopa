// Used by /auth/register. Only a signed-in user can create accounts: this app can lock phones,
// so sign-up must never be open to the public. The new user joins the creator's site.
import { magicRandomStr, mmres, mosyFlexQuickSel, mosySqlInsert } from '../../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../../auth/authManager';
import saAuthConfigs from '../../../../auth/featureConfig/saAuthConfigs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const { oauthTable, usernameCol, emailCol, phoneCol, passwordCol } = saAuthConfigs;
const refuse = (message, status = 200) => Response.json({ status: status === 403 ? 'unauthorized' : 'error', message }, { status });

const findUser = (username) => mosyFlexQuickSel(oauthTable, 'record_id', `WHERE ${emailCol} = '${mmres(username)}' LIMIT 1`);

// Duplicate check: ?username=
export async function GET(request) {
  const { valid, reason } = processAuthToken(request);
  if (!valid) return refuse(reason, 403);
  try {
    const username = (new URL(request.url).searchParams.get('username') || '').trim();
    return Response.json({ status: 'success', data: username ? await findUser(username) : [] });
  } catch (err) {
    console.error('Account check failed:', err);
    return refuse('Could not check the username.', 500);
  }
}

export async function POST(request) {
  const { valid, reason, data: creator } = processAuthToken(request);
  if (!valid) return refuse(reason, 403);
  try {
    const form = await request.formData();
    const field = (column) => String(form.get(`txt_${column}`) || '').trim();
    const username = field(emailCol);
    const password = String(form.get(`txt_${passwordCol}`) || '');
    if (!field(usernameCol) || !username || !field(phoneCol)) return refuse('Name, username and mobile number are required.');
    if (password.length < 8) return refuse('The password must be at least 8 characters.');
    if ((await findUser(username)).length) return refuse('That username is already taken.');

    const recordId = magicRandomStr(12);
    // every column is given a value: a strict-mode MySQL rejects missing NOT NULL columns
    const blanks = Object.fromEntries(['ref_id', 'user_no', 'user_pic', 'user_gender', 'last_seen', 'about', 'auth_token', 'token_status',
      'token_expiring_in', 'project_id', 'project_name', 'user_role', 'account_status', 'company_id', 'company_name', 'clusters', 'regions'].map((c) => [c, '']));

    await mosySqlInsert(oauthTable, {
      ...blanks,
      record_id: recordId,
      [usernameCol]: field(usernameCol),
      [emailCol]: username, // the login "username"
      [phoneCol]: field(phoneCol),
      [passwordCol]: password, // stored as the login route compares it
      ref_id: recordId,
      regdate: new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
      hive_site_id: creator?.hive_site_id || '',
      hive_site_name: creator?.hive_site_name || '',
      payment_account: creator?.payment_account || null,
    }, {});

    return Response.json({ status: 'success', message: 'Account created.', data: { record_id: recordId } });
  } catch (err) {
    console.error('Account not created:', err);
    return refuse('The account could not be created.', 500);
  }
}
