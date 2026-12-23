// Dime API client. SERVER ONLY (holds the consumer secret). No dependency on any app code.
// No call ever throws: every method resolves to
//   { ok, http, message, data, raw, url, payload, trace, code, sample, simulated? }

import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const TOKEN_PATH = '/api/v1/partner/token/';
const APPLY_PATH = '/api/v1/partner/loans/apply/';
const FORBIDDEN = /loans\/(disburse|approve)/i; // money movement is never allowed through this client
const SECRET_KEY = /secret|token|password|authorization|consumer_key|^pin$/i;
const TIMEOUT_MS = 60000;

export function dimeConfigFromEnv(env = process.env) {
  return {
    baseUrl: env.DIME_BASE_URL || 'https://back.dimeapp.co.ke',
    consumerKey: env.DIME_CONSUMER_KEY || '',
    consumerSecret: env.DIME_CONSUMER_SECRET || '',
    sample: env.DIME_SAMPLE !== 'false',                 // live ONLY when explicitly "false"
    allowLoanApply: env.DIME_ALLOW_LOAN_APPLY === 'true', // apply can pay out on some products
    enrollExpiryDays: Number(env.DIME_ENROLL_EXPIRY_DAYS) || 30,
    logFile: env.DIME_LOG_FILE ?? path.join(process.cwd(), 'logs', 'dime-calls.log'),
  };
}

function mask(value) {
  if (Array.isArray(value)) return value.map(mask);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) && typeof v === 'string' ? '***masked***' : mask(v)]));
}

const parseJson = (text) => { try { return JSON.parse(text); } catch { return null; } };
const maskText = (text) => { const j = parseJson(text); return j ? JSON.stringify(mask(j)) : String(text ?? ''); };

export function fileLogger(file) {
  return async (e) => {
    if (!file) return;
    const entry = `[${e.time}] ${e.method} ${e.url}\n`
      + `   headers : ${JSON.stringify(e.headers)}\n`
      + `   payload : ${e.payload || '(no body)'}\n`
      + `   response: HTTP ${e.http}${e.trace ? ` [trace ${e.trace}]` : ''} ${e.response.replace(/\s+/g, ' ').slice(0, 2000)}\n\n`;
    await mkdir(path.dirname(file), { recursive: true });
    await appendFile(file, entry);
  };
}

// Server reply -> result. Keeps the server's code / stage / action in the message.
function parseReply(raw, http) {
  const j = parseJson(raw);
  const result = { ok: false, http, message: '', data: null, raw, code: '', trace: '' };
  if (!j || typeof j !== 'object') {
    result.message = `Not JSON (HTTP ${http}): ${raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)}`;
    return result;
  }
  const status2xx = http >= 200 && http < 300;
  result.ok = j.success !== undefined ? Boolean(j.success) && status2xx : status2xx;
  if (j.data !== undefined && j.data !== null) result.data = j.data;
  else if (j.results !== undefined) result.data = { count: j.count ?? j.results.length, results: j.results };

  let message = String(j.message ?? j.error ?? j.detail ?? '');
  if (j.code !== undefined && Number.isNaN(Number(j.code))) {
    result.code = String(j.code);
    message = `${j.code}: ${message}`;
  } else if (j.code !== undefined) {
    result.code = String(j.code);
  }
  if (!result.ok) {
    if (j.stage) message += ` [stage: ${j.stage}]`;
    if (j.provider_code) message += ` [provider code: ${typeof j.provider_code === 'object' ? JSON.stringify(j.provider_code) : j.provider_code}]`;
    if (j.action) message += ` -> ${j.action}`;
    if (j.errors && Object.keys(j.errors).length) message += ` | errors: ${JSON.stringify(j.errors)}`;
    if (!message) message = `Failed (HTTP ${http}): ${raw.slice(0, 200)}`;
  }
  result.message = message;
  return result;
}

const failure = (message, extra = {}) => ({
  ok: false, http: 0, message, data: null, raw: '', url: '', payload: '', trace: '', code: '', ...extra,
});

// A failed result -> one plain sentence for the person on screen. Codes, stages and
// server instructions stay in the logs; only Dime's reference is kept, for support.
const FRIENDLY = {
  AUTH: 'Our connection to Dime was refused. Please contact support.',
  CUST_008: 'Dime could not confirm the new customer registration. Please contact support before trying again.',
  LOAN_006: "The amount is above this customer's loan limit. Reduce the amount or ask Dime for a limit review.",
};

export function dimeUserMessage(result) {
  const raw = result?.raw || '';
  const reply = parseJson(raw);
  const code = String(result?.code || '');
  const noAnswer = result?.http >= 500 || (result?.http === 0 && String(result?.message).startsWith('Could not reach'));
  // Dime's own customer-facing sentence wins over everything else in the reply
  const userText = typeof reply?.user_error_message === 'string' ? reply.user_error_message.trim() : '';
  let text = userText ? userText.replace(/\.?$/, '.') : FRIENDLY[code] || (code.startsWith('AUTH_') ? FRIENDLY.AUTH : '');
  if (!text) {
    if (noAnswer) text = result.http ? 'Dime is having a problem right now. Please try again later.' : 'Dime could not be reached. Please try again shortly.';
    else if (!raw) text = String(result?.message || 'The request failed.'); // our own checks: already plain
    else if (!reply) text = 'Dime sent an unexpected reply. Please try again later.';
    else {
      text = String(reply.message || reply.error || reply.detail || 'Dime rejected the request.').replace(/\.?$/, '.');
      const fields = Object.entries(reply.errors || {})
        .map(([k, v]) => [k.replace(/_/g, ' '), [v].flat().join(' ')])
        .filter(([, v]) => !text.includes(v.replace(/\.$/, ''))) // Dime often repeats the message here
        .map(([k, v]) => `${k}: ${v}`);
      if (fields.length) text += ` (${fields.join('; ')})`;
    }
  }
  // a loan application with no clear answer may still have gone through
  if (noAnswer && String(result.url).includes(APPLY_PATH)) text += ' Check with Dime before applying again.';
  return text; // the reference stays in the logs
}

export const ADULT_PROBLEM = 'The customer must be at least 18 years old to be registered on Dime.';

// dob: YYYY-MM-DD. Compared as dates in East Africa Time; false when missing or invalid.
export function isAdult(dob) {
  const day = String(dob || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return false;
  const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  return day <= `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
}

// Did the loan go through? A successful but pending-approval reply counts (the customer already has the phone).
// Failed, rejected or unclear replies do not, so the phone is not enrolled.
export function loanOutcome(result) {
  if (!result.ok) return { approved: false, loanId: '', reason: 'The loan request failed.' };
  const data = result.data && typeof result.data === 'object' ? result.data : {};
  const loanId = String(data.loan_id ?? data.id ?? '');
  const words = [data.status, data.ledger_status, result.code, result.message].join(' ');
  if (/reject|declin|cancel|fail/i.test(words)) return { approved: false, loanId, reason: 'The loan was not accepted.' };
  if (result.http === 202 || /pending|await|approval[ _]required|requires?[ _]approval|under[ _]review/i.test(words)) {
    // some pending replies carry no loan id yet: keep a local reference so the issue is still recorded
    return { approved: true, pending: true, loanId: loanId || `PENDING-${Date.now()}`, reason: '' };
  }
  if (!loanId) return { approved: false, loanId, reason: 'The reply has no loan id, so the loan could not be confirmed.' };
  return { approved: true, loanId, reason: '' };
}

// What the user typed -> lookup filter (digits: phone if 10+ long, else ID number; otherwise a name).
export function customerQuery(term) {
  const text = String(term || '').trim();
  const digits = text.replace(/[\s+-]/g, '');
  if (/^\d+$/.test(digits)) {
    return digits.length >= 10 ? { phone: digits.replace(/^0/, '254') } : { idNumber: digits };
  }
  // The API matches one name part only, so send the longest word (3+ letters); the caller filters on the rest.
  const longest = text.split(/\s+/).sort((a, b) => b.length - a.length)[0] || '';
  return longest.length >= 3 ? { name: longest } : null;
}

// Loans of one customer (reply of loansOfCustomer) -> a plain list; the reply shape varies, so accept the usual lists.
export function loanList(result) {
  const data = result?.data;
  const list = Array.isArray(data) ? data : data?.results ?? data?.items ?? data?.loans ?? (data?.loan_id ? [data] : []);
  return (Array.isArray(list) ? list : []).map((loan) => ({
    loan_id: String(loan.loan_id ?? loan.id ?? ''),
    status: loan.status,
    outstanding_balance: firstNumber(loan.total_outstanding_balance, loan.outstanding_balance),
    principal: firstNumber(loan.principal_amount, loan.approved_amount, loan.principal),
    total_payable: firstNumber(loan.total_amount_payable, loan.total_payable),
    total_paid: firstNumber(loan.total_amount_paid, loan.total_paid),
    next_due_day: String(loan.next_repayment_due_date || '').slice(0, 10),
    issued_day: String(loan.disbursement_date || loan.created_at || '').slice(0, 10),
  })).filter((loan) => loan.loan_id);
}

// The first of these values that is a real number, or null when Dime did not send any (so a missing figure is
// never mistaken for zero and written over ours).
function firstNumber(...values) {
  const found = values.find((value) => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value)));
  return found === undefined ? null : Number(found);
}

// Both customer endpoints -> one shape. The partner reply "data" has no schema, so accept the usual lists.
export function customerList(result) {
  const data = result?.data;
  const list = Array.isArray(data) ? data : data?.results ?? data?.items ?? data?.customers ?? (data?.id_number ? [data] : []);
  return (Array.isArray(list) ? list : []).map((c) => ({
    customer_id: c.customer_id ?? c.id,
    full_name: c.full_name || [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' '),
    id_number: c.id_number ?? c.identity_number,
    phone_number: c.phone_number,
    status: c.status ?? c.state__name,
  }));
}

export function createDimeClient(config, { fetchImpl = fetch, logger = fileLogger(config.logFile) } = {}) {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  let token = null;        // { value, expiresAt }
  let tokenRequest = null; // shared while a token is being fetched

  // One HTTP exchange: send, parse, log. Redirects are reported, not followed.
  async function exchange(method, url, headers, payload) {
    let result;
    try {
      const res = await fetchImpl(url, { method, headers, body: payload || undefined, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
      const raw = await res.text();
      result = parseReply(raw, res.status);
      result.trace = res.headers.get('x-paytrigger-trace-id') || '';
      const location = res.headers.get('location');
      if (location) result.message += ` (redirects to ${location})`;
    } catch (err) {
      result = failure(`Could not reach the server: ${err?.cause?.code || err?.message || err}`);
    }
    result.url = url;
    result.payload = payload || '';
    await log(method, url, headers, payload, result);
    return result;
  }

  async function log(method, url, headers, payload, result) {
    try {
      await logger({
        time: new Date().toISOString(), method, url,
        headers: mask(headers),
        payload: payload ? maskText(payload) : '',
        http: result.http, ok: !!result.ok, trace: result.trace,
        response: maskText(result.raw || result.message),
      });
    } catch (err) {
      console.error('Dime call log failed:', err.message);
    }
  }

  async function fetchToken() {
    if (!config.consumerKey || !config.consumerSecret) {
      return failure('Dime credentials are not set (DIME_CONSUMER_KEY / DIME_CONSUMER_SECRET).');
    }
    const result = await exchange('POST', `${baseUrl}${TOKEN_PATH}`, { 'Content-Type': 'application/json' }, JSON.stringify({
      grant_type: 'client_credentials', consumer_key: config.consumerKey, consumer_secret: config.consumerSecret,
    }));
    const body = parseJson(result.raw) || {};
    const value = body.access_token || body.token || body.data?.access_token || body.data?.token;
    if (!value) return failure(`No token: ${result.message || 'reply had no access_token'}`, { http: result.http, code: result.code });
    const lifetime = Number(body.expires_in ?? body.data?.expires_in) || 300;
    token = { value, expiresAt: Date.now() + Math.max(lifetime - 60, lifetime / 2) * 1000 }; // refresh before expiry
    return { ok: true };
  }

  async function ensureToken() {
    if (token && Date.now() < token.expiresAt) return { ok: true };
    tokenRequest ||= fetchToken().finally(() => { tokenRequest = null; });
    return tokenRequest;
  }

  // sampleParam: add ?sample=... (only endpoints that document it)
  async function request(method, apiPath, { query = {}, body, sampleParam = true } = {}) {
    if (FORBIDDEN.test(apiPath)) return failure('Blocked: this client never disburses or approves loans.', { code: 'FORBIDDEN' });
    const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null));
    if (sampleParam) params.set('sample', String(config.sample));
    const url = `${baseUrl}${apiPath}${params.size ? `?${params}` : ''}`;
    const payload = body ? JSON.stringify(body) : '';

    let result;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const auth = await ensureToken();
      if (!auth.ok) return { ...auth, url, payload, sample: config.sample };
      const headers = { Accept: 'application/json', Authorization: `Bearer ${token.value}`, ...(body ? { 'Content-Type': 'application/json' } : {}) };
      result = await exchange(method, url, headers, payload);
      if (result.http !== 401) break;
      token = null; // retry once with a fresh token
    }
    return { ...result, sample: config.sample };
  }

  async function customerControl(apiPath, body) {
    if (!config.sample) return request('POST', apiPath, { body, sampleParam: false });
    const url = `${baseUrl}${apiPath}`;
    const result = {
      ok: true, http: 200, code: 'SAMPLE', trace: '', url, payload: JSON.stringify(body), sample: true, simulated: true,
      message: 'SAMPLE: this call has no sample mode, so nothing was sent.', data: body, raw: JSON.stringify({ simulated: true, data: body }),
    };
    await log('SIMULATED POST', url, {}, result.payload, result);
    return result;
  }

  return {
    sample: config.sample,
    allowLoanApply: config.allowLoanApply,
    enrollExpiryDays: config.enrollExpiryDays,

    products: ({ name, limit = 100, offset = 0 } = {}) => request('GET', '/api/v1/products/', { query: { name, limit, offset } }),

    // Read-only, and always real data (sample would only return a made-up customer).
    // ID / phone: every customer of the Loans service. Name: only customers linked to this partner.
    customers: ({ name, idNumber, phone, limit = 50 } = {}) => (
      idNumber || phone
        ? request('GET', '/api/v1/customers/', { query: { identity_number: idNumber, phone_number: phone, limit, sample: 'false' }, sampleParam: false })
        : request('GET', '/api/v1/partner/customers/lookup/', { query: { name, limit }, sampleParam: false })
    ),

    // Read-only, always real data: every loan Dime holds for one customer (customer_id comes from `customers`).
    // One loan by its Dime loan id (the same id we save as loan_id). Read-only, always real data.
    loanById: ({ loanId }) => request('GET', '/api/v1/loans/', { query: { loan_id: loanId, limit: 1 }, sampleParam: false }),

    loansOfCustomer: ({ customerId, limit = 100 }) => request('GET', '/api/v1/loans/', { query: { customer_id: customerId, limit }, sampleParam: false }),

    // No sample parameter either: a sample registration is simulated, never sent.
    async registerCustomer(body) {
      const path_ = '/api/v1/partner/customers/register/';
      if (!config.sample) return request('POST', path_, { body, sampleParam: false });
      const result = {
        ok: true, http: 201, code: 'SAMPLE', trace: '', url: `${baseUrl}${path_}`, payload: JSON.stringify(body), sample: true, simulated: true,
        message: 'SAMPLE: registration has no sample mode, so nothing was sent.', data: body, raw: JSON.stringify({ simulated: true, data: body }),
      };
      await log('SIMULATED POST', result.url, {}, result.payload, result);
      return result;
    },

    // Freeze, unfreeze and loan limit: the YAML gives no sample parameter, so in sample mode nothing is sent.
    freezeCustomer: ({ idNumber, reason }) => customerControl('/api/v1/partner/customers/freeze/', { id_number: String(idNumber), reason: String(reason) }),
    unfreezeCustomer: ({ idNumber }) => customerControl('/api/v1/partner/customers/unfreeze/', { id_number: String(idNumber) }),
    // loanLimit is the absolute new limit in KES (not an increment)
    setLoanLimit: ({ idNumber, loanLimit }) => customerControl('/api/v1/partner/customers/loan-limit/', { id_number: String(idNumber), loan_limit: Number(loanLimit).toFixed(2) }),

    // The YAML gives apply NO sample parameter, so in sample mode it is never sent.
    async applyLoan({ idNumber, productId, amount }) {
      const body = { id_number: String(idNumber), product_id: String(productId), amount: Number(amount).toFixed(2) };
      const url = `${baseUrl}${APPLY_PATH}`;
      const payload = JSON.stringify(body);
      if (config.sample) {
        const result = {
          ok: true, http: 200, code: 'SAMPLE', trace: '', url, payload, sample: true, simulated: true,
          message: 'SAMPLE: loans/apply has no sample mode, so nothing was sent. This reply is simulated.',
          data: { loan_id: 'sample-loan', status: 'sample', ...body },
        };
        result.raw = JSON.stringify({ simulated: true, data: result.data });
        await log('SIMULATED POST', url, {}, payload, result);
        return result;
      }
      if (!config.allowLoanApply) {
        return failure('Live loan applications are blocked: some products pay out on apply. Set DIME_ALLOW_LOAN_APPLY=true to allow it.', { code: 'APPLY_BLOCKED', url, payload, sample: false });
      }
      const result = await request('POST', APPLY_PATH, { body, sampleParam: false });
      if (result.http === 0 || result.http >= 500) {
        result.message += ' | The outcome is UNKNOWN. Check with Dime before applying again.';
      }
      return result;
    },

    // devices: [{ imei, expiration }] where expiration is a future Unix time in seconds
    async enroll(devices) {
      const now = Math.floor(Date.now() / 1000);
      const bad = devices.find((d) => !/^\d{15,18}$/.test(d.imei) || !(d.expiration > now));
      if (bad) return failure('Enroll needs a 15-18 digit IMEI and a future expiration.', { sample: config.sample });
      return request('POST', '/paytrigger/enroll/', { body: { imei_list: devices.map(({ imei, expiration }) => ({ imei, expiration })), pre_lock_flag: false } });
    },

    // Success means the SMS provider accepted it, not that the handset received it.
    sendSms: ({ phone, message }) => request('POST', '/api/v1/sms/send/', { body: { phone_number: phone, message } }),

    toggleLock: ({ imei, flag, reason, by }) => (
      ['LOCK', 'UNLOCK'].includes(flag)
        ? request('POST', '/paytrigger/lock/toggle/', { body: { imei, flag, reason, toggled_by: by } })
        : Promise.resolve(failure('flag must be LOCK or UNLOCK.'))
    ),

    deviceState: ({ imei }) => request('POST', '/paytrigger/device/state/', { body: { imei } }),
  };
}
