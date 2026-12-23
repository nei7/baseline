/**
 * The part of the service worker that shows notifications (public/push-sw.js), run as it is in a
 * stand-in for the worker's world. It is plain JavaScript no build looks at, and it acts on what a
 * push carries while nobody is watching: what it may ask the server, and which addresses it may
 * open, is pinned down here.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { IdSchema, LocalDateSchema, NOTICE_ACTIONS, NOTICE_BUTTONS, type NoticeAction, noticeActions } from '@baseline/shared'
import { describe, expect, it } from 'vitest'

const code = readFileSync(join(import.meta.dirname, '../../public/push-sw.js'), 'utf8')

const ORIGIN = 'https://baseline.example'
const HABIT = '019400a0-0000-7000-8000-000000000001'
const DAY = '2026-12-23'

interface Shown {
  title: string
  body?: string
  tag?: string
  actions: { action: string, title: string }[]
  data: unknown
}
interface Asked { method: string, path: string, body: unknown, credentials?: string, type?: string }
interface OpenWindow { controlled: boolean, url: string, did: string[], told: unknown[], navigate: (address: string) => Promise<OpenWindow | null>, focus: () => Promise<OpenWindow>, postMessage: (message: unknown) => void }
interface Subscription { endpoint: string, options?: { applicationServerKey: ArrayBuffer | null }, toJSON: () => unknown }

/** A window of the app. One the worker does not control cannot be led to another address. */
function openWindow(controlled = true): OpenWindow {
  const open: OpenWindow = {
    controlled,
    url: `${ORIGIN}/plan`,
    did: [],
    told: [],
    navigate: async (address) => {
      if (!controlled) throw new TypeError('This service worker is not the client\'s active service worker.')
      open.did.push('navigate')
      open.url = address
      return open
    },
    focus: async () => {
      open.did.push('focus')
      return open
    },
    postMessage: message => void open.told.push(message)
  }
  return open
}

const subscription = (name: string, key: ArrayBuffer | null = null): Subscription => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  options: { applicationServerKey: key },
  toJSON: () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, expirationTime: null, keys: { p256dh: `p256dh-${name}`, auth: `auth-${name}` } })
})

/** The worker, with everything it can reach replaced by something that writes down what it was asked. */
function worker({ maxActions, answer = () => new Response('{}'), windows = [] }: { maxActions?: number, answer?: (asked: Asked) => Response | Promise<Response>, windows?: OpenWindow[] } = {}) {
  const listeners = new Map<string, (event: object) => void>()
  const shown: Shown[] = []
  const asked: Asked[] = []
  const opened: string[] = []
  const subscribed: { userVisibleOnly: boolean, applicationServerKey: ArrayBuffer | Uint8Array }[] = []
  let current: Subscription | null = null

  const scope = {
    location: { origin: ORIGIN },
    Notification: maxActions === undefined ? undefined : { maxActions },
    addEventListener: (type: string, listener: (event: object) => void) => void listeners.set(type, listener),
    registration: {
      showNotification: async (title: string, options: Omit<Shown, 'title'>) => void shown.push({ title, ...options }),
      pushManager: {
        getSubscription: async () => current,
        subscribe: async (options: (typeof subscribed)[number]) => {
          subscribed.push(options)
          current = subscription('subscribed-again')
          return current
        }
      }
    },
    clients: {
      matchAll: async ({ includeUncontrolled = false }: { includeUncontrolled?: boolean } = {}) => windows.filter(open => includeUncontrolled || open.controlled),
      openWindow: async (address: string) => void opened.push(address)
    },
    fetch: async (path: string, init: RequestInit = {}) => {
      const one: Asked = { method: init.method ?? 'GET', path, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined, credentials: init.credentials, type: new Headers(init.headers).get('content-type') ?? undefined }
      asked.push(one)
      return answer(one)
    }
  }
  // The file is a script for a worker, not a module that could be imported: it runs with this as its `self`.
  new Function('self', code)(scope)

  /** Sends the worker an event and waits for all it asked the browser to wait for. */
  async function fire(type: string, event: object) {
    const waits: Promise<unknown>[] = []
    listeners.get(type)!({ ...event, waitUntil: (work: Promise<unknown>) => void waits.push(work) })
    await Promise.all(waits)
  }

  const push = (message: unknown) => fire('push', { data: { json: () => (typeof message === 'string' ? JSON.parse(message) : message) } })

  /** A tap on the notification last shown, or on one of its buttons. Answers with whether it was closed. */
  async function tap(action = '', data: unknown = shown.at(-1)?.data) {
    let closed = false
    await fire('notificationclick', { action, notification: { data, close: () => void (closed = true) } })
    return closed
  }

  return { shown, asked, opened, subscribed, push, tap, fire }
}

/** What the server sends, in its own words (payloadOf in apps/api/src/reminders/push.ts). */
const payload = (actions: readonly NoticeAction[], data: unknown, url = '/') => ({ title: 'Pora na nawyk', body: 'Dotknij, żeby go odhaczyć.', url, tag: 'habit', actions: actions.map(action => ({ action, title: NOTICE_BUTTONS[action].pl })), data })

const habitNotice = (actions: readonly NoticeAction[] = noticeActions('habit', { minimal: true }), about: object = {}) => payload(actions, { kind: 'habit', date: DAY, habitId: HABIT, ...about }, `/?habit=${HABIT}`)
const checkinNotice = (about: object = {}) => payload(noticeActions('checkin'), { kind: 'checkin', date: DAY, ...about }, '/?checkin=1')

describe('a push', () => {
  it('is shown with its words, where a tap leads and what it is about', async () => {
    const { shown, push } = worker({ maxActions: 2 })
    await push(habitNotice())
    expect(shown).toEqual([
      expect.objectContaining({
        title: 'Pora na nawyk',
        body: 'Dotknij, żeby go odhaczyć.',
        tag: 'habit',
        data: { url: `/?habit=${HABIT}`, about: { kind: 'habit', date: DAY, habitId: HABIT } }
      })
    ])
  })

  it('has as many buttons as the browser has room for, the first ones first', async () => {
    const buttons = async (maxActions?: number) => {
      const { shown, push } = worker({ maxActions })
      await push(habitNotice())
      return shown[0]!.actions.map(({ title }) => title)
    }
    expect(await buttons(3)).toEqual(['Zrobione', 'Wersja mini', 'Za godzinę'])
    // Chrome and Edge.
    expect(await buttons(2)).toEqual(['Zrobione', 'Wersja mini'])
    expect(await buttons(1)).toEqual(['Zrobione'])
    expect(await buttons(0)).toEqual([])
    // A browser that knows nothing of buttons.
    expect(await buttons()).toEqual([])
  })

  it('gets no button the worker has no route for', async () => {
    const { shown, push } = worker({ maxActions: 5 })
    await push({ ...habitNotice(), actions: [{ action: 'delete', title: 'Usuń' }, { action: 'constructor', title: 'x' }, { action: 'done' }, null, { action: 'later', title: 'Za godzinę' }] })
    expect(shown[0]!.actions).toEqual([{ action: 'later', title: 'Za godzinę' }])
  })

  it('without buttons or with a broken payload is still shown, or left alone', async () => {
    const { shown, push, fire } = worker({ maxActions: 2 })
    await push({ title: 'Powiadomienia działają', body: 'Tak będą wyglądać przypomnienia.', url: '/settings', tag: 'test', actions: [], data: null })
    expect(shown).toEqual([expect.objectContaining({ title: 'Powiadomienia działają', actions: [], data: { url: '/settings', about: null } })])
    await fire('push', { data: null })
    await fire('push', { data: { json: () => JSON.parse('not json') } })
    expect(shown).toHaveLength(1)
  })
})

describe('a button under a notification', () => {
  it('ticks the habit or answers the reminder, each through its one route', async () => {
    const cases: [NoticeAction, object, Asked][] = [
      ['done', habitNotice(), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'habit', date: DAY, habitId: HABIT, answer: 'done' } }],
      ['minimal', habitNotice(), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'habit', date: DAY, habitId: HABIT, answer: 'minimal' } }],
      ['skip', habitNotice(noticeActions('habit')), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'habit', date: DAY, habitId: HABIT, answer: 'skip' } }],
      ['later', habitNotice(), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'habit', date: DAY, habitId: HABIT, answer: 'later' } }],
      ['quiet', checkinNotice(), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'checkin', date: DAY, habitId: null, answer: 'quiet' } }],
      ['later', payload(noticeActions('plan'), { kind: 'plan', date: DAY }, '/plan'), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'plan', date: DAY, habitId: null, answer: 'later' } }],
      ['later', payload(noticeActions('workout'), { kind: 'workout', date: DAY }, '/training'), { method: 'POST', path: '/api/v1/reminders/answer', body: { kind: 'workout', date: DAY, habitId: null, answer: 'later' } }]
    ]
    for (const [action, message, request] of cases) {
      const { asked, opened, push, tap } = worker({ maxActions: 3 })
      await push(message)
      expect(await tap(action), action).toBe(true)
      // With the session of the person, as the app itself asks.
      expect(asked, action).toEqual([{ ...request, credentials: 'same-origin', type: 'application/json' }])
      expect(opened, action).toEqual([])
    }
  })

  it('exists in the worker for every button the server can send', async () => {
    for (const action of NOTICE_ACTIONS) {
      const { asked, push, tap } = worker({ maxActions: 3 })
      await push(habitNotice([action]))
      await tap(action)
      expect(asked, action).toHaveLength(1)
    }
  })

  it('asks for nothing when the payload is not what the routes take, and opens the app instead', async () => {
    const bad: [string, object][] = [
      // An id that is no id, and one that would leave the route.
      ['done', habitNotice(undefined, { habitId: 'abc' })],
      ['done', habitNotice(undefined, { habitId: '../../account' })],
      ['done', habitNotice(undefined, { habitId: `${HABIT}/../../../account` })],
      ['done', habitNotice(undefined, { habitId: HABIT.toUpperCase() })],
      ['done', habitNotice(undefined, { habitId: [HABIT] })],
      ['later', habitNotice(undefined, { habitId: null })],
      // A day that is no day.
      ['done', habitNotice(undefined, { date: '2026-12-3' })],
      ['done', habitNotice(undefined, { date: `${DAY}?today=2020-01-01` })],
      ['later', checkinNotice({ date: '23.12.2026' })],
      ['later', checkinNotice({ date: [DAY] })],
      // A kind that has no buttons, or none at all.
      ['later', payload(['later'], { kind: 'week', date: DAY }, '/')],
      ['later', payload(['later'], { kind: 'account', date: DAY }, '/')],
      ['later', payload(['later'], null, '/')],
      ['later', payload(['later'], 'habit', '/')],
      // Only a habit can be ticked.
      ['done', checkinNotice()],
      ['skip', payload(['skip'], { kind: 'plan', date: DAY, habitId: HABIT }, '/')],
      // A button nobody knows.
      ['delete', habitNotice()],
      ['constructor', habitNotice()],
      ['__proto__', habitNotice()]
    ]
    for (const [action, message] of bad) {
      const { asked, opened, push, tap } = worker({ maxActions: 3 })
      await push(message)
      expect(await tap(action), JSON.stringify(message)).toBe(true)
      expect(asked, JSON.stringify(message)).toEqual([])
      expect(opened, JSON.stringify(message)).toEqual([new URL((message as { url: string }).url, ORIGIN).href])
    }
  })

  it('takes only what the server itself would take as an id and a day', () => {
    expect(IdSchema.safeParse(HABIT).success).toBe(true)
    expect(LocalDateSchema.safeParse(DAY).success).toBe(true)
  })

  it('opens the app where the person can do it by hand, when the server did not take it', async () => {
    const answers: (() => Response | Promise<Response>)[] = [
      // Logged out, refused, gone, broken, and no connection at all.
      () => new Response('{}', { status: 401 }),
      () => new Response('{}', { status: 403 }),
      () => new Response('{}', { status: 404 }),
      () => new Response('{}', { status: 422 }),
      () => new Response('{}', { status: 500 }),
      () => Promise.reject(new TypeError('Failed to fetch'))
    ]
    for (const answer of answers) {
      const { asked, opened, push, tap } = worker({ maxActions: 3, answer })
      await push(habitNotice())
      expect(await tap('done')).toBe(true)
      expect(asked).toHaveLength(1)
      expect(opened).toEqual([`${ORIGIN}/?habit=${HABIT}`])
    }
  })

  it('tells every open window when a habit was ticked, and leaves them alone otherwise', async () => {
    const [ticked, fresh] = [openWindow(), openWindow(false)]
    const first = worker({ maxActions: 3, windows: [ticked, fresh] })
    await first.push(habitNotice())
    await first.tap('done')
    // Also the window of a first visit, which the worker does not control yet.
    expect(ticked.told).toEqual([{ type: 'day-changed' }])
    expect(fresh.told).toEqual([{ type: 'day-changed' }])
    // Nothing comes to the front and nothing moves: the person is doing something else.
    expect(ticked.did).toEqual([])
    expect(ticked.url).toBe(`${ORIGIN}/plan`)

    // Putting a reminder off changes nothing on any screen.
    const putOff = openWindow()
    const second = worker({ maxActions: 3, windows: [putOff] })
    await second.push(habitNotice())
    await second.tap('later')
    expect(putOff.told).toEqual([])

    // Nor does a tick the server did not take: that window is where the person goes on.
    const refused = openWindow()
    const third = worker({ maxActions: 3, windows: [refused], answer: () => new Response('{}', { status: 401 }) })
    await third.push(habitNotice())
    await third.tap('done')
    expect(refused.told).toEqual([])
    expect(refused.url).toBe(`${ORIGIN}/?habit=${HABIT}`)
    expect(refused.did).toEqual(['focus', 'navigate'])
  })
})

describe('a tap on a notification', () => {
  it('opens the screen it is about and asks the server nothing', async () => {
    const { asked, opened, push, tap } = worker({ maxActions: 2 })
    await push(checkinNotice())
    expect(await tap()).toBe(true)
    expect(asked).toEqual([])
    expect(opened).toEqual([`${ORIGIN}/?checkin=1`])
  })

  it('brings an open window of the app to that screen instead of opening another', async () => {
    const open = openWindow()
    const { opened, push, tap } = worker({ windows: [open, openWindow()] })
    await push(payload([], { kind: 'week', date: '2026-12-21' }, '/assistant/week/2026-12-21'))
    await tap()
    expect(open.url).toBe(`${ORIGIN}/assistant/week/2026-12-21`)
    // To the front first: some browsers allow it only right after the tap.
    expect(open.did).toEqual(['focus', 'navigate'])
    expect(opened).toEqual([])
  })

  it('opens a window of its own when the open one cannot be led there', async () => {
    const open = openWindow(false)
    const { opened, push, tap } = worker({ windows: [open] })
    await push(checkinNotice())
    await tap()
    expect(open.did).toEqual([])
    expect(opened).toEqual([`${ORIGIN}/?checkin=1`])
  })

  it('never leaves the app, whatever the payload names as the address', async () => {
    const foreign = [
      'https://evil.example/',
      'http://baseline.example/',
      '//evil.example',
      '///evil.example',
      '/\\evil.example',
      '\\\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      ' //evil.example',
      'javascript:alert(1)',
      'data:text/html,x',
      'plan',
      '',
      null,
      undefined,
      42,
      { href: 'https://evil.example/' },
      ['/plan']
    ]
    for (const url of foreign) {
      const { opened, tap } = worker()
      await tap('', { url, about: null })
      expect(opened, JSON.stringify(url)).toEqual([`${ORIGIN}/`])

      const open = openWindow()
      const withWindow = worker({ windows: [open] })
      await withWindow.tap('', { url, about: null })
      expect(open.url, JSON.stringify(url)).toBe(`${ORIGIN}/`)
    }
    // And a notification that carries nothing at all.
    const { opened, tap } = worker()
    await tap('', null)
    expect(opened).toEqual([`${ORIGIN}/`])
  })

  it('goes to every screen of the app the server names', async () => {
    for (const url of ['/', '/plan', '/training', '/settings', '/?checkin=1', `/?habit=${HABIT}`, '/assistant/week/2026-12-21']) {
      const { opened, tap } = worker()
      await tap('', { url, about: null })
      expect(opened).toEqual([`${ORIGIN}${url}`])
    }
  })
})

describe('a changed address of the device', () => {
  const sentTo = (name: string): Asked => ({
    method: 'PUT',
    path: '/api/v1/reminders/devices',
    body: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: `p256dh-${name}`, auth: `auth-${name}` } },
    credentials: 'same-origin',
    type: 'application/json'
  })

  it('goes to the server when the browser has subscribed again by itself', async () => {
    const { asked, subscribed, fire } = worker()
    await fire('pushsubscriptionchange', { oldSubscription: subscription('old'), newSubscription: subscription('new') })
    expect(subscribed).toEqual([])
    expect(asked).toEqual([sentTo('new')])
  })

  it('is asked for again with the key of the old one, and then goes to the server', async () => {
    const key = new Uint8Array([4, 1, 2, 3]).buffer
    const { asked, subscribed, fire } = worker()
    await fire('pushsubscriptionchange', { oldSubscription: subscription('old', key), newSubscription: null })
    expect(subscribed).toEqual([{ userVisibleOnly: true, applicationServerKey: key }])
    expect(asked).toEqual([sentTo('subscribed-again')])
  })

  it('is asked for with the key of the server when the browser hands over nothing', async () => {
    // "stand-in" as the server writes its key: base64 for addresses, without padding.
    const { asked, subscribed, fire } = worker({ answer: ({ method }) => new Response(JSON.stringify(method === 'GET' ? { publicKey: 'c3RhbmQtaW4' } : {})) })
    await fire('pushsubscriptionchange', {})
    expect(asked.map(({ method, path }) => `${method} ${path}`)).toEqual(['GET /api/v1/reminders', 'PUT /api/v1/reminders/devices'])
    expect(subscribed).toHaveLength(1)
    expect(new TextDecoder().decode(subscribed[0]!.applicationServerKey as Uint8Array)).toBe('stand-in')
    expect(asked[1]).toEqual(sentTo('subscribed-again'))
  })

  it('is left alone when nobody is logged in or the server sends no notifications', async () => {
    for (const answer of [() => new Response('{}', { status: 401 }), () => new Response(JSON.stringify({ publicKey: null }))]) {
      const { asked, subscribed, fire } = worker({ answer })
      await fire('pushsubscriptionchange', {})
      expect(subscribed).toEqual([])
      expect(asked.map(({ method }) => method)).toEqual(['GET'])
    }
  })
})
