import { processAgentAuthToken } from '../../auth/authManager';
import { query, isBlocked, publicAgent, fail } from '../agentDb';

export async function GET(request) {
  try {
    const { valid, reason, data } = processAgentAuthToken(request);
    if (!valid) return fail(reason, 401);

    const [agent] = await query('SELECT name, tel, user_no, account_status FROM agents WHERE user_no = ?', [data.agent_id]);
    if (!agent || isBlocked(agent)) return fail('This account is not active.', 401);

    return Response.json({ status: 'success', agent: publicAgent(agent) });
  } catch (err) {
    console.error('Agent profile failed:', err);
    return fail('Could not load your profile.', 500);
  }
}
