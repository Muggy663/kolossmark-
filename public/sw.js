// Service Worker: macht Kolossmark installierbar und zeigt Push-Benachrichtigungen.
// Zwischenspeicher nur für gehashte Bausteine (schnellerer Start); Spieldaten kommen immer live.
self.addEventListener('install', () => self.skipWaiting())
// Zwischenspeicher mit Versionsnummer: Beim Anheben werden alte Staende beim Aktivieren geloescht.
//  - km-assets-v2: gehashte Bausteine unter /assets/ (aendern sich nie): zuerst Cache.
//  - km-media-v2: Modelle, Bilder, Draco (feste Namen): sofort aus dem Cache, im Hintergrund erneuern (stale-while-revalidate).
//  - km-shell-v2: Startseite; Netz zuerst, bei Ausfall die zuletzt gesehene Seite (Start ohne Netz zeigt wenigstens die Oberflaeche).
const ASSETS = 'km-assets-v2'
const MEDIA = 'km-media-v2'
const SHELL = 'km-shell-v2'
const KEEP = [ASSETS, MEDIA, SHELL]
const MEDIA_MAX = 120
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter((k) => k.startsWith('km-') && !KEEP.includes(k)).map((k) => caches.delete(k)))
  await self.clients.claim()
})()))
async function trim(name, max) {
  const c = await caches.open(name)
  const keys = await c.keys()
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i])
}
const isMedia = (p) => /^\/(models|img|shots|draco)\//.test(p)
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || req.headers.has('range')) return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.open(ASSETS).then(async (c) => {
      const hit = await c.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.status === 200) c.put(req, res.clone())
      return res
    }))
  } else if (isMedia(url.pathname)) {
    event.respondWith(caches.open(MEDIA).then(async (c) => {
      const hit = await c.match(req)
      const net = fetch(req).then((res) => { if (res.status === 200) { c.put(req, res.clone()); trim(MEDIA, MEDIA_MAX) } return res }).catch(() => hit)
      if (hit) { event.waitUntil(net); return hit }
      return net
    }))
  } else if (req.mode === 'navigate' && url.pathname === '/') {
    event.respondWith((async () => {
      const c = await caches.open(SHELL)
      try {
        const res = await fetch(req)
        if (res.status === 200) c.put('/', res.clone())
        return res
      } catch (err) {
        const hit = await c.match('/')
        if (hit) return hit
        throw err
      }
    })())
  }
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
