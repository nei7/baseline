import { isProblem, type Schemas } from '@baseline/api-client'

export type ProblemCode = Schemas['Problem']['code'] | 'network' | 'unknown'

/**
 * What a failed call to the API throws. `code` is the stable reason; the text shown to the person
 * comes from the translations (`errors.<code>`), never from the server's own sentence.
 */
export class ApiProblem extends Error {
  constructor(
    readonly code: ProblemCode,
    readonly status: number,
    readonly issues: Schemas['Problem']['issues'] = [],
    detail?: string | null
  ) {
    super(detail ?? code)
    this.name = 'ApiProblem'
  }
}

/** The key of the message for anything a call may throw. */
export function problemMessageKey(error: unknown): string {
  return `errors.${error instanceof ApiProblem ? error.code : 'unknown'}`
}

interface FetchResult<T> {
  data?: T
  error?: unknown
  response: Response
}

/** Turns the `{ data, error }` of the typed client into the data, or throws an ApiProblem. */
export async function unwrap<T>(call: Promise<FetchResult<T>>): Promise<T> {
  let result: FetchResult<T>
  try {
    result = await call
  } catch {
    // fetch itself failed: no connection, or the server is down.
    throw new ApiProblem('network', 0)
  }
  if (result.error !== undefined || result.data === undefined) {
    if (isProblem(result.error)) throw new ApiProblem(result.error.code, result.error.status, result.error.issues, result.error.detail)
    throw new ApiProblem('unknown', result.response.status)
  }
  return result.data
}
