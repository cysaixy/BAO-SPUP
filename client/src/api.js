const BASE = import.meta.env.VITE_API_URL || '';

export async function api(path, options = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// Tickets saved on this phone, one per service
const KEY = 'bao.tickets';
export const savedTickets = () => JSON.parse(localStorage.getItem(KEY) || '[]');
export const saveTicket = (code) =>
  localStorage.setItem(KEY, JSON.stringify([code, ...savedTickets().filter((c) => c !== code)].slice(0, 4)));
