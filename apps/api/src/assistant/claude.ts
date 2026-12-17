/** The connection to the Claude API, or none when the server has no key. */
import Anthropic from '@anthropic-ai/sdk'
import { config } from '../config'
import { ApiError } from '../http/errors'

let client: Anthropic | null = config.assistant.apiKey ? new Anthropic({ apiKey: config.assistant.apiKey, baseURL: config.assistant.baseUrl ?? undefined, maxRetries: 2 }) : null

/** Tests answer in place of the API. */
export function replaceClaude(stand: Anthropic | null): void {
  client = stand
}

export const hasClaude = (): boolean => client !== null

export function claude(): Anthropic {
  if (!client) throw new ApiError(503, 'unavailable', 'The assistant is switched off: the server has no ANTHROPIC_API_KEY.')
  return client
}

/**
 * Sent with every call. When the model's safety filter declines a request, the API runs it again
 * on the model Anthropic recommends for that case, inside the same call.
 */
export const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as const
