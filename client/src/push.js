import { api } from './api.js';

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/**
 * Asks permission, subscribes this phone to push, and links it to the ticket.
 * Returns 'on' | 'denied' | 'unsupported' | 'needs-install' (iPhone outside the Home Screen app) | 'server-off'.
 */
export async function enableAlerts(ticketCode) {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported';
  const { key } = await api('/tickets/push-key');
  if (!key) return 'server-off';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
  await api(`/tickets/${ticketCode}/push`, { method: 'POST', body: sub.toJSON() });
  localStorage.setItem(`bao.alerts.${ticketCode}`, 'on');
  return 'on';
}

export const alertsOn = (ticketCode) =>
  localStorage.getItem(`bao.alerts.${ticketCode}`) === 'on' && pushSupported() && Notification.permission === 'granted';
