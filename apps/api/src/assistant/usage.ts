/** What the model costs a person, the most it may cost, and what went wrong when it did not answer. */
import Anthropic from '@anthropic-ai/sdk'
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import type { ErrorCode } from '@baseline/shared'
import { and, eq, gte, sql } from 'drizzle-orm'
import { config } from '../config'
import { db } from '../db/client'
import { assistantUsage } from '../db/schema'
import { ApiError } from '../http/errors'
import { costOf } from './prices'

export type Feature = 'chat' | 'summary' | 'leaflet' | 'leaflets_auto' | 'recipes'

/** What this person's use cost since the first of the month, in millionths of a dollar: all of it, or that of one feature. */
export async function spentThisMonth(userId: string, now: Date, feature?: Feature): Promise<number> {
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${assistantUsage.costMicroUsd}), 0)::float` })
    .from(assistantUsage)
    .where(and(eq(assistantUsage.userId, userId), gte(assistantUsage.createdAt, first), feature && eq(assistantUsage.feature, feature)))
  return row?.total ?? 0
}

export async function assertBudget(userId: string, now: Date): Promise<void> {
  if ((await spentThisMonth(userId, now)) >= config.assistant.monthlyBudgetUsd * 1_000_000) throw new ApiError(429, 'budget_exceeded', 'The budget of this month is used up.')
}

export async function recordUsage(userId: string, feature: Feature, message: BetaMessage): Promise<void> {
  await db
    .insert(assistantUsage)
    .values({ messageId: message.id, userId, feature, model: message.model, ...costOf(message.model, message.usage) })
    .onConflictDoNothing()
}

/** What to tell the person. The details are for the log, without a word of the conversation. */
export function failureOf(error: unknown): ErrorCode {
  if (error instanceof ApiError) return error.code
  if (error instanceof Anthropic.APIError) {
    console.error(`[assistant] the model answered ${error.status ?? 'nothing'}: ${error.name} (request ${error.requestID ?? 'unknown'})`)
    if (error instanceof Anthropic.BadRequestError) console.error(`[assistant] ${error.message}`)
    return error instanceof Anthropic.RateLimitError ? 'rate_limited' : 'unavailable'
  }
  console.error('[assistant] an answer failed', error)
  return 'internal_error'
}

/** The same as an error of the API, for an answer that is not streamed. */
export function modelProblem(error: unknown): ApiError {
  const code = failureOf(error)
  return code === 'rate_limited' ? new ApiError(429, code, 'The model is busy.') : new ApiError(503, 'unavailable', 'The model could not be reached.')
}
