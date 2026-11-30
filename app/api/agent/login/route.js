import { generateAuthToken } from '../../auth/authManager';
import { query, isBlocked, publicAgent, fail, logAgent } from '../agentDb';

// lock a phone number after repeated wrong PINs (per server process)
const MAX_TRIES = 5;
const LOCK_MS = 15 * 60 * 1000;
const tries = (globalThis.__agentTries ??= new Map());

export async function POST(request) {
  try {
    const { phone, pin } = await request.json();
    const key = String(phone || '').replace(/\D/g, '').slice(-9); // 07.. and +2547.. both match
    if (key.length !== 9 || !pin) return fail('Enter your phone number and PIN.', 400);

    let entry = tries.get(key);
    if (!entry || Date.now() - entry.at > LOCK_MS) entry = { count: 0, at: Date.now() };
    if (entry.count >= MAX_TRIES) return fail('Too many attempts. Try again in 15 minutes.', 429);
    tries.set(key, { count: entry.count + 1, at: entry.at });

    const rows = await query(
      "SELECT name, tel, user_no, login_password, account_status, hive_site_id, hive_site_name FROM agents WHERE RIGHT(REPLACE(REPLACE(tel, ' ', ''), '-', ''), 9) = ?",
      [key]
    );
    const agent = rows.find((row) => row.user_no && row.login_password === String(pin));
    if (!agent) {
      await logAgent(request, { name: `0${key}`, hive_site_id: rows[0]?.hive_site_id, hive_site_name: rows[0]?.hive_site_name }, { phone: key }, { message: 'Wrong phone number or PIN.' }, 401);
      return fail('Wrong phone number or PIN.', 401);
    }
    if (isBlocked(agent)) return fail('This account is not active.', 403);

    tries.delete(key);
    await logAgent(request, { name: `${agent.name} (${agent.user_no})`, hive_site_id: agent.hive_site_id, hive_site_name: agent.hive_site_name }, { phone: key }, { message: 'Signed in.' }, 200);
    const token = generateAuthToken({
      account_type: 'agent',
      agent_id: agent.user_no,
      hive_site_id: agent.hive_site_id,
      hive_site_name: agent.hive_site_name,
    });
    return Response.json({ status: 'success', token, agent: publicAgent(agent) });
  } catch (err) {
    console.error('Agent login failed:', err);
    return fail('Could not sign in. Try again.', 500);
  }
}
