/** PWA installation helpers (§4, §5). */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  const iOsDevice = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports as Macintosh but has touch points
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return iOsDevice || iPadOs;
}

export function isStandalone(): boolean {
  const legacy = (navigator as unknown as { standalone?: boolean }).standalone === true;
  return window.matchMedia('(display-mode: standalone)').matches || legacy;
}

export function registerServiceWorker(base: string): void {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => undefined);
  });
}
