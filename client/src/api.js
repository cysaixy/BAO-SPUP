const BASE = import.meta.env.VITE_API_URL || '';

export async function api(path, options = {}) {
  const token = options.auth ? staffSession()?.token : null;
  const res = await fetch(`${BASE}/api${path}`, {
    method: options.method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && options.auth) {
    localStorage.removeItem(STAFF_KEY);
    window.location.assign('/staff/login');
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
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
