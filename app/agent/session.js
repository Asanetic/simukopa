// Agent session: the token is kept in localStorage and sent with every agent API call.
import { hiveRoutes } from '../appConfigs/hiveRoutes';

const KEY = 'agent_session';

export const getSession = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};
export const saveSession = (session) => localStorage.setItem(KEY, JSON.stringify(session));
export const clearSession = () => localStorage.removeItem(KEY);

// agentFetch('me')  |  agentFetch('customers', { method: 'POST', body: {...} })
export async function agentFetch(path, { method = 'GET', body } = {}) {
  const token = getSession()?.token;
  const isForm = body instanceof FormData; // photo uploads
  const res = await fetch(`${hiveRoutes.hiveBaseRoute}/api/agent/${path}`, {
    method,
    headers: { ...(!isForm && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && path !== 'login') {
    clearSession();
    window.location.assign(`${hiveRoutes.hiveBaseRoute}/agent/login`);
  }
  if (!res.ok) throw new Error(data.message || 'Request failed.');
  return data;
}
