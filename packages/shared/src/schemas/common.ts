/**
 * Building blocks every part of the contract uses.
 *
 * Naming: a schema that should appear as a named component in the OpenAPI document (and so as a
 * named type in the generated client) carries `.meta({ id: 'Name' })`. That is plain Zod, so this
 * package does not depend on the HTTP framework.
 */
import { z } from 'zod'
import { isLocalDate, isTimeZone } from '../dates'

/**
 * A named schema or null. Use this instead of `.nullable()` on a schema that has an id: the
 * OpenAPI generator turns `.nullable()` on a named schema into a wrong type, and a union into the
 * correct `anyOf: [$ref, null]`.
 */
export const orNull = <S extends z.ZodType>(schema: S) => z.union([schema, z.null()])

/** A client-generated UUID (v7 in practice; any RFC variant is accepted). */
export const IdSchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'Expected a lowercase UUID')

/** A calendar day in the person's own time zone. */
export const LocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date as YYYY-MM-DD')
  .refine(isLocalDate, 'This day does not exist in the calendar')

/** An IANA time zone name, for example Europe/Warsaw. */
export const TimeZoneSchema = z.string().min(1).max(64).refine(isTimeZone, 'Unknown time zone')

/** An instant, as an ISO 8601 string with an offset. */
export const InstantSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/, 'Expected an ISO 8601 timestamp')

export const LOCALES = ['pl', 'en'] as const
export const LocaleSchema = z.enum(LOCALES)
export type Locale = z.infer<typeof LocaleSchema>

/**
 * Machine-readable reasons a request can fail. The web app translates the code; the `detail`
 * sentence of a problem response is for developers and logs.
 */
export const ERROR_CODES = [
  'validation_error',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'rate_limited',
  'budget_exceeded',
  'unavailable',
  'internal_error'
] as const
export const ErrorCodeSchema = z.enum(ERROR_CODES)
export type ErrorCode = z.infer<typeof ErrorCodeSchema>

/** RFC 9457 problem details, the body of every error response. */
export const ProblemSchema = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    code: ErrorCodeSchema,
    detail: z.string().nullable(),
    issues: z.array(z.object({ path: z.string(), message: z.string() }))
  })
  .meta({ id: 'Problem' })
export type Problem = z.infer<typeof ProblemSchema>
