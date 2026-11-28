// The signed-in user's own business profile: one row per site. Speaks the module-control form's protocol,
// but always reads and writes the caller's own row, whatever record id the browser sends.
import { magicRandomStr, mmres, mosyFlexQuickSel, mosySqlInsert, mosySqlUpdate } from '../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../auth/authManager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FIELDS = ['company_name', 'phone', 'email', 'address', 'primary_color', 'secondary_color'];
const refuse = (message, status = 200) => Response.json({ status: 'error', message }, { status });
const bySite = (siteId) => `hive_site_id='${mmres(String(siteId))}'`;
const find = async (siteId) => (await mosyFlexQuickSel('companies', '*', `WHERE ${bySite(siteId)} LIMIT 1`))[0] || null;

function signedIn(request) {
  const { valid, reason, data } = processAuthToken(request);
  if (!valid) return { error: Response.json({ status: 'unauthorized', message: reason }, { status: 403 }) };
  if (!data?.hive_site_id) return { error: refuse('Your account has no site, so it cannot have a business profile.') };
  return { user: data };
}

export async function GET(request) {
  const { error, user } = signedIn(request);
  if (error) return error;
  try {
    const company = await find(user.hive_site_id);
    return Response.json({ status: 'success', data: company ? [company] : [] });
  } catch (err) {
    console.error('Business profile not loaded:', err);
    return refuse('Could not load the business profile.', 500);
  }
}

async function save(request) {
  const { error, user } = signedIn(request);
  if (error) return error;
  try {
    const body = await request.json();
    const values = Object.fromEntries(FIELDS.map((f) => [f, String(body?.[f] ?? '').trim()]));
    for (const colour of ['primary_color', 'secondary_color']) {
      if (values[colour] && !/^#[0-9a-fA-F]{6}$/.test(values[colour])) return refuse('Colours must look like #00B6E1.');
    }
    if (await find(user.hive_site_id)) {
      await mosySqlUpdate('companies', values, {}, bySite(user.hive_site_id));
    } else {
      await mosySqlInsert('companies', { ...values, company_id: magicRandomStr(10), hive_site_id: user.hive_site_id, hive_site_name: user.hive_site_name || '' }, {});
    }
    const company = await find(user.hive_site_id);
    return Response.json({ status: 'success', message: 'Business profile saved.', companies_dataNode: company.primkey });
  } catch (err) {
    console.error('Business profile not saved:', err);
    return refuse('Could not save the business profile.', 500);
  }
}

export const POST = save;
export const PUT = save;
