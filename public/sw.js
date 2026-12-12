// Service Worker: macht Kolossmark installierbar und zeigt Push-Benachrichtigungen.
// Kein Offline-Cache – das Spiel braucht ohnehin die Serververbindung.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => { /* Netzwerk durchreichen */ })

// Push vom Server (Firebase Cloud Messaging, Web-Push-Format)
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { notification: { title: 'Kolossmark', body: event.data?.text() } } }
  const n = data.notification || data.data || {}
  const title = n.title || 'Kolossmark'
  event.waitUntil(self.registration.showNotification(title, {
    body: n.body || '',
    icon: '/icon-192.png',
    badge: '/badge.png',
    tag: n.tag || (data.data && data.data.tag) || undefined,
    data: { url: '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = all.find((c) => 'focus' in c)
    if (open) return open.focus()
    return self.clients.openWindow('/')
  })())
})
