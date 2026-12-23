/**
 * The part of the service worker that shows notifications and takes what their buttons say.
 * Workbox builds the rest and loads this file (scripts/add-push-to-worker.mjs). The words come
 * ready from the server; nothing here knows anything about the person.
 *
 * What a push carries is checked before it is used, although only the server can write one: a
 * button leads to one of the routes below and to nothing else, and no address is taken from the
 * payload as it stands.
 */

/** The same forms the server takes: an id (`IdSchema`) and a day of the person (`LocalDateSchema`). */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
/** The reminders that can be put off. The one about the review of the week has no buttons. */
const PUT_OFF = ['plan', 'workout', 'checkin', 'habit']

/**
 * Chrome lets a worker open a window for about ten seconds after the tap. A request that takes
 * longer is given up, while there is still time to open the app instead.
 */
const PATIENCE_MS = 5000

const isText = (value) => typeof value === 'string'

/** What the notification is about, when it says so in the form the routes take; null otherwise. */
function aboutOf(data) {
  if (data === null || typeof data !== 'object') return null
  const { kind, date, habitId } = data
  if (!PUT_OFF.includes(kind) || !isText(date) || !DAY.test(date)) return null
  if (kind !== 'habit') return { kind, date, habitId: null }
  return isText(habitId) && ID.test(habitId) ? { kind, date, habitId } : null
}

/** One route takes every answer. */
const asks = (about, answer, changes) => ({ method: 'POST', path: '/api/v1/reminders/answer', body: { ...about, answer }, changes })

/**
 * Ticks the habit. The server writes it only while the habit still waits on that day: a
 * notification can be hours old, and its button must not undo what was written in the app since.
 */
const ticked = (name) => (about) => (about.kind === 'habit' ? asks(about, name, true) : null)

/** Puts the reminder off for an hour, or for the day. Nothing in the app changes by it. */
const putOff = (name) => (about) => asks(about, name, false)

/** Every button there is, and the one request it makes. The server names buttons, never addresses. */
const BUTTONS = new Map([
  ['done', ticked('done')],
  ['minimal', ticked('minimal')],
  ['skip', ticked('skip')],
  ['later', putOff('later')],
  ['quiet', putOff('quiet')]
])

/** Where a tap leads: a path of this app, or its first screen when the payload names anything else. */
function addressOf(url) {
  const home = new URL('/', self.location.origin)
  if (!isText(url) || !/^\/(?![/\\])/.test(url)) return home.href
  try {
    // Read the way the browser will read it: it drops tabs and line ends, which the pattern does not see.
    const address = new URL(url, home)
    return address.origin === home.origin ? address.href : home.href
  } catch {
    return home.href
  }
}

function read(data) {
  try {
    const message = data ? data.json() : null
    return message !== null && typeof message === 'object' ? message : null
  } catch {
    return null
  }
}

self.addEventListener('push', (event) => {
  const message = read(event.data)
  if (!message) return
  // Chrome and Edge have room for two buttons. Where there is none, a tap still opens the right screen.
  const room = Number.isInteger(self.Notification?.maxActions) ? self.Notification.maxActions : 0
  const buttons = (Array.isArray(message.actions) ? message.actions : [])
    .filter((button) => button !== null && typeof button === 'object' && BUTTONS.has(button.action) && isText(button.title))
    .map(({ action, title }) => ({ action, title }))
  event.waitUntil(
    self.registration.showNotification(isText(message.title) ? message.title : 'Baseline', {
      body: isText(message.body) ? message.body : undefined,
      // A later reminder of the same kind takes the place of an earlier one nobody opened.
      tag: isText(message.tag) ? message.tag : undefined,
      icon: '/pwa/icon-192.png',
      badge: '/pwa/icon-192.png',
      lang: 'pl',
      // The most useful come first, so those are the ones that stay.
      actions: buttons.slice(0, Math.max(0, room)),
      data: { url: message.url, about: message.data ?? null }
    })
  )
})

/** Whether the server took it. Offline, logged out or refused: all the same to the person. */
async function send({ method, path, body }) {
  try {
    const response = await self.fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE_MS)
    })
    return response.ok
  } catch {
    return false
  }
}

/**
 * Shows the screen in a window of the app that is open, or opens one. Only a window this worker
 * controls can be led to another screen. One it does not control yet (the very first visit) is
 * left where it is and a new one is opened: for one tap the browser lets a worker bring one
 * window to the front, and that one must be at the right screen.
 */
async function show(address) {
  const [open] = await self.clients.matchAll({ type: 'window' })
  if (!open) return self.clients.openWindow(address)
  // To the front first: some browsers allow it only right after the tap.
  await open.focus()
  return open.navigate(address)
}

/** An open "Dziś" reads the day again. */
async function tell() {
  for (const open of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) open.postMessage({ type: 'day-changed' })
}

async function tapped({ notification, action }) {
  const { url, about: data } = notification.data ?? {}
  const about = action ? aboutOf(data) : null
  const request = about ? (BUTTONS.get(action)?.(about) ?? null) : null
  const taken = request !== null && (await send(request))
  notification.close()
  if (!taken) return show(addressOf(url))
  if (request.changes) await tell()
}

self.addEventListener('notificationclick', (event) => {
  event.waitUntil(tapped(event))
})

/** The key of the server, as the browser wants it: bytes, not text. */
function bytesOf(key) {
  const plain = atob(key.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(plain.length)
  for (let index = 0; index < plain.length; index++) bytes[index] = plain.charCodeAt(index)
  return bytes
}

/** The key the old address was made with; from the server when the browser does not hand the old one over. */
async function keyOf(old) {
  const key = old?.options?.applicationServerKey
  if (key) return key
  const response = await self.fetch('/api/v1/reminders', { credentials: 'same-origin' })
  const { publicKey } = response.ok ? await response.json() : {}
  return isText(publicKey) ? bytesOf(publicKey) : null
}

/**
 * The browser changed the address notifications go to. The server learns the new one the same
 * way it learned the first (usePush.ts); without that the reminders would stop without a word.
 */
async function renewed({ oldSubscription, newSubscription }) {
  let fresh = newSubscription ?? (await self.registration.pushManager.getSubscription())
  if (!fresh) {
    const key = await keyOf(oldSubscription)
    if (!key) return
    fresh = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  }
  const { endpoint, keys } = fresh.toJSON()
  await self.fetch('/api/v1/reminders/devices', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint, keys: { p256dh: keys?.p256dh, auth: keys?.auth } })
  })
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(renewed(event))
})
