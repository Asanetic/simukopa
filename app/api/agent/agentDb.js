import crypto from 'crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { writeSystemLog } from '../dimev3/systemLog';
import { connectDB } from '../apiUtils/dataControl/conn';
import { processAgentAuthToken } from '../auth/authManager';

// parameterised query for the agent portal routes
export async function query(sql, params = []) {
  const conn = await connectDB();
  try {
    const [rows] = await conn.execute(sql, params);
    return rows;
  } finally {
    await conn.end();
  }
}

// run several writes as one: all saved, or none
export async function transaction(work) {
  const conn = await connectDB();
  try {
    await conn.beginTransaction();
    const result = await work(async (sql, params = []) => (await conn.execute(sql, params))[0]);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

// issued devices plus applications not yet approved (approved ones are already in devices_allocations)
const ISSUE_COLUMNS = 'location_id, device_id, loan_id, client_id, allocation_date, status, allocated_by, box_photo, customer_photo, review_status, review_remark, next_of_kin_provided, mpesa_statement_provided';
export const ALL_ISSUES = `(SELECT ${ISSUE_COLUMNS} FROM devices_allocations
  UNION ALL SELECT ${ISSUE_COLUMNS} FROM device_applications WHERE COALESCE(review_status, '') <> 'Approved')`;

export const newId = (prefix = '') => prefix + crypto.randomBytes(5).toString('hex').toUpperCase();
export const isBlocked = (agent) => /^(suspended|inactive|blocked)$/i.test(agent?.account_status || '');
export const publicAgent = (a) => ({ name: a.name, phone: a.tel, code: a.user_no });
export const fail = (message, status = 400) => Response.json({ status: 'error', message }, { status });

// errors thrown with this are shown to the agent
export class AgentError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const caller = new AsyncLocalStorage(); // who the request belongs to, for the logs
const OPERATIONS = { customers: 'Agent: new customer', allocate: 'Agent: issue device', login: 'Agent: sign in' };
const SECRET = /pin|password|token/i;

// every agent write goes to system_logs (never PINs; photos are only named)
export async function logAgent(request, user, payload, response, http) {
  const path = new URL(request.url).pathname;
  const clean = Object.fromEntries(Object.entries(payload || {})
    .filter(([key]) => !SECRET.test(key))
    .map(([key, value]) => [key, typeof value === 'string' ? value : '[file]']));
  await writeSystemLog({
    category: 'agent', action: OPERATIONS[path.split('/').pop()] || 'Agent request', status: http < 400 ? 'success' : 'failed',
    http, url: path, payload: JSON.stringify(clean), response: JSON.stringify(response),
  }, user);
}

// wraps a handler that needs a signed-in, active agent
export const agentRoute = (handler) => async (request) => {
  try {
    const { valid, reason, data } = processAgentAuthToken(request);
    if (!valid) return fail(reason, 401);
    const [agent] = await query('SELECT name, account_status FROM agents WHERE user_no = ?', [data.agent_id]);
    if (!agent || isBlocked(agent)) return fail('This account is not active.', 401);

    const session = { agentId: data.agent_id, siteId: data.hive_site_id || null, siteName: data.hive_site_name || null };
    const user = { name: `${agent.name} (${data.agent_id})`, hive_site_id: data.hive_site_id, hive_site_name: data.hive_site_name };

    // only writes are logged; keep a copy of the body before the handler reads it
    const copy = request.method === 'GET' ? null : request.clone();
    let body;
    let status = 200;
    try {
      body = { status: 'success', ...(await caller.run(user, () => handler(request, session))) };
    } catch (err) {
      if (!(err instanceof AgentError)) console.error('Agent API failed:', err);
      status = err instanceof AgentError ? err.status : 500;
      body = { status: 'error', message: err instanceof AgentError ? err.message : 'Something went wrong. Try again.' };
    }
    if (copy) {
      const sent = await copy.formData().then((form) => Object.fromEntries(form)).catch(() => ({}));
      await logAgent(request, user, sent, body, status);
    }
    return Response.json(body, { status });
  } catch (err) {
    console.error('Agent API failed:', err);
    return fail('Something went wrong. Try again.', 500);
  }
};
