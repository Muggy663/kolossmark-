// Service Worker: macht Kolossmark installierbar und zeigt Push-Benachrichtigungen.
// Zwischenspeicher nur für gehashte Bausteine (schnellerer Start); Spieldaten kommen immer live.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
const CACHE = 'km-assets-v1'
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  // Nur eigene, gehashte Bausteine aus /assets/ (ändern sich nie) – alles andere live
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/assets/')) return
  event.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(event.request)
    if (hit) return hit
    const res = await fetch(event.request)
    if (res.ok) c.put(event.request, res.clone())
    return res
  }))
})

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
