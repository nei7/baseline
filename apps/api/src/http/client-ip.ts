/** The address of the caller, for rate limits. */
import type { Context } from 'hono'
import { config } from '../config'

/**
 * Behind a proxy the connection always comes from the proxy, so the caller is read from
 * X-Forwarded-For: the entry `trustedProxyHops` places from the end. Anything before it the
 * caller could have typed themselves.
 */
export function clientIp(c: Context): string {
  if (config.trustedProxyHops > 0) {
    const forwarded = (c.req.header('x-forwarded-for') ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
    const fromProxy = forwarded.at(-config.trustedProxyHops)
    if (fromProxy) return fromProxy
  }
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming
  return incoming?.socket?.remoteAddress ?? 'unknown'
}
