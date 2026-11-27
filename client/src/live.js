import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

// Same origin in development (Vite proxies /socket.io); the API server's address in production.
const URL = import.meta.env.VITE_API_URL || undefined;
let socket = null;

function getSocket() {
  if (!socket) socket = io(URL, { transports: ['websocket', 'polling'] });
  return socket;
}

/**
 * Live updates. `watch` = { serviceId?, ticketCode?, display? }; `onEvent(name, data)` runs on
 * queue:updated, ticket:called, ticket:near, ticket:transferred. Returns whether we're connected.
 * Re-joins rooms after a reconnect.
 */
export function useLive(watch, onEvent) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const key = JSON.stringify(watch ?? null);

  useEffect(() => {
    if (!watch) return undefined;
    const s = getSocket();
    const join = () => { s.emit('watch', watch); setConnected(true); };
    const down = () => setConnected(false);
    const events = ['queue:updated', 'ticket:called', 'ticket:near', 'ticket:transferred'];
    const listeners = events.map((name) => [name, (data) => handler.current?.(name, data)]);
    listeners.forEach(([name, fn]) => s.on(name, fn));
    s.on('connect', join);
    s.on('disconnect', down);
    if (s.connected) join();
    return () => {
      listeners.forEach(([name, fn]) => s.off(name, fn));
      s.off('connect', join);
      s.off('disconnect', down);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return connected;
}
