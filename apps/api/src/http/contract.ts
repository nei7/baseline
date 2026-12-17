/** Small helpers that keep route definitions short and uniform. */
import { ProblemSchema } from '@baseline/shared'
import type { z } from '@hono/zod-openapi'

export const json = <S extends z.ZodType>(schema: S, description: string) => ({
  description,
  content: { 'application/json': { schema } }
})

export const problem = (description: string) => ({
  description,
  content: { 'application/problem+json': { schema: ProblemSchema } }
})

export const jsonBody = <S extends z.ZodType>(schema: S) => ({
  required: true,
  content: { 'application/json': { schema } }
})

/** Ways every operation can fail. */
export const problems = {
  422: problem('The request does not match the contract'),
  500: problem('Unexpected error')
}

/** The same, for operations that need a logged-in person. */
export const sessionProblems = {
  401: problem('Not logged in'),
  ...problems
}

/** Marks an operation as needing a session, as a cookie or as a token, in the OpenAPI document. */
export const sessionSecurity: Record<string, string[]>[] = [{ session: [] }, { bearer: [] }]
