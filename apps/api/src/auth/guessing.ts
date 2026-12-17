/**
 * Slows down guessing passwords. Only failures count, so logging in correctly is never refused,
 * however often: a mistyped password or two are forgotten with the first right one.
 */
import type { Context, Next } from 'hono'
import { clientIp } from '../http/client-ip'
import { problemResponse } from '../http/errors'

export interface Failures {
  blocked: (key: string) => boolean
  fail: (key: string) => void
  clear: (key: string) => void
}

/** Counts failures per key over a sliding window, in memory: a restart forgets them, which is fine. */
export function countFailures(limit: number, windowMs: number, clock: () => number = Date.now): Failures {
  const failures = new Map<string, number[]>()
  const recent = (key: string) => (failures.get(key) ?? []).filter((at) => clock() - at < windowMs)
  return {
    blocked: (key) => recent(key).length >= limit,
    fail: (key) => {
      failures.set(key, [...recent(key), clock()])
      if (failures.size > 10_000) for (const other of failures.keys()) if (recent(other).length === 0) failures.delete(other)
    },
    clear: (key) => void failures.delete(key)
  }
}

const QUARTER = 15 * 60_000
/** One address may be a whole household or office. */
const perAddress = countFailures(30, QUARTER)
/** One account: many addresses together get no more tries than one. */
const perAccount = countFailures(10, QUARTER)

/** In front of the login route. */
export async function slowDownGuessing(c: Context, next: Next) {
  const body: unknown = await c.req.raw.clone().json().catch(() => null)
  const email = typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const address = clientIp(c)
  if (perAddress.blocked(address) || perAccount.blocked(email)) return problemResponse(c, 429, 'rate_limited', 'Too many failed attempts. Try again in a quarter of an hour.')
  await next()
  if (c.res.status === 401) {
    perAddress.fail(address)
    perAccount.fail(email)
  } else if (c.res.ok) perAccount.clear(email)
}

/** The same for confirming a password while logged in. */
export const confirmations = countFailures(5, QUARTER)
