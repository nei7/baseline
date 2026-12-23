/**
 * A stand-in for WakaTime: answers in its format (API v1 as documented on 2026-12-24), for the API
 * tests and the end-to-end server. It knows the two things the server asks for, the summaries of
 * days and the durations of one day, and its ways of saying no.
 */
import { addDays, dateRange, localDateAt } from '@baseline/shared'

/** A stretch of coding: [seconds since midnight, seconds, project], on the clock the question names. */
export type Coded = [number, number, string]

export interface CodedDay {
  spans: Coded[]
  languages?: Record<string, number>
  editors?: Record<string, number>
  categories?: Record<string, number>
}

export interface Account {
  /** What was coded, by day. A day that is not here has no coding. Given today on the clock of the question, when the days are told from it. */
  days: Record<string, CodedDay> | ((today: string) => Record<string, CodedDay>)
  /** false: the token has no right to the hours of a day (`read_heartbeats`). */
  hours?: boolean
  /** false: the token has no right to what days add up to (`read_summaries`). */
  totals?: boolean
  /** How many days back its plan gives, today included. Anything older is refused. */
  reach?: number
}

/** The one token the stand-in of the browser tests takes. */
export const WAKA_TOKEN = 'waka_tok_e2e'
/**
 * What it has for that token, whatever day it is: two hours in two projects today, an hour
 * yesterday, and a plan that gives a week, so that there are no older days to read. The coding of
 * today is early in the day: a test at any later hour finds all of it in the past.
 */
export const WAKA_ACCOUNT: Account = {
  reach: 7,
  days: (today): Record<string, CodedDay> => ({
    [today]: {
      spans: [
        [600, 4500, 'baseline'],
        [5400, 2700, 'notes']
      ],
      languages: { TypeScript: 5400, Dart: 1800 },
      editors: { 'VS Code': 7200 }
    },
    [addDays(today, -1)]: { spans: [[14 * 3600, 3600, 'baseline']], languages: { TypeScript: 3600 }, editors: { 'VS Code': 3600 } }
  })
}

/** One question, as it came. */
export interface Asked {
  url: string
  /** `summaries` or `durations`. */
  what: string
  query: Record<string, string>
  headers: Record<string, string>
  redirect: string
}

const NO_DAY: CodedDay = { spans: [] }
/** WakaTime counts in fractions of a second. */
const FRACTION = 0.4

const refusal = (status: number, error: string): Response => Response.json({ error }, { status })

/** The moment a clock in `timeZone` shows `at` seconds past the midnight of `date`. Good for every hour but the one in which clocks change. */
function momentOf(date: string, at: number, timeZone: string): number {
  const wall = Date.parse(`${date}T00:00:00Z`) + at * 1000
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  const part = Object.fromEntries(format.formatToParts(wall).map(({ type, value }) => [type, value]))
  const shown = Date.parse(`${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}:${part.second}Z`)
  return wall - (shown - wall)
}

/** The token of a question. One of an account goes as Bearer and an API key as Basic, and neither is taken the other way. */
function tokenOf(authorization: string | undefined): string | null {
  const [scheme, value] = (authorization ?? '').split(' ')
  if (scheme === 'Bearer' && value?.startsWith('waka_tok_')) return value
  if (scheme !== 'Basic' || !value) return null
  const key = Buffer.from(value, 'base64').toString('utf8')
  return key.startsWith('waka_tok_') ? null : key
}

/** A length of time the way WakaTime writes it next to the seconds. */
function written(seconds: number) {
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60)]
  return { digital: `${hours}:${String(minutes).padStart(2, '0')}`, hours, minutes, text: hours > 0 ? `${hours} hrs ${minutes} mins` : `${minutes} mins` }
}

const seconds = (whole: number): number => (whole > 0 ? whole + FRACTION : 0)

function named(totals: Record<string, number>, of: number) {
  return Object.entries(totals)
    .sort(([, a], [, b]) => b - a)
    .map(([name, total]) => ({ name, total_seconds: seconds(total), percent: of > 0 ? Math.round((total / of) * 10000) / 100 : 0, ...written(total), seconds: total % 60 }))
}

function summaryOf(date: string, day: CodedDay, timeZone: string) {
  const total = day.spans.reduce((sum, [, length]) => sum + length, 0)
  const projects: Record<string, number> = {}
  for (const [, length, project] of day.spans) projects[project] = (projects[project] ?? 0) + length
  return {
    grand_total: { ...written(total), total_seconds: seconds(total) },
    categories: named(day.categories ?? (total > 0 ? { Coding: total } : {}), total),
    projects: named(projects, total),
    languages: named(day.languages ?? {}, total),
    editors: named(day.editors ?? {}, total),
    operating_systems: named(total > 0 ? { Linux: total } : {}, total),
    dependencies: [],
    machines: [],
    range: {
      date,
      start: new Date(momentOf(date, 0, timeZone)).toISOString(),
      end: new Date(momentOf(date, 86_399, timeZone)).toISOString(),
      text: date,
      timezone: timeZone
    }
  }
}

/**
 * WakaTime with the accounts given, by their tokens, at the moment `clock` says it is. `asked`
 * has every question that came, and `instead` answers in place of an account for as long as it
 * is set: with an answer, or with none at all when it throws.
 */
export function wakaTime(accounts: Record<string, Account>, clock: () => Date = () => new Date()) {
  const stand = {
    /** Tests do not wait between two questions. */
    pauseMs: 0,
    asked: [] as Asked[],
    instead: null as ((question: Asked) => Response | null | Promise<Response | null>) | null,
    async fetch(url: string, init: { headers: Record<string, string>, redirect: string }): Promise<Response> {
      const { pathname, searchParams } = new URL(url)
      const question: Asked = { url, what: pathname.split('/').at(-1) ?? '', query: Object.fromEntries(searchParams), headers: init.headers, redirect: init.redirect }
      stand.asked.push(question)
      const other = await stand.instead?.(question)
      if (other) return other

      const account = accounts[tokenOf(init.headers.Authorization) ?? '']
      if (!account) return refusal(401, 'Unauthorized')
      const timeZone = question.query.timezone ?? 'UTC'
      const today = localDateAt(clock(), timeZone)
      const days = typeof account.days === 'function' ? account.days(today) : account.days
      // Nobody here has seen what it says about a day its plan does not give. This is the number it is said to answer with.
      const tooOld = (date: string) => account.reach !== undefined && date < addDays(today, 1 - account.reach)

      if (pathname === '/api/v1/users/current/summaries') {
        const { start, end } = question.query
        if (account.totals === false) return refusal(403, 'Forbidden')
        if (!start || !end) return refusal(400, 'Missing start or end')
        if (tooOld(start)) return refusal(402, 'Payment Required')
        const data = dateRange(start, end).map((date) => summaryOf(date, days[date] ?? NO_DAY, timeZone))
        const total = data.reduce((sum, day) => sum + day.grand_total.total_seconds, 0)
        return Response.json({
          data,
          cumulative_total: { seconds: total, ...written(Math.floor(total)), decimal: (total / 3600).toFixed(2) },
          daily_average: { holidays: 0, days_including_holidays: data.length, days_minus_holidays: data.length, seconds: Math.floor(total / Math.max(data.length, 1)) },
          start: new Date(momentOf(start, 0, timeZone)).toISOString(),
          end: new Date(momentOf(end, 86_399, timeZone)).toISOString()
        })
      }
      if (pathname === '/api/v1/users/current/durations') {
        const { date } = question.query
        if (account.hours === false) return refusal(403, 'Forbidden')
        if (!date) return refusal(400, 'Missing date')
        if (tooOld(date)) return refusal(402, 'Payment Required')
        return Response.json({
          data: (days[date] ?? NO_DAY).spans.map(([at, length, project]) => ({ project, time: momentOf(date, at, timeZone) / 1000 + FRACTION, duration: seconds(length) })),
          start: new Date(momentOf(date, 0, timeZone)).toISOString(),
          end: new Date(momentOf(date, 86_399, timeZone)).toISOString(),
          timezone: timeZone
        })
      }
      return refusal(404, 'Not Found')
    }
  }
  return stand
}
