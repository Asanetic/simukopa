import crypto from 'crypto';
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

// wraps a handler that needs a signed-in, active agent
export const agentRoute = (handler) => async (request) => {
  try {
    const { valid, reason, data } = processAgentAuthToken(request);
    if (!valid) return fail(reason, 401);
    const [agent] = await query('SELECT account_status FROM agents WHERE user_no = ?', [data.agent_id]);
    if (!agent || isBlocked(agent)) return fail('This account is not active.', 401);

    const session = { agentId: data.agent_id, siteId: data.hive_site_id || null, siteName: data.hive_site_name || null };
    return Response.json({ status: 'success', ...(await handler(request, session)) });
  } catch (err) {
    if (err instanceof AgentError) return fail(err.message, err.status);
    console.error('Agent API failed:', err);
    return fail('Something went wrong. Try again.', 500);
  }
};
