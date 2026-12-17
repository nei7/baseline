/**
 * The part of the service worker that shows notifications. Workbox builds the rest and loads this
 * file (scripts/add-push-to-worker.mjs). The words come ready from the server; nothing
 * here knows anything about the person.
 */
self.addEventListener('push', (event) => {
  const message = event.data ? event.data.json() : null
  if (!message) return
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      // A later reminder of the same kind takes the place of an earlier one nobody opened.
      tag: message.tag,
      icon: '/pwa/icon-192.png',
      badge: '/pwa/icon-192.png',
      lang: 'pl',
      data: { url: message.url }
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Only ever a screen of this app.
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0]
      if (!open) return self.clients.openWindow(url.href)
      await open.focus()
      return open.navigate(url.href)
    })
  )
})
