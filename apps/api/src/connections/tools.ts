/**
 * Every tool of a connection, and the one place that decides whether a connection may use one.
 * None of this is part of the rules of the app's own assistant (assistant/tools.ts): a tool
 * added or reworded here closes no conversation there.
 */
import { localDateAt } from '@baseline/shared'
import { getProfile } from '../account/service'
import type { ToolAnswer } from '../assistant/tools'
import { EDITS } from './edits'
import { READS } from './reads'
import type { Caller } from './service'
import { type Call, type ConnectionTool, refusalOf, refuse } from './tool'
import { WRITES } from './writes'

/** In the order an assistant is shown them: what it reads, what it adds, what it changes. */
export const CONNECTION_TOOLS: readonly ConnectionTool[] = [...READS, ...WRITES, ...EDITS]

/**
 * Whether a connection may use a tool: the part it reads or writes is shared with it, and for
 * adding and for changing the person switched each on by itself.
 */
export function mayUse(caller: Caller, { needs, does }: ConnectionTool): boolean {
  if (needs !== null && !caller.allow[needs]) return false
  return does === 'read' || (does === 'add' ? caller.mayWrite : caller.mayEdit)
}

/** The tools a connection is shown. One it may not use is not among them. */
export const toolsFor = (caller: Caller): ConnectionTool[] => CONNECTION_TOOLS.filter((candidate) => mayUse(caller, candidate))

/** A call for somebody who came with a key: their day and their clock, from their profile. */
export async function callOf(caller: Caller, now: Date = new Date()): Promise<Call> {
  const profile = await getProfile(caller.userId)
  const timeZone = profile?.timeZone ?? 'Europe/Warsaw'
  const dayStartHour = profile?.dayStartHour ?? 0
  return { caller, now, timeZone, dayStartHour, today: localDateAt(now, timeZone, dayStartHour) }
}

/**
 * Runs a tool for a connection. What it may do is checked here again, whatever it was shown, and
 * whatever goes wrong comes back as words, so the model can go on.
 */
export async function callTool(call: Call, name: string, input: unknown): Promise<ToolAnswer> {
  const found = CONNECTION_TOOLS.find((candidate) => candidate.name === name)
  if (!found) return refuse(`There is no tool called ${name}.`)
  if (!mayUse(call.caller, found)) return refuse('The person has not allowed this connection to do that. They can change it in the settings of Baseline, under the assistants they connected.')
  const checked = found.schema.safeParse(input)
  if (!checked.success) return refuse(`The input does not fit: ${checked.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).slice(0, 5).join('; ')}`)
  try {
    return await found.run(call, checked.data)
  } catch (error) {
    const refusal = refusalOf(error)
    if (refusal) return refusal
    console.error(`[connections] tool ${name} failed`, error)
    return refuse('This could not be done right now.')
  }
}
