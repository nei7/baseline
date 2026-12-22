/** Shared by the API tests: the app, people to act as, and short ways to call it. */
import { type Night, type NightInput, type NightsInput, type Tracker, type TrackerInput, addDays, newId } from '@baseline/shared'
import { createApp } from '../src/app'
import { auth } from '../src/auth/auth'
import { signUpWithoutInvite } from '../src/auth/invites'

export const app = createApp()

export const PASSWORD = 'correct horse battery staple'

export interface Person {
  id: string
  email: string
  name: string
  cookie: string
}

/** The cookies a response sets, as a Cookie header for the next request. */
export function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

export const uniqueEmail = (label = 'person'): string => `${label}-${newId()}@example.test`

/** A logged-in person created the way the first account is: without an invitation. */
export async function createPerson(name = 'Test Person'): Promise<Person> {
  const email = uniqueEmail()
  const created = await signUpWithoutInvite(() => auth.api.signUpEmail({ body: { name, email, password: PASSWORD } }))
  const signedIn = await app.request('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD })
  })
  if (signedIn.status !== 200) throw new Error(`sign-in of a test person failed: ${signedIn.status} ${await signedIn.text()}`)
  return { id: created.user.id, email, name, cookie: cookiesOf(signedIn) }
}

/** Calls the API as `person`, or as nobody. */
export function as(person: Person | null) {
  const headers = (extra: Record<string, string> = {}): Record<string, string> => (person ? { Cookie: person.cookie, ...extra } : extra)
  const send = (method: string) => (path: string, body?: unknown, extra: Record<string, string> = {}) =>
    app.request(path, {
      method,
      headers: headers(body === undefined ? extra : { 'Content-Type': 'application/json', ...extra }),
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  return {
    get: (path: string, extra: Record<string, string> = {}) => app.request(path, { headers: headers(extra) }),
    post: send('POST'),
    put: send('PUT'),
    patch: send('PATCH'),
    delete: send('DELETE')
  }
}

export const validProfile = {
  displayName: 'Ala',
  locale: 'pl',
  timeZone: 'Europe/Warsaw',
  dayStartHour: 3,
  sex: null,
  birthDate: null,
  heightCm: null
} as const

/** Registers through the public route, the way the registration form does. */
export function signUpWithInvite(token: string | null, body: { name?: string; email: string; password?: string }) {
  return app.request('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token === null ? {} : { 'X-Invite-Token': token }) },
    body: JSON.stringify({ name: body.name ?? 'Invited Person', email: body.email, password: body.password ?? PASSWORD })
  })
}

export async function createInviteAs(person: Person, input: { email?: string | null; note?: string | null; validDays?: number } = {}) {
  const response = await as(person).post('/api/v1/invites', { id: newId(), ...input })
  if (response.status !== 200) throw new Error(`creating an invitation failed: ${response.status} ${await response.text()}`)
  return (await response.json()) as { id: string; token: string; url: string; state: string; email: string | null }
}

/** The app of a strap, as the phone names it. */
export const EDGE: TrackerInput = { id: 'wtf.openstrap.openstrap_edge', name: 'OpenStrap Edge' }

/** A night with everything a strap measures, seven hours and eleven minutes of it asleep. It has a timeline only when one is given. */
export const nightOn = (date: string, extra: Partial<NightInput> = {}): Omit<NightInput, 'stages'> & Pick<Partial<NightInput>, 'stages'> => ({
  date,
  startedAt: `${addDays(date, -1)}T21:30:00.000Z`,
  endedAt: `${date}T05:30:00.000Z`,
  asleepMin: 431,
  deepMin: 82,
  remMin: 97,
  lightMin: 252,
  restingHr: 52,
  hrvMs: 64.2,
  breathsPerMin: 14.1,
  ...extra
})

/** Sends nights the way the phone does. */
export const sendNights = (person: Person, nights: unknown[], extra: Partial<NightsInput> = {}) => as(person).put('/api/v1/nights', { tracker: EDGE, nights, ...extra })

export const nightsOf = async (person: Person, from: string, to: string = from): Promise<Night[]> =>
  ((await (await as(person).get(`/api/v1/nights?from=${from}&to=${to}`)).json()) as { items: Night[] }).items

export const trackersOf = async (person: Person): Promise<Tracker[]> => ((await (await as(person).get('/api/v1/trackers')).json()) as { items: Tracker[] }).items
