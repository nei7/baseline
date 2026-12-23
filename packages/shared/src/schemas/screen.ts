/**
 * The time a phone was in use, as the phone sends it: a day at a time, with when it was unlocked
 * and how long each app was in front. Read back as part of a day and of many days (time.ts).
 */
import { z } from 'zod'
import { DAY_S, HOUR_S } from '../domain/time-use'
import { LocalDateSchema } from './common'
import { TrackerInputSchema } from './nights'

/** The most days in one request. A phone remembers only a few days of what it did. */
export const MAX_SCREEN_DAYS = 31

/** The most times a phone can be said to be unlocked in a day, and the most apps of one day. */
export const MAX_SCREEN_SESSIONS = 3000
export const MAX_SCREEN_APPS = 300

const hours = (most: number) => z.array(z.number().int().min(0).max(most)).length(24)

/** A piece of a day on the clock of the person: from `at` seconds after midnight, for `seconds`. */
export const StretchSchema = z
  .object({
    at: z.number().int().min(0).max(DAY_S - 1).describe('Seconds since the midnight of the day, on the clock of the person'),
    seconds: z.number().int().min(1).max(DAY_S)
  })
  .meta({ id: 'Stretch' })

export const ScreenAppInputSchema = z
  .object({
    id: z.string().trim().min(1).max(200).describe('What the phone calls the app, such as its package name. Never shown'),
    name: z.string().trim().min(1).max(100).describe('What the person sees under its icon'),
    seconds: hours(HOUR_S).describe('Seconds in front in each hour on the clock of the person')
  })
  .meta({ id: 'ScreenAppInput' })

export const ScreenDayInputSchema = z
  .object({
    date: LocalDateSchema.describe('A day by the calendar of the person, from midnight'),
    until: z.number().int().min(1).max(DAY_S).describe(`How far into the day the reading goes, in seconds since midnight: ${DAY_S} for a day that is over`),
    unlocks: hours(HOUR_S).describe('How many times the phone was unlocked in each hour'),
    sessions: z.array(StretchSchema).max(MAX_SCREEN_SESSIONS).describe('When the phone was unlocked, in order, none over another and none past `until`. An hour that came twice, when the clocks went back, is one'),
    apps: z.array(ScreenAppInputSchema).max(MAX_SCREEN_APPS).describe('Each app that was in front, once. The home screen is not one of them')
  })
  .superRefine((day, context) => {
    let end = 0
    for (const [index, session] of day.sessions.entries()) {
      if (session.at < end) context.addIssue({ code: 'custom', path: ['sessions', index, 'at'], message: 'Before the end of the one before it' })
      end = session.at + session.seconds
    }
    if (end > day.until) context.addIssue({ code: 'custom', path: ['sessions'], message: 'Past the end of the reading' })
    if (new Set(day.apps.map((app) => app.id)).size !== day.apps.length) context.addIssue({ code: 'custom', path: ['apps'], message: 'The same app twice' })
  })
  .meta({ id: 'ScreenDayInput' })
export type ScreenDayInput = z.infer<typeof ScreenDayInputSchema>

/**
 * What one phone recorded. Sent again it changes nothing. A day is replaced only by a reading
 * that goes at least as far into it: a phone forgets, and a later look at an old day sees less.
 */
export const ScreenInputSchema = z
  .object({
    tracker: TrackerInputSchema,
    days: z
      .array(ScreenDayInputSchema)
      .max(MAX_SCREEN_DAYS)
      .refine((days) => new Set(days.map(({ date }) => date)).size === days.length, 'The same day twice')
  })
  .meta({ id: 'ScreenInput' })
export type ScreenInput = z.infer<typeof ScreenInputSchema>
