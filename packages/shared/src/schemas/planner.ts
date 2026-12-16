/** Tasks and events of the planner, and what else falls on the days of a calendar. */
import { z } from 'zod'
import { QUESTIONNAIRE_IDS } from '../content/questionnaires'
import { ENERGY_LEVELS, MAX_REPEAT_INTERVAL, PLANNER_KINDS, PRIORITIES, REPEAT_UNITS } from '../domain/planner'
import { IdSchema, InstantSchema, LocalDateSchema, orNull } from './common'
import { ProgressSchema } from './progress'

/** An hour of the person's own day, `HH:MM`. Never an instant: 7:30 stays 7:30 when clocks change. */
export const TimeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM')

const unique = (values: number[]) => new Set(values).size === values.length

export const RepeatSchema = z
  .object({
    every: z.enum(REPEAT_UNITS),
    /** Every n-th day, week or month. */
    interval: z.number().int().min(1).max(MAX_REPEAT_INTERVAL),
    /** For weeks: the ISO weekdays (1 = Monday). Empty: the weekday of the first day. */
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).refine(unique, 'A weekday can be listed once'),
    /** The last day it can fall on; null when it has no end. */
    until: LocalDateSchema.nullable()
  })
  .refine((repeat) => repeat.every === 'week' || repeat.weekdays.length === 0, { path: ['weekdays'], message: 'Only a weekly rule names weekdays' })
  .meta({ id: 'Repeat' })

/** 0 (none) to 10 (a lot); null while not answered. */
const rating = z.number().int().min(0).max(10).nullable()

/**
 * A task planned as an activity for oneself: how much pleasure and sense of achievement the
 * person expects, and how much there was. Their own record, nothing the app scores.
 */
export const ActivityRatingSchema = z
  .object({ expectPleasure: rating, expectMastery: rating, gotPleasure: rating, gotMastery: rating })
  .meta({ id: 'ActivityRating' })
export type ActivityRating = z.infer<typeof ActivityRatingSchema>

const itemFields = {
  kind: z.enum(PLANNER_KINDS),
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(2000),
  /** The person's own day; null for a task not yet put on a day. */
  date: LocalDateSchema.nullable(),
  time: TimeOfDaySchema.nullable(),
  /** How long it takes: the length of a block that has an hour, an estimate otherwise. */
  durationMin: z.number().int().min(5).max(1440).nullable(),
  priority: z.enum(PRIORITIES),
  energy: z.enum(ENERGY_LEVELS).nullable(),
  repeat: orNull(RepeatSchema),
  /** The person's own day a task was done on; null while it is open. */
  doneDate: LocalDateSchema.nullable(),
  activity: orNull(ActivityRatingSchema)
}

export const PlannerItemInputSchema = z
  .object(itemFields)
  .refine((item) => item.time === null || item.date !== null, { path: ['time'], message: 'An hour needs a day' })
  .refine((item) => item.repeat === null || item.date !== null, { path: ['repeat'], message: 'Repeating needs a first day' })
  .refine((item) => item.kind !== 'event' || item.date !== null, { path: ['date'], message: 'An event needs a day' })
  .refine((item) => item.kind !== 'event' || (item.doneDate === null && item.activity === null), { path: ['kind'], message: 'An event is not ticked off or rated' })
  .meta({ id: 'PlannerItemInput' })
export type PlannerItemInput = z.infer<typeof PlannerItemInputSchema>

export const PlannerItemSchema = z
  .object({
    id: IdSchema,
    ...itemFields,
    /** The first task of a repeating one; null for a task that was not made by repeating. */
    seriesId: IdSchema.nullable(),
    doneAt: InstantSchema.nullable(),
    createdAt: InstantSchema,
    updatedAt: InstantSchema
  })
  .meta({ id: 'PlannerItem' })
export type PlannerItem = z.infer<typeof PlannerItemSchema>

export const PlannerListSchema = z.object({ items: z.array(PlannerItemSchema) }).meta({ id: 'PlannerList' })

export const PlannerItemSavedSchema = z
  .object({
    item: PlannerItemSchema,
    /** The next round of a repeating task, made when this one was done. */
    next: orNull(PlannerItemSchema),
    /** The next round taken back, when a done repeating task was opened again. */
    removedId: IdSchema.nullable(),
    xpGained: z.number().int(),
    progress: ProgressSchema
  })
  .meta({ id: 'PlannerItemSaved' })

/** What the other parts of the app put on the days of a calendar. Read only: each is changed where it lives. */
export const PlannerLayersSchema = z
  .object({
    /** Workouts done, and the days the active plan has a workout for. */
    workouts: z.array(z.object({ date: LocalDateSchema, name: z.string(), done: z.boolean(), workoutId: IdSchema.nullable() })),
    /** The day a questionnaire answered before comes round again. */
    questionnaires: z.array(z.object({ date: LocalDateSchema, questionnaire: z.enum(QUESTIONNAIRE_IDS) }))
  })
  .meta({ id: 'PlannerLayers' })
export type PlannerLayers = z.infer<typeof PlannerLayersSchema>
