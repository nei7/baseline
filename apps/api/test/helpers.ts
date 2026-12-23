/** Shared by the API tests: the app, people to act as, and short ways to call it. */
import { CONNECTION_DATA, type ConnectionAllow, type ConnectionKey, type Night, type NightInput, type NightsInput, type Tracker, type TrackerInput, addDays, newId } from '@baseline/shared'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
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

// ---- another assistant, over MCP ----------------------------------------------------------------

/** Every part shared: the tests that are about a switch turn it off. */
export const EVERYTHING: ConnectionAllow = Object.fromEntries(CONNECTION_DATA.map((part) => [part, true])) as ConnectionAllow

export interface ConnectionSettings {
  allow?: Partial<ConnectionAllow>
  mayWrite?: boolean
  mayEdit?: boolean
}

/** A connection made the way the settings make one. Everything is shared unless said otherwise; adding and changing are off. */
export async function connectionOf(person: Person, { allow, mayWrite = false, mayEdit = false }: ConnectionSettings = {}): Promise<{ id: string, key: string }> {
  const id = newId()
  const response = await as(person).post('/api/v1/connections', { id, name: 'Claude', allow: { ...EVERYTHING, ...allow }, mayWrite, mayEdit })
  if (response.status !== 200) throw new Error(`adding a connection failed: ${response.status} ${await response.text()}`)
  return { id, key: ((await response.json()) as ConnectionKey).key }
}

export const MCP_URL = 'http://localhost/api/mcp'

/** What a tool answered: its words, and what they say when they are JSON. */
export interface Told {
  text: string
  isError: boolean
  data: any
}

/** An assistant that came with a key: a real MCP client, talking to the app without a network. */
export async function assistantWith(key: string) {
  const client = new Client({ name: 'test', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), { requestInit: { headers: { Authorization: `Bearer ${key}` } }, fetch: async (url, init) => app.request(url, init) }))
  return {
    client,
    tools: async () => (await client.listTools()).tools,
    /** Calls a tool. A tool the connection is not shown answers like one that failed. */
    call: async (name: string, input: Record<string, unknown> = {}): Promise<Told> => {
      try {
        const result = await client.callTool({ name, arguments: input })
        const [first] = result.content as { type: string, text?: string }[]
        const text = first?.text ?? ''
        let data: unknown = null
        try {
          data = JSON.parse(text)
        } catch {
          // Words, not JSON.
        }
        return { text, isError: result.isError === true, data }
      } catch (error) {
        return { text: error instanceof Error ? error.message : String(error), isError: true, data: null }
      }
    }
  }
}

/** A person with a connection, and an assistant that came through it. */
export async function connected(settings: ConnectionSettings = {}, person?: Person) {
  const who = person ?? (await createPerson())
  const connection = await connectionOf(who, settings)
  return { person: who, connection, ...(await assistantWith(connection.key)) }
}
