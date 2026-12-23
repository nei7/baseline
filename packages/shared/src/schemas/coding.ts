/**
 * The link with WakaTime, which counts the time spent in an editor. The person pastes a token of
 * their own account; the server keeps it sealed and reads the days with it. The token never
 * comes back in an answer.
 */
import { z } from 'zod'
import { InstantSchema, LocalDateSchema } from './common'

/**
 * Why the last reading did not work.
 * token        WakaTime did not take the token
 * rights       the token may not read what was asked for
 * busy         WakaTime asked to wait
 * unreachable  no answer, or one that made no sense
 */
export const CODING_PROBLEMS = ['token', 'rights', 'busy', 'unreachable'] as const
export type CodingProblem = (typeof CODING_PROBLEMS)[number]

export const CodingLinkSchema = z
  .object({
    linked: z.boolean().describe('A token is kept and days are read with it'),
    hours: z.boolean().describe('The token lets the hours of a day be read. false: only the total of each day, so nothing can be said of when'),
    // A plain word, so that a reason added later is not a value an older app cannot read.
    problem: z.string().nullable().describe('Why the last reading did not work: one of CODING_PROBLEMS. null: it worked, or nothing was read yet'),
    lastAt: InstantSchema.nullable().describe('When days were last read. null: never'),
    days: z.number().int().describe('How many days there is anything for'),
    firstDay: LocalDateSchema.nullable(),
    lastDay: LocalDateSchema.nullable()
  })
  .meta({ id: 'CodingLink' })
export type CodingLink = z.infer<typeof CodingLinkSchema>

export const CodingLinkInputSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(8)
      .max(300)
      .regex(/^[\x21-\x7e]+$/, 'A token has no spaces and only plain characters')
      .describe('A token of the WakaTime account of the person. Kept sealed; never shown again')
  })
  .meta({ id: 'CodingLinkInput' })
export type CodingLinkInput = z.infer<typeof CodingLinkInputSchema>
