const BASE = import.meta.env.VITE_API_URL || '';

/** Full address of an API path (for links such as the calendar file). */
export const apiUrl = (path) => `${BASE}/api${path}`;

export async function api(path, options = {}) {
  const token = options.auth ? staffSession()?.token : null;
  let res;
  try {
    res = await fetch(apiUrl(path), {
      method: options.method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('No connection. Check your internet and try again.'), { offline: true });
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && options.auth) {
    localStorage.removeItem(STAFF_KEY);
    window.location.assign('/staff/login');
  }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong'), { status: res.status });
  return data;
}

// Staff login session
const STAFF_KEY = 'bao.staff';
export const staffSession = () => JSON.parse(localStorage.getItem(STAFF_KEY) || 'null');
export const setStaffSession = (s) => (s ? localStorage.setItem(STAFF_KEY, JSON.stringify(s)) : localStorage.removeItem(STAFF_KEY));

// Tickets saved on this phone, one per service
const KEY = 'bao.tickets';
export const savedTickets = () => JSON.parse(localStorage.getItem(KEY) || '[]');
export const saveTicket = (code) =>
  localStorage.setItem(KEY, JSON.stringify([code, ...savedTickets().filter((c) => c !== code)].slice(0, 4)));
export const forgetTicket = (code) =>
  localStorage.setItem(KEY, JSON.stringify(savedTickets().filter((c) => c !== code)));

// Last known ticket state, shown when the phone is offline
export const cacheTicket = (t) => localStorage.setItem(`bao.t.${t.code}`, JSON.stringify({ ...t, cachedAt: Date.now() }));
export const cachedTicket = (code) => JSON.parse(localStorage.getItem(`bao.t.${code}`) || 'null');
