// Pure helpers (browser + server): EAT time formatting and the lock-state interpreter.

const EAT_OFFSET = 3 * 3600; // UTC+3, no DST
export const STALE_MINUTES = 15; // phone silent for longer than this = probably offline

const iso = (seconds) => new Date((seconds + EAT_OFFSET) * 1000).toISOString();
export const eatDateTime = (seconds) => `${iso(seconds).slice(0, 19).replace('T', ' ')} EAT`;
export const eatTime = (t) => (t === null || t === undefined || t === '' ? '-' : iso(toSeconds(t)).slice(11, 19));

export function toSeconds(value) {
  const n = Number(value);
  return n > 1e11 ? Math.floor(n / 1000) : Math.floor(n); // milliseconds -> seconds
}

function ago(t, now) {
  if (t === null || t === undefined || t === '') return 'never';
  const s = now - toSeconds(t);
  if (s < 0) return 'just now';
  if (s < 120) return `${s} sec ago`;
  if (s < 7200) return `${Math.floor(s / 60)} min ago`;
  return `${Math.round(s / 360) / 10} hours ago`;
}

// The API sends the lock switches as a JSON string inside JSON.
function activeLocks(value) {
  let list = value;
  if (typeof value === 'string') {
    try { list = JSON.parse(value); } catch { return []; }
  }
  if (!list || typeof list !== 'object') return [];
  return Object.values(list)
    .filter((x) => x && x.lockFlag && x.lockFlag !== '0')
    .map((x) => String(x.lockType));
}

const HEADLINES = {
  LOCKED: 'PHONE IS LOCKED',
  UNLOCKED: 'PHONE IS UNLOCKED',
  LOCK_PENDING: 'LOCK ACCEPTED BY THE SERVER, BUT THE PHONE IS NOT LOCKED',
  UNLOCK_PENDING: 'UNLOCK ACCEPTED BY THE SERVER, BUT THE PHONE IS STILL LOCKED',
  UNKNOWN: 'THE REPLY HAS NO LOCK INFORMATION, SO THE PHONE STATE IS UNKNOWN',
};

// "Success" from lock/toggle only means the SERVER accepted the request. This compares what the
// server wants with what the phone reports.
//   data: the "data" object from device/state;  want: 'LOCK' | 'UNLOCK' | ''
// Returns { state, applied: true|false|null, headline, details: [[label, value]], reasons: [] }
export function interpretDeviceState(data, want = '', now = Math.floor(Date.now() / 1000)) {
  const d = data && typeof data === 'object' ? data : {};
  // Without either switch list we must not claim "unlocked".
  if (d.lockTypeSwitch === undefined && d.serverLockTypeSwitch === undefined) {
    return { state: 'UNKNOWN', applied: null, headline: HEADLINES.UNKNOWN, details: [], reasons: [] };
  }

  const phoneLocks = activeLocks(d.lockTypeSwitch);        // what the phone reports
  const serverLocks = activeLocks(d.serverLockTypeSwitch); // what the server wants
  const phone = phoneLocks.length > 0;
  const server = serverLocks.length > 0;
  const state = server ? (phone ? 'LOCKED' : 'LOCK_PENDING') : (phone ? 'UNLOCK_PENDING' : 'UNLOCKED');

  let applied = null;
  if (want === 'LOCK') applied = state === 'LOCKED';
  if (want === 'UNLOCK') applied = state === 'UNLOCKED';

  const { lastConnectTime: last, lockCreateTime: created, lockCompleteTime: done, expiration: expires } = d;
  const details = [
    ['Phone says locked', phone ? phoneLocks.join(', ') : 'no'],
    ['Server wants locked', server ? serverLocks.join(', ') : 'no'],
    ['Phone last contacted (EAT)', `${eatTime(last)} (${ago(last, now)})`],
    ['Last request created (EAT)', `${eatTime(created)}${done == null ? ' (no completion recorded)' : ` (completed ${eatTime(done)})`}`],
    ['Codes (undocumented)', ['lockState', 'serverLockStatus', 'mobileStatus', 'serverState'].map((k) => `${k}=${d[k] ?? '-'}`).join(' ')],
  ];

  const reasons = [];
  if (state.endsWith('_PENDING')) {
    if (last == null || now - toSeconds(last) > STALE_MINUTES * 60) {
      reasons.push(`The phone last contacted the server ${ago(last, now)}. It is probably offline, asleep or not receiving commands.`);
    }
    if (expires != null && now > toSeconds(expires) && done == null) {
      reasons.push(`The delivery window for the request ended at ${eatTime(expires)} with no completion. The phone may have missed the command: send it again, or restart the phone.`);
    }
    reasons.push('Re-send the request, then check again in a minute. Restarting the phone makes it re-sync.');
  }

  return { state, applied, headline: HEADLINES[state], details, reasons };
}
