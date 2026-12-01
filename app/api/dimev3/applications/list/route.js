// Read-only: applications change only through ../route.js (remark / reject / approve).
import { mosySecureSelect } from '../../../apiUtils/dataControl/dataUtils';
import { validateRoleAccess } from '../../validateRoleAccess';
import { processAuthToken } from '../../../auth/authManager';
import { ApplicationsSchema as schema } from './ApplicationsSchema';

// schema.fields[0] and [1] are always the system PK columns (primkey, record_id)
// — see db-cli.js. Resolve them here instead of hardcoding the column names,
// so this file stays correct even if a table's PK columns are ever renamed.
const primkeyCol = schema.fields[0]?.key || 'primkey';
const recordIdCol = schema.fields[1]?.key || 'record_id';

// Converts a snake_case DB column name into the camelCase name the public
// API/URL uses, e.g. "regist_date_user" -> "registDateUser".
function toCamelCase(str) {
  return str.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

// Auto-built from schema.fields — no per-module dictionary to maintain.
// Keys are the camelCase names the GET URL's searchParams use; values are
// the real snake_case DB column names. "Node"/"NodeId"/"recordId" are the
// standard Mosy system aliases every table has. Computed fields (e.g.
// row_count) aren't real DB columns, so they're left out of the dictionary
// entirely — only "system" fields (real PK columns) and normal fields are
// included.
const columnDictionary = {
  Node: primkeyCol,
  NodeId: recordIdCol,
  recordId: recordIdCol,
  ...Object.fromEntries(
    schema.fields.filter((f) => !f.computed).map((f) => [toCamelCase(f.key), f.key])
  ),
};

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const { valid, reason, data: authData } = processAuthToken(request);
    if (!valid) {
      return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
    }

    const canSelect = validateRoleAccess({
      table: schema.entity,
      source: schema.entity,
      action: 'select',
      role: schema.roles.view,
      authData,
    });
    if (!canSelect.valid) {
      return Response.json({ status: 'error', message: canSelect.message, data: [] });
    }

    const result = await mosySecureSelect({
      table: schema.entity,
      recordIdColumn: recordIdCol,
      dictionary: columnDictionary,
      searchParams,
      authData,
      batchMutations: Object.keys(schema.batchMutations || {}).length ? schema.batchMutations : null,
      defaultOrderColumn: primkeyCol,
      defaultFirst: { column: 'review_status', value: 'Pending' },
    });

    return Response.json({ status: 'success', message: `${schema.entity} data retrieved`, ...result });
  } catch (err) {
    console.error(`GET ${schema.entity} failed:`, err);
    return Response.json({ status: 'error', message: err.message }, { status: 500 });
  }
}

