/** What a tool of a connection is made of, and the few things every one of them needs. */
import { ASSISTANT_DATA, type AssistantAllow, type ConnectionData, type LocalDate, diffDays, isLocalDate } from '@baseline/shared'
import type { z } from 'zod'
import type { ToolAnswer, ToolContext } from '../assistant/tools'
import { ApiError } from '../http/errors'
import type { Caller } from './service'

/** One call of a tool: who came, and what day and time it is for the person. */
export interface Call {
  caller: Caller
  /** The person's today, by their clock and the hour their day begins at. */
  today: LocalDate
  now: Date
  timeZone: string
  dayStartHour: number
}

/**
 * read: answers with what the person shared. add: puts something new into the app, or ticks
 * something off. edit: makes something that was there different, and keeps what it was.
 */
export type Does = 'read' | 'add' | 'edit'

export interface ConnectionTool<S extends z.ZodType = z.ZodType> {
  name: string
  /** What the person's assistant shows them when it asks whether to call the tool, so in Polish. */
  title: string
  /** For the model. */
  description: string
  schema: S
  /** The switch that has to be on. */
  needs: ConnectionData | null
  does: Does
  run: (call: Call, input: z.output<S>) => Promise<ToolAnswer>
}

export const tool = <S extends z.ZodType>(definition: ConnectionTool<S>): ConnectionTool => definition as unknown as ConnectionTool

export const say = (value: unknown): ToolAnswer => ({ content: typeof value === 'string' ? value : JSON.stringify(value) })
export const refuse = (content: string): ToolAnswer => ({ content, isError: true })

/** The call as a tool of the app's own assistant takes it: the same parts, and the ids a connection needs to tick off and change. */
export const appContext = ({ caller, today }: Call): ToolContext => ({
  userId: caller.userId,
  today,
  allow: Object.fromEntries(ASSISTANT_DATA.map((part) => [part, caller.allow[part]])) as AssistantAllow,
  ids: true
})

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** A model may make an id up, and what it makes up may not even be one: the database is asked only about real ones. */
export const isId = (value: string): boolean => UUID.test(value)

/** Why a pair of days cannot be asked about, or null. */
export function rangeProblem(from: string, to: string, most: number): string | null {
  if (!isLocalDate(from) || !isLocalDate(to)) return 'Days are written as YYYY-MM-DD.'
  if (from > to) return 'The first day is after the last.'
  if (diffDays(from, to) >= most) return `At most ${most} days at a time.`
  return null
}

/** Why something cannot be written down on a day, or null. Nothing is written ahead, and nothing far back. */
export function dayProblem(date: string, today: LocalDate, back: number): string | null {
  if (!isLocalDate(date)) return 'Days are written as YYYY-MM-DD.'
  if (date > today) return `That day has not come yet: today is ${today}.`
  if (diffDays(date, today) > back) return `At most ${back} days back.`
  return null
}

/** What a service refused with, in words a model can act on. Anything else is not for it to hear. */
export function refusalOf(error: unknown): ToolAnswer | null {
  if (!(error instanceof ApiError) || error.status >= 500) return null
  const where = error.issues.map((issue) => `${issue.path}: ${issue.message}`).slice(0, 5).join('; ')
  return refuse(`Nothing was written. ${error.message}${where ? ` (${where})` : ''}`)
}

/** What does not fit a schema, the same way. */
export const misfit = (error: z.ZodError): ToolAnswer =>
  refuse(`Nothing was written. ${error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).slice(0, 5).join('; ')}`)

/** The hour on the person's clock. */
export const clockAt = (moment: Date, timeZone: string): string => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(moment)
