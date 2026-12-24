/**
 * Days as a phone and WakaTime record them, and workouts on the clock: for the tests of what a
 * model reads of them. The phone sends its days through the route, the way a phone does. Coding is
 * written straight into the table: reading WakaTime is another module.
 */
import { DAY_S, HOUR_S, newId } from '@baseline/shared'
import { db } from '../src/db/client'
import { codingDays } from '../src/db/schema'
import { exerciseCatalog } from '../src/training/catalog'
import { type Person, as } from './helpers'

export const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }

/** A stretch written with hours and minutes: at(9, 30, 45) begins at 9:30 and lasts 45 minutes. */
export const at = (hour: number, minute: number, minutes: number) => ({ at: hour * HOUR_S + minute * 60, seconds: minutes * 60 })
/** Nothing in any hour but those given. */
export const hours = (values: Record<number, number> = {}): number[] => Array.from({ length: 24 }, (_, hour) => values[hour] ?? 0)

const sent = async (response: Response | Promise<Response>): Promise<void> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
}

interface Phone {
  until?: number
  unlocks?: Record<number, number>
  apps?: { id: string, name: string, seconds: number[] }[]
}
/** What a phone recorded of a day: when it was unlocked, to the end of the day unless said otherwise. */
export const phoneDay = (date: string, sessions: ReturnType<typeof at>[], { until = DAY_S, unlocks = {}, apps = [] }: Phone = {}) => ({ date, until, unlocks: hours(unlocks), sessions, apps })
export const sendScreen = (person: Person, ...days: ReturnType<typeof phoneDay>[]) => sent(as(person).put('/api/v1/screen', { tracker: PHONE, days }))

interface Coded {
  until?: number
  spans?: [number, number, string][] | null
  projects?: { name: string, seconds: number }[]
}
/** A day as WakaTime reports it. */
export const coded = (person: Person, date: string, totalS: number, { until = DAY_S, spans = null, projects = [] }: Coded = {}) =>
  db.insert(codingDays).values({ userId: person.id, localDate: date, until, totalS, spans, projects, languages: [], editors: [], categories: [] })

const SQUAT = exerciseCatalog().exercises.find((exercise) => exercise.key === 'Barbell_Squat')!.id

/** A finished workout with one set done, from one moment of a day to another, by UTC. */
export const train = (person: Person, date: string, from: string, to: string, name = 'Nogi') =>
  sent(
    as(person).put(`/api/v1/workouts/${newId()}`, {
      rev: 1,
      date,
      name,
      startedAt: `${date}T${from}:00.000Z`,
      finishedAt: `${date}T${to}:00.000Z`,
      programId: null,
      programDayId: null,
      bodyweightKg: null,
      note: null,
      exercises: [{ id: newId(), exerciseId: SQUAT, supersetGroup: null, note: null, prescription: null, sets: [{ id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: `${date}T${from}:30.000Z` }] }]
    })
  )
