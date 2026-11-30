// Service worker aplikacji kierowcy: odbiera powiadomienia push i otwiera zgłoszenie po stuknięciu.
// Bez pamięci podręcznej stron — aplikacja zawsze pobiera aktualne dane z serwera.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { tresc: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.tytul || 'MBPROFIT', {
    body: d.tresc || '',
    icon: '/ikona-192.png',
    badge: '/znaczek-96.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    lang: 'pl',
    vibrate: [200, 100, 200],
    data: { url: d.url || '/kierowca' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/kierowca', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((okna) => {
    for (const o of okna) {
      if (o.url.startsWith(self.location.origin) && 'focus' in o) return o.focus().then((f) => (f && 'navigate' in f ? f.navigate(url) : f));
    }
    return self.clients.openWindow(url);
  }));
});
