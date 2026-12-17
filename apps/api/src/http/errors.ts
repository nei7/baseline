/** One error type for the whole API, rendered as RFC 9457 problem+json. */
import type { ErrorCode } from '@baseline/shared'
import type { Context } from 'hono'

export type ProblemStatus = 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 503

export interface Issue {
  path: string
  message: string
}

/** Throw this anywhere below a handler; app.onError turns it into a problem response. */
export class ApiError extends Error {
  constructor(
    readonly status: ProblemStatus,
    readonly code: ErrorCode,
    message: string,
    readonly issues: Issue[] = []
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const TITLES: Record<ErrorCode, string> = {
  validation_error: 'Request validation failed',
  unauthorized: 'Not logged in',
  forbidden: 'Not allowed',
  not_found: 'Not found',
  conflict: 'Conflict with the current state',
  rate_limited: 'Too many requests',
  budget_exceeded: 'Monthly budget used up',
  unavailable: 'Temporarily unavailable',
  internal_error: 'Internal error'
}

/**
 * `detail` is a sentence for developers and logs. The web app shows its own translated text for
 * `code` and uses `issues` to mark form fields.
 */
export function problemResponse(c: Context, status: ProblemStatus, code: ErrorCode, detail: string | null, issues: Issue[] = []) {
  return c.json({ type: `urn:baseline:problem:${code}`, title: TITLES[code], status, code, detail, issues }, status, {
    'Content-Type': 'application/problem+json'
  })
}
