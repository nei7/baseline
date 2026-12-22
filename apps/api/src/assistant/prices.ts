/** What a call to the model costs, worked out from the tokens it reports. */
import type { BetaUsage } from '@anthropic-ai/sdk/resources/beta/messages/messages'

/** US dollars per million tokens, which is also millionths of a dollar per token. */
interface Price {
  input: number
  output: number
  cacheRead: number
  /** Writing to the five-minute cache, the only one the app uses. */
  cacheWrite: number
}

/**
 * Price list of the Claude API, read on 2026-12-23. A model that is not here costs as the dearest
 * one. The models a declined request may be handed to have to be here too: Sonnet 5.6 hands it to
 * Sonnet 5.5 or Sonnet 5.
 */
const PRICES: Record<string, Price> = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  'claude-opus-5-6': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-sonnet-5-6': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }
}
const DEAREST: Price = { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 }

/** Haiku charges five times as much for a request with a prompt over this many tokens. */
const HAIKU_LONG_PROMPT = 100_000

interface Tokens {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number | null
  cache_creation_input_tokens: number | null
}

export interface Cost {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  costMicroUsd: number
}

function priceOf(model: string, tokens: Tokens): number {
  const price = PRICES[model] ?? DEAREST
  const read = tokens.cache_read_input_tokens ?? 0
  const written = tokens.cache_creation_input_tokens ?? 0
  const long = model === 'claude-haiku-5-5' && tokens.input_tokens + read + written > HAIKU_LONG_PROMPT ? 5 : 1
  return long * (tokens.input_tokens * price.input + tokens.output_tokens * price.output + read * price.cacheRead + written * price.cacheWrite)
}

/**
 * The cost of one call. When another model stepped in, the call has several attempts, each at
 * its own price; `iterations` lists them all, while the totals cover only the last.
 */
export function costOf(model: string, usage: BetaUsage): Cost {
  const attempts = (usage.iterations ?? []).filter((attempt) => attempt.type === 'message' || attempt.type === 'fallback_message')
  const counted: { model: string, tokens: Tokens }[] = attempts.length > 0 ? attempts.map((attempt) => ({ model: attempt.model ?? model, tokens: attempt })) : [{ model, tokens: usage }]
  const sum = (pick: (tokens: Tokens) => number) => counted.reduce((total, attempt) => total + pick(attempt.tokens), 0)
  return {
    inputTokens: sum((tokens) => tokens.input_tokens),
    outputTokens: sum((tokens) => tokens.output_tokens),
    cacheReadTokens: sum((tokens) => tokens.cache_read_input_tokens ?? 0),
    cacheWriteTokens: sum((tokens) => tokens.cache_creation_input_tokens ?? 0),
    costMicroUsd: Math.ceil(counted.reduce((total, attempt) => total + priceOf(attempt.model, attempt.tokens), 0))
  }
}
