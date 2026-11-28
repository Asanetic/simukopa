// Rows in system_logs. Never throws: a logging problem must not break the action being logged.
import { magicRandomStr, mosySqlInsert } from '../apiUtils/dataControl/dataUtils';

const clip = (value, max) => String(value ?? '').slice(0, max);
const eatNow = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');

export async function writeSystemLog(entry, user = {}) {
  try {
    await mosySqlInsert('system_logs', {
      log_id: magicRandomStr(10),
      created_at: eatNow(),
      category: entry.category,
      action: clip(entry.action, 60),
      status: entry.status,
      http: Number(entry.http) || 0,
      url: clip(entry.url, 500),
      payload: clip(entry.payload, 4000),
      response: clip(entry.response, 4000),
      trace: clip(entry.trace, 100),
      user_name: clip(user?.name || user?.email, 255),
      hive_site_id: user?.hive_site_id || '',
      hive_site_name: user?.hive_site_name || '',
    }, {});
  } catch (err) {
    console.error('System log not written:', err.message);
  }
}

const ACTIONS = [
  ['/partner/token', 'Sign in to Dime'], ['/customers/register', 'Register customer'], ['/loans/apply', 'Apply for loan'],
  ['/lock/toggle', 'Lock / unlock'], ['/enroll', 'Enroll device'], ['/device/state', 'Check device'],
  ['/sms/send', 'Send SMS'], ['/products', 'Search products'], ['/customers', 'Search customers'],
];
const seen = new Map(); // repeated failed reads (e.g. while typing) -> one row per 5 minutes

// Turns a Dime client log entry into a row, or null when it is not worth keeping.
// Writes are always kept. Reads (searches, state checks) only when they fail, so they cannot fill the table.
export function dimeLogRow(e) {
  const read = e.method === 'GET' || /\/(partner\/token|device\/state)/.test(e.url);
  const simulated = e.method.startsWith('SIMULATED');
  if (read && e.ok) return null;
  const path = e.url.split('?')[0];
  if (read) {
    const key = `${path}|${e.http}`;
    if (Date.now() - (seen.get(key) || 0) < 5 * 60 * 1000) return null;
    seen.set(key, Date.now());
  }
  let action = ACTIONS.find(([part]) => path.includes(part))?.[1] || e.method;
  const flag = /"flag":"(LOCK|UNLOCK)"/.exec(e.payload)?.[1];
  if (flag && path.includes('/lock/toggle')) action = flag === 'LOCK' ? 'Lock device' : 'Unlock device';
  return {
    category: 'dime', action, status: simulated ? 'simulated' : e.ok ? 'success' : 'failed',
    http: e.http, url: e.url, payload: e.payload, response: e.response, trace: e.trace,
  };
}
