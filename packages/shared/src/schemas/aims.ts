/** The aims a person sets for their days and weeks, and where each stands. */
import { z } from 'zod'
import { AIM_KINDS, AIM_PERIODS } from '../domain/aims'
import { LocalDateSchema } from './common'
import { AreaSchema } from './progress'

/** Not a named type: the generator of the phone's types takes only objects and unions by name. */
export const AimKindSchema = z.enum(AIM_KINDS)

/** What the number of each aim may be is checked by aimAmountProblem: it differs by kind, and the kind is in the address. */
export const AimInputSchema = z
  .object({
    date: LocalDateSchema.describe('The day of the person it holds from. Days before it stay as they were'),
    active: z.boolean().describe('false: the aim is put away from that day on. What it earned stays'),
    amount: z
      .number()
      .nullable()
      .describe('Hours for sleep_hours, minutes since midnight for bedtime, steps, workouts or days of a week. null for protein and energy, which go by the target of the food diary')
  })
  .meta({ id: 'AimInput' })
export type AimInput = z.infer<typeof AimInputSchema>

export const AimSchema = z
  .object({
    kind: AimKindSchema,
    period: z.enum(AIM_PERIODS).describe('week: from Monday to Sunday'),
    area: AreaSchema,
    active: z.boolean(),
    amount: z.number().nullable().describe('The number the person set. null: none, or the aim has none of its own'),
    value: z.number().nullable().describe('How far it is on the day or in the week asked for, in the unit of the aim. For bedtime, minutes since noon. null: nothing to go by yet'),
    target: z.number().nullable().describe('What that is measured against, in the same unit. null: not set, or the food diary has no target for the day'),
    met: z.boolean().describe('Never true for an aim that is not active. Energy is met only once the day is over'),
    xp: z.number().int().describe('What meeting it earns')
  })
  .meta({ id: 'Aim' })
export type Aim = z.infer<typeof AimSchema>

export const AimsSchema = z
  .object({
    date: LocalDateSchema,
    items: z.array(AimSchema).describe('Every kind of aim, in a fixed order, whether the person set it or not')
  })
  .meta({ id: 'Aims' })
export type Aims = z.infer<typeof AimsSchema>
