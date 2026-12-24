/**
 * WakaTime, which counts the time a person spends in their editor. The only file that knows its
 * address. Two things are asked of it, with a token of the person's own account and nothing else:
 * what each day adds up to (summaries) and when the coding of a day was (durations). Heartbeats,
 * goals and leaderboards are never read. The server asks, never the phone or the browser.
 *
 * As its documentation had it on 2026-12-24 (https://wakatime.com/developers):
 *  - a token of an account begins with `waka_tok_` and goes as `Authorization: Bearer`. An API key
 *    goes as `Authorization: Basic`, in base64. The page now calls API keys write-only, so one may
 *    well be refused: the link then says so, as with any token that is not taken;
 *  - summaries need the right `read_summaries`, durations `read_heartbeats`;
 *  - 401: the token is not taken. 403: it may not read this. 429: too many questions, which is
 *    ten a second over five minutes; "sometimes we return 302 instead of 429".
 * The page names no 402. It is said to be the answer about a day further back than the plan of
 * the account reaches, and nobody here has seen it. So every question WakaTime answers and will
 * not serve is read the same way (`refused`), whatever number it comes with.
 */
import { type CodingProblem, DAY_S, type LocalDate, isLocalDate } from '@baseline/shared'
import type { StoredName } from '../db/schema'
import { dayClock } from '../time/clock'

const API = 'https://api.wakatime.com/api/v1/'
const PATIENCE_MS = 15_000
/** A week of summaries is some tens of kilobytes, and a day of durations less. */
const LARGEST_ANSWER = 4_000_000
/** What it is told of who asks: neither the name of this app nor anything of the person. */
const WHO_ASKS = 'coding-days/1.0'
/** Coding in no project, as WakaTime calls it in what a day adds up to. A stretch that names no project is called the same. */
const NO_PROJECT = 'Unknown Project'
/** A project can be named in the rule of a habit, where a name has at most this many characters. */
const LONGEST_NAME = 200

interface Connection {
  fetch: (url: string, init: { headers: Record<string, string>, redirect: 'manual', signal: AbortSignal }) => Promise<Response>
  /** Between two questions, whoever they are about. */
  pauseMs: number
}
const real: Connection = { fetch: (url, init) => fetch(url, init), pauseMs: 1000 }
let connection = real
/** The moment the next question may go. */
let free = 0

/** Tests answer in place of WakaTime. */
export function replaceWakaTime(stand: Connection | null): void {
  connection = stand ?? real
  free = 0
}

/**
 * What went wrong with one question: a word of CODING_PROBLEMS, or `refused`, when WakaTime answered
 * that it will not serve this one question (see above).
 */
export type Failure = CodingProblem | 'refused'
export type Answer<T> = { ok: true, value: T } | { ok: false, why: Failure }

/** What a day adds up to, with the names WakaTime gives, most first. */
export interface CodedDay {
  date: LocalDate
  seconds: number
  projects: StoredName[]
  languages: StoredName[]
  editors: StoredName[]
  categories: StoredName[]
}

/** A stretch of coding: [seconds since midnight, seconds, project]. */
export type Span = [number, number, string]

const NONSENSE = { ok: false, why: 'unreachable' } as const

/** What its answer was, when it was not the thing asked for. */
function failureOf(status: number): Failure {
  if (status === 401) return 'token'
  if (status === 403) return 'rights'
  if (status === 429 || status === 302) return 'busy'
  // 408 is its way of saying that it took too long, which may pass.
  if (status >= 400 && status < 500 && status !== 408) return 'refused'
  return 'unreachable'
}

const authorization = (token: string): string => (token.startsWith('waka_tok_') ? `Bearer ${token}` : `Basic ${Buffer.from(token).toString('base64')}`)

/** Waits for the turn of one question: at most one a second leaves this server, for all its people together. */
async function turn(): Promise<void> {
  const now = Date.now()
  const at = Math.max(now, free)
  free = at + connection.pauseMs
  if (at > now) await new Promise((resolve) => setTimeout(resolve, at - now))
}

/** The answer as text, read no further than an answer of WakaTime can be long. */
async function textOf(response: Response): Promise<string> {
  if (!response.body) return ''
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of response.body) {
    size += part.length
    if (size > LARGEST_ANSWER) throw new RangeError(`more than ${LARGEST_ANSWER} bytes`)
    parts.push(part)
  }
  return Buffer.concat(parts).toString('utf8')
}

/**
 * Why there was no answer, for the log: the kind of the error and the code of what is behind it
 * ("TypeError ECONNREFUSED", "TimeoutError"). Never its message, which is free text nobody here
 * wrote: the token is in what was sent.
 */
function troubleOf(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown'
  const { code } = asRecord(error.cause)
  return typeof code === 'string' ? `${error.name} ${code}` : error.name
}

/** Nothing of the answer or of the question goes to the log: only which of the two things was asked for. */
async function ask(token: string, what: 'summaries' | 'durations', query: Record<string, string>): Promise<Answer<unknown>> {
  await turn()
  let text: string
  try {
    // A redirect is never followed: the token goes to this one address. It is looked at, because a 302 is one of its ways of saying "wait".
    const response = await connection.fetch(`${API}users/current/${what}?${new URLSearchParams(query)}`, {
      headers: { Authorization: authorization(token), Accept: 'application/json', 'User-Agent': WHO_ASKS },
      redirect: 'manual',
      signal: AbortSignal.timeout(PATIENCE_MS)
    })
    if (!response.ok) {
      await response.body?.cancel()
      console.warn(`[coding] WakaTime answered ${response.status} about ${what}`)
      return { ok: false, why: failureOf(response.status) }
    }
    text = await textOf(response)
  } catch (error) {
    console.warn(`[coding] WakaTime did not answer about ${what}: ${troubleOf(error)}`)
    return NONSENSE
  }
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    console.warn(`[coding] WakaTime answered about ${what} with something that is not JSON`)
    return NONSENSE
  }
}

const asRecord = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {})

/** Seconds as it sends them, with a fraction. A day has no more of them than it is long. */
function secondsOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), DAY_S) : null
}

const nameOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, LONGEST_NAME) : null)

/** The names of a day with their seconds, most first. One that rounds to nothing is left out. */
function namesOf(list: unknown): StoredName[] {
  if (!Array.isArray(list)) return []
  return list
    .flatMap((item) => {
      const { name: called, total_seconds: total } = asRecord(item)
      const [name, seconds] = [nameOf(called), secondsOf(total)]
      return name !== null && seconds !== null && seconds > 0 ? [{ name, seconds }] : []
    })
    .sort((a, b) => b.seconds - a.seconds)
}

function daysOf(answer: unknown, from: LocalDate, to: LocalDate): CodedDay[] | null {
  const { data } = asRecord(answer)
  if (!Array.isArray(data)) return null
  const days = new Map<LocalDate, CodedDay>()
  for (const item of data) {
    const day = asRecord(item)
    const { date } = asRecord(day.range)
    const seconds = secondsOf(asRecord(day.grand_total).total_seconds)
    if (!isLocalDate(date) || seconds === null) return null
    // A day that was not asked about says nothing here.
    if (date < from || date > to) continue
    days.set(date, { date, seconds, projects: namesOf(day.projects), languages: namesOf(day.languages), editors: namesOf(day.editors), categories: namesOf(day.categories) })
  }
  return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
}

/**
 * What each day between two days adds up to, in order. The days are those of the clock of
 * `timeZone`. A day WakaTime has nothing for comes with zero seconds.
 */
export async function askDays(token: string, from: LocalDate, to: LocalDate, timeZone: string): Promise<Answer<CodedDay[]>> {
  const asked = await ask(token, 'summaries', { start: from, end: to, timezone: timeZone })
  if (!asked.ok) return asked
  const days = daysOf(asked.value, from, to)
  return days === null ? NONSENSE : { ok: true, value: days }
}

function spansOf(answer: unknown, date: LocalDate, timeZone: string): Span[] | null {
  const { data } = asRecord(answer)
  if (!Array.isArray(data)) return null
  const clock = dayClock(timeZone)
  const spans: Span[] = []
  for (const item of data) {
    const { project, time, duration } = asRecord(item)
    if (typeof time !== 'number' || !Number.isFinite(time) || typeof duration !== 'number' || !Number.isFinite(duration)) return null
    const began = clock(time * 1000)
    // What began on another day is not of this one.
    if (began.date !== date) continue
    // A stretch ends with its day: the next one has its own.
    const seconds = Math.min(Math.round(duration), DAY_S - began.at)
    if (seconds > 0) spans.push([began.at, seconds, nameOf(project) ?? NO_PROJECT])
  }
  return spans.sort((a, b) => a[0] - b[0])
}

/** When the coding of one day was, project by project, in order of beginning, on the clock of `timeZone`. */
export async function askHours(token: string, date: LocalDate, timeZone: string): Promise<Answer<Span[]>> {
  const asked = await ask(token, 'durations', { date, timezone: timeZone })
  if (!asked.ok) return asked
  const spans = spansOf(asked.value, date, timeZone)
  return spans === null ? NONSENSE : { ok: true, value: spans }
}
