import { describe, expect, it } from 'vitest'
import { type CodingUse, NO_RULE_DAY, type RuleDay, type RuleHabit, type ScreenUse, countOf, ruleStanding } from '../src/domain/rule-counts'
import { DAY_S, HOUR_S, type Stretch } from '../src/domain/time-use'
import type { HabitCondition, HabitKind } from '../src/schemas/habits'

/** A stretch written with hours and minutes: at(9, 30, 45) begins at 9:30 and lasts 45 minutes. */
const at = (hour: number, minute: number, minutes: number): Stretch => ({ at: hour * HOUR_S + minute * 60, seconds: minutes * 60 })

const day = (more: Partial<RuleDay> = {}): RuleDay => ({ ...NO_RULE_DAY, ...more })

/** A day of the phone from its sessions, read to `until`. Every session is one unlock in the hour it begins in. */
const screen = (sessions: Stretch[], until = DAY_S, apps: ScreenUse['apps'] = []): ScreenUse => {
  const unlocks = Array.from({ length: 24 }, () => 0)
  for (const session of sessions) unlocks[Math.floor(session.at / HOUR_S)]!++
  return { until, sessions, unlocks, apps }
}

/** An app that was in front for so many minutes in each of the hours given. */
const app = (id: string, minutes: Record<number, number>) => ({ id, seconds: Array.from({ length: 24 }, (_, hour) => (minutes[hour] ?? 0) * 60) })

const coding = (spans: (Stretch & { project: string })[] | null, more: Partial<CodingUse> = {}): CodingUse => {
  const totals = new Map<string, number>()
  for (const span of spans ?? []) totals.set(span.project, (totals.get(span.project) ?? 0) + span.seconds)
  return { until: DAY_S, seconds: [...totals.values()].reduce((sum, value) => sum + value, 0), spans, projects: [...totals].map(([name, seconds]) => ({ name, seconds })), ...more }
}
const span = (project: string, hour: number, minute: number, minutes: number) => ({ ...at(hour, minute, minutes), project })

const habit = (kind: HabitKind, all: HabitCondition[], more: Partial<RuleHabit> & { weekly?: boolean } = {}): RuleHabit => ({
  kind,
  target: more.target ?? null,
  minimalTarget: more.minimalTarget ?? null,
  rule: { weekly: more.weekly ?? false, all }
})

describe('countOf', () => {
  it('counts workouts, also only those that began between two hours', () => {
    const trained = day({ workouts: [at(7, 0, 60), at(18, 30, 45)] })
    expect(countOf({ of: 'workouts' }, trained, null)).toEqual({ value: 2, final: true })
    expect(countOf({ of: 'workouts', from: 5, to: 9 }, trained, null)).toEqual({ value: 1, final: true })
    expect(countOf({ of: 'workout_minutes' }, trained, null)).toEqual({ value: 105, final: true })
    expect(countOf({ of: 'workout_minutes', from: 18, to: 19 }, trained, null)).toEqual({ value: 30, final: true })
    // A day without a workout has none, and that is known.
    expect(countOf({ of: 'workouts' }, day(), null)).toEqual({ value: 0, final: true })
  })

  it('counts a workout that reaches out of its day as of that day', () => {
    const late = day({ workouts: [{ at: 23 * HOUR_S + 1800, seconds: HOUR_S }] })
    expect(countOf({ of: 'workout_minutes' }, late, null).value).toBe(60)
    expect(countOf({ of: 'workout_minutes', from: 22, to: 24 }, late, null).value).toBe(30)
  })

  it('is not final while the day, or the hours asked about, go on', () => {
    const noon = day({ passed: 12 * HOUR_S, workouts: [at(7, 0, 60)] })
    expect(countOf({ of: 'workouts' }, noon, null)).toEqual({ value: 1, final: false })
    expect(countOf({ of: 'workouts', from: 5, to: 9 }, noon, null)).toEqual({ value: 1, final: true })
    expect(countOf({ of: 'workouts', from: 5, to: 13 }, noon, null)).toEqual({ value: 1, final: false })
  })

  it('takes sleep as it is known, and the journal by kinds', () => {
    expect(countOf({ of: 'sleep_hours' }, day({ sleepHours: 7.4 }), null)).toEqual({ value: 7.4, final: true })
    expect(countOf({ of: 'sleep_hours' }, day(), null)).toEqual({ value: null, final: false })
    const written = day({ journalKinds: ['morning', 'evening', 'evening'] })
    expect(countOf({ of: 'journal' }, written, null).value).toBe(3)
    expect(countOf({ of: 'journal', only: ['evening'] }, written, null).value).toBe(2)
    expect(countOf({ of: 'journal', only: ['woop'] }, written, null).value).toBe(0)
  })

  it('adds up the steps of the hours asked about, and knows nothing without a tracker', () => {
    const steps = Array.from({ length: 24 }, (_, hour) => (hour === 3 ? null : hour >= 8 && hour < 20 ? 500 : 0))
    expect(countOf({ of: 'steps' }, day({ steps }), null).value).toBe(6000)
    expect(countOf({ of: 'steps', from: 8, to: 12 }, day({ steps }), null).value).toBe(2000)
    expect(countOf({ of: 'steps' }, day(), null)).toEqual({ value: null, final: false })
  })

  it('counts the phone in minutes: all of it, between hours, or in some apps', () => {
    const phone = day({ screen: screen([at(8, 0, 20), at(12, 50, 20), at(21, 0, 30)], DAY_S, [app('feed', { 8: 15, 21: 30 }), app('mail', { 12: 10, 13: 5 })]) })
    expect(countOf({ of: 'screen_minutes' }, phone, null)).toEqual({ value: 70, final: true })
    expect(countOf({ of: 'screen_minutes', from: 12, to: 13 }, phone, null).value).toBe(10)
    expect(countOf({ of: 'screen_minutes', only: ['feed'] }, phone, null).value).toBe(45)
    expect(countOf({ of: 'screen_minutes', only: ['feed', 'mail'], from: 6, to: 13 }, phone, null).value).toBe(25)
    expect(countOf({ of: 'screen_minutes', only: ['other'] }, phone, null).value).toBe(0)
    expect(countOf({ of: 'unlocks' }, phone, null)).toEqual({ value: 3, final: true })
    expect(countOf({ of: 'unlocks', from: 9, to: 24 }, phone, null).value).toBe(2)
  })

  it('has no minutes of the phone, not zero of them, on a day the phone was not read', () => {
    expect(countOf({ of: 'screen_minutes' }, day(), null)).toEqual({ value: null, final: false })
    expect(countOf({ of: 'unlocks' }, day(), null)).toEqual({ value: null, final: false })
  })

  it('is final for the phone only as far as its reading goes', () => {
    const afternoon = day({ passed: 15 * HOUR_S, screen: screen([at(8, 0, 20)], 15 * HOUR_S) })
    expect(countOf({ of: 'screen_minutes' }, afternoon, null)).toEqual({ value: 20, final: false })
    expect(countOf({ of: 'screen_minutes', from: 6, to: 12 }, afternoon, null)).toEqual({ value: 20, final: true })
    // The clock says the day is over, the phone was read only up to 15:00.
    expect(countOf({ of: 'screen_minutes' }, { ...afternoon, passed: DAY_S }, null).final).toBe(false)
  })

  it('counts a window over midnight from the evening before to the morning of the day', () => {
    const evening = day({ screen: screen([at(21, 30, 60), at(23, 30, 30)]) })
    const morning = day({ passed: 9 * HOUR_S, screen: screen([at(0, 0, 10), at(5, 50, 20)], 9 * HOUR_S) })
    // 22:00-22:30 and 23:30-24:00 of the evening, 0:00-0:10 and 5:50-6:00 of the morning.
    expect(countOf({ of: 'screen_minutes', from: 22, to: 6 }, morning, evening)).toEqual({ value: 80, final: true })
    expect(countOf({ of: 'unlocks', from: 22, to: 6 }, morning, evening).value).toBe(3)
    // Without the evening the whole is not known.
    expect(countOf({ of: 'screen_minutes', from: 22, to: 6 }, morning, null)).toEqual({ value: null, final: false })
    expect(countOf({ of: 'screen_minutes', from: 22, to: 6 }, morning, day())).toEqual({ value: null, final: false })
    // And it is not final before the morning is read to its end.
    expect(countOf({ of: 'screen_minutes', from: 22, to: 6 }, { ...morning, screen: screen([at(0, 0, 10)], 3 * HOUR_S) }, evening)).toEqual({ value: 70, final: false })
  })

  it('rounds minutes once, after adding up', () => {
    const evening = day({ screen: screen([{ at: 23 * HOUR_S, seconds: 40 }]) })
    const morning = day({ screen: screen([{ at: 0, seconds: 40 }]) })
    expect(countOf({ of: 'screen_minutes', from: 22, to: 6 }, morning, evening).value).toBe(1)
  })

  it('counts the phone before falling asleep and after waking up', () => {
    const evening = day({ screen: screen([at(22, 50, 30), at(23, 40, 5)]) })
    const morning = day({ passed: 10 * HOUR_S, night: { from: -15 * 60, to: 7 * HOUR_S }, screen: screen([at(7, 5, 10), at(8, 0, 30)], 10 * HOUR_S) })
    // Asleep at 23:45: the hour before holds 22:50-23:20 and 23:40-23:45.
    expect(countOf({ of: 'screen_minutes', near: 'bedtime', within: 60 }, morning, evening)).toEqual({ value: 35, final: true })
    expect(countOf({ of: 'screen_minutes', near: 'bedtime', within: 10 }, morning, evening).value).toBe(5)
    expect(countOf({ of: 'screen_minutes', near: 'waking', within: 30 }, morning, evening)).toEqual({ value: 10, final: true })
    expect(countOf({ of: 'screen_minutes', near: 'waking', within: 90 }, morning, evening).value).toBe(40)
    // No night, or no reading of the evening: nothing to go by.
    expect(countOf({ of: 'screen_minutes', near: 'bedtime', within: 60 }, { ...morning, night: null }, evening).value).toBeNull()
    expect(countOf({ of: 'screen_minutes', near: 'bedtime', within: 60 }, morning, null).value).toBeNull()
    // A night that began after midnight has its hour before in the day itself.
    const late = day({ night: { from: HOUR_S, to: 8 * HOUR_S }, screen: screen([at(0, 20, 30)]) })
    expect(countOf({ of: 'screen_minutes', near: 'bedtime', within: 30 }, late, null)).toEqual({ value: 20, final: true })
  })

  it('counts coding: the total, a project, or what falls between hours', () => {
    const coded = day({ coding: coding([span('app', 9, 0, 90), span('site', 10, 0, 30), span('app', 14, 0, 60)]) })
    expect(countOf({ of: 'coding_minutes' }, coded, null)).toEqual({ value: 180, final: true })
    expect(countOf({ of: 'coding_minutes', only: ['site'] }, coded, null).value).toBe(30)
    // Two projects open at once between 10:00 and 10:30 are half an hour, not an hour.
    expect(countOf({ of: 'coding_minutes', from: 9, to: 12 }, coded, null).value).toBe(90)
    expect(countOf({ of: 'coding_minutes', from: 9, to: 12, only: ['site'] }, coded, null).value).toBe(30)
    expect(countOf({ of: 'coding_minutes' }, day(), null).value).toBeNull()
  })

  it('knows the total of a day whose hours cannot be read, and nothing of when', () => {
    const total = day({ coding: coding(null, { seconds: 7200, projects: [{ name: 'app', seconds: 7200 }] }) })
    expect(countOf({ of: 'coding_minutes' }, total, null).value).toBe(120)
    expect(countOf({ of: 'coding_minutes', only: ['app'] }, total, null).value).toBe(120)
    expect(countOf({ of: 'coding_minutes', from: 9, to: 12 }, total, null).value).toBeNull()
    expect(countOf({ of: 'focus_minutes' }, { ...total, screen: screen([]) }, null).value).toBeNull()
  })

  it('counts focus only with both the editor and the phone', () => {
    const spans = [span('app', 9, 0, 120)]
    expect(countOf({ of: 'focus_minutes' }, day({ coding: coding(spans), screen: screen([at(10, 0, 10)]) }), null)).toEqual({ value: 110, final: true })
    expect(countOf({ of: 'focus_minutes', from: 9, to: 10 }, day({ coding: coding(spans), screen: screen([at(10, 0, 10)]) }), null).value).toBe(60)
    expect(countOf({ of: 'focus_minutes' }, day({ coding: coding(spans) }), null).value).toBeNull()
    // Read only up to 9:40: what lies past it is not known to be unbroken.
    expect(countOf({ of: 'focus_minutes' }, day({ coding: coding(spans), screen: screen([], 9 * HOUR_S + 2400) }), null)).toEqual({ value: 40, final: false })
  })

  it('counts food: protein, a day with something written down, and energy within the target once the day is over', () => {
    const target = { kcal: 2000, proteinG: 120 }
    expect(countOf({ of: 'protein' }, day({ eaten: { kcal: 1900, proteinG: 118.6 } }), null)).toEqual({ value: 119, final: true })
    expect(countOf({ of: 'protein' }, day(), null).value).toBeNull()
    expect(countOf({ of: 'food_logged' }, day({ eaten: { kcal: 300, proteinG: 10 } }), null).value).toBe(1)
    expect(countOf({ of: 'food_logged' }, day(), null)).toEqual({ value: 0, final: true })
    expect(countOf({ of: 'energy_on_target' }, day({ eaten: { kcal: 2100, proteinG: 0 }, target }), null)).toEqual({ value: 1, final: true })
    expect(countOf({ of: 'energy_on_target' }, day({ eaten: { kcal: 2300, proteinG: 0 }, target }), null).value).toBe(0)
    // Below the band is not within it: eating less is never what is kept.
    expect(countOf({ of: 'energy_on_target' }, day({ eaten: { kcal: 1500, proteinG: 0 }, target }), null).value).toBe(0)
    expect(countOf({ of: 'energy_on_target' }, day({ target }), null).value).toBe(0)
    // A day still going, or without a target, has nothing to say.
    expect(countOf({ of: 'energy_on_target' }, day({ passed: 20 * HOUR_S, eaten: { kcal: 2000, proteinG: 0 }, target }), null).value).toBeNull()
    expect(countOf({ of: 'energy_on_target' }, day({ eaten: { kcal: 2000, proteinG: 0 } }), null).value).toBeNull()
  })

  it('knows nothing of a source it does not know', () => {
    expect(countOf({ of: 'heart_rate', least: 1 }, day(), null)).toEqual({ value: null, final: false })
  })
})

describe('ruleStanding of a yes/no habit', () => {
  it('is kept when every condition holds', () => {
    const rule = habit('boolean', [{ of: 'workouts', least: 1 }, { of: 'sleep_hours', least: 7 }])
    expect(ruleStanding(rule, [day({ workouts: [at(7, 0, 60)], sleepHours: 7.5 })], null)).toEqual({ parts: [{ value: 1, final: true }, { value: 7.5, final: true }], value: null, final: true, status: 'done' })
    expect(ruleStanding(rule, [day({ workouts: [at(7, 0, 60)], sleepHours: 6 })], null).status).toBeNull()
    expect(ruleStanding(rule, [day({ workouts: [at(7, 0, 60)] })], null).status).toBeNull()
  })

  it('carries the number of its one condition', () => {
    expect(ruleStanding(habit('boolean', [{ of: 'sleep_hours', least: 7 }]), [day({ sleepHours: 7.5 })], null)).toMatchObject({ value: 7.5, status: 'done' })
  })

  it('says at most only once the reading is final, and past the limit at once', () => {
    const rule = habit('boolean', [{ of: 'screen_minutes', most: 60 }])
    const quiet = [at(8, 0, 20)]
    expect(ruleStanding(rule, [day({ passed: 15 * HOUR_S, screen: screen(quiet, 15 * HOUR_S) })], null)).toMatchObject({ value: 20, final: false, status: null })
    expect(ruleStanding(rule, [day({ screen: screen(quiet) })], null)).toMatchObject({ value: 20, final: true, status: 'done' })
    expect(ruleStanding(rule, [day({ passed: 15 * HOUR_S, screen: screen([at(8, 0, 90)], 15 * HOUR_S) })], null)).toMatchObject({ value: 90, final: false, status: 'missed' })
    // A day the phone was not read is not a day without the phone.
    expect(ruleStanding(rule, [day()], null)).toMatchObject({ value: null, status: null })
  })

  it('is missed when one of several conditions is past its limit, whatever the others say', () => {
    const rule = habit('boolean', [{ of: 'coding_minutes', from: 6, to: 12, least: 60 }, { of: 'unlocks', from: 6, to: 12, most: 2 }])
    const morning = coding([span('app', 8, 0, 90)])
    expect(ruleStanding(rule, [day({ coding: morning, screen: screen([at(9, 0, 1), at(13, 0, 1)]) })], null).status).toBe('done')
    expect(ruleStanding(rule, [day({ coding: morning, screen: screen([at(7, 0, 1), at(8, 0, 1), at(9, 0, 1)]) })], null).status).toBe('missed')
    // The hours are over at noon: the afternoon does not have to be read first.
    expect(ruleStanding(rule, [day({ passed: 13 * HOUR_S, coding: { ...morning, until: 13 * HOUR_S }, screen: screen([at(9, 0, 1)], 13 * HOUR_S) })], null).status).toBe('done')
  })
})

describe('ruleStanding of a habit with an amount', () => {
  it('takes what the rule counted as the amount, against the target of the day', () => {
    const steps = (count: number) => day({ steps: Array.from({ length: 24 }, (_, hour) => (hour === 12 ? count : 0)) })
    const rule = habit('quantity', [{ of: 'steps' }], { target: 8000, minimalTarget: 4000 })
    expect(ruleStanding(rule, [steps(9000)], null)).toMatchObject({ value: 9000, status: 'done' })
    expect(ruleStanding(rule, [steps(5000)], null)).toMatchObject({ value: 5000, status: 'minimal' })
    expect(ruleStanding(rule, [steps(1200)], null)).toMatchObject({ value: 1200, status: 'partial' })
    expect(ruleStanding(rule, [steps(0)], null)).toMatchObject({ value: 0, status: null })
    expect(ruleStanding(rule, [day()], null)).toMatchObject({ value: null, status: null })
    expect(ruleStanding({ ...rule, minimalTarget: null }, [steps(5000)], null).status).toBe('partial')
  })

  it('keeps a limit only once the reading is final', () => {
    const rule = habit('limit', [{ of: 'screen_minutes' }], { target: 120 })
    expect(ruleStanding(rule, [day({ passed: 18 * HOUR_S, screen: screen([at(8, 0, 60)], 18 * HOUR_S) })], null)).toMatchObject({ value: 60, status: null })
    expect(ruleStanding(rule, [day({ screen: screen([at(8, 0, 60)]) })], null)).toMatchObject({ value: 60, status: 'done' })
    expect(ruleStanding(rule, [day({ screen: screen([at(8, 0, 120)]) })], null).status).toBe('done')
    expect(ruleStanding(rule, [day({ passed: 18 * HOUR_S, screen: screen([at(8, 0, 121)], 18 * HOUR_S) })], null)).toMatchObject({ value: 121, status: 'missed' })
    expect(ruleStanding(rule, [day()], null).status).toBeNull()
    // A limit of zero is kept by a day read to its end with nothing in it.
    expect(ruleStanding({ ...rule, target: 0 }, [day({ screen: screen([]) })], null).status).toBe('done')
  })
})

describe('ruleStanding of a rule over a week', () => {
  const trained = day({ workouts: [at(18, 0, 60)] })
  const rest = day()

  it('adds up from Monday and logs the one day the sum got there', () => {
    const rule = habit('boolean', [{ of: 'workouts', least: 3 }], { weekly: true })
    const week = [trained, rest, trained, rest, trained, trained, rest]
    const statuses = week.map((_, index) => ruleStanding(rule, week.slice(0, index + 1), null).status)
    expect(statuses).toEqual([null, null, null, null, 'done', null, null])
    expect(ruleStanding(rule, week.slice(0, 6), null).parts).toEqual([{ value: 4, final: false }])
    expect(ruleStanding(rule, week, null).parts).toEqual([{ value: 4, final: true }])
  })

  it('counts yes or no in days', () => {
    const logged = day({ eaten: { kcal: 2000, proteinG: 100 } })
    const rule = habit('boolean', [{ of: 'food_logged', least: 2 }], { weekly: true })
    expect([logged, rest, logged].map((_, index, week) => ruleStanding(rule, week.slice(0, index + 1), null).status)).toEqual([null, null, 'done'])
  })

  it('reaches the target of a habit with an amount once, without part logs on the way', () => {
    const coded = (minutes: number) => day({ coding: coding([span('app', 9, 0, minutes)]) })
    const rule = habit('duration', [{ of: 'coding_minutes' }], { target: 300, weekly: true })
    const week = [coded(120), coded(120), coded(120), coded(120)]
    expect(week.map((_, index) => ruleStanding(rule, week.slice(0, index + 1), null))).toMatchObject([
      { value: 120, status: null },
      { value: 240, status: null },
      { value: 360, status: 'done' },
      { value: 480, status: null }
    ])
  })

  it('can say at most only on the Sunday, with every day read, and past the limit on the day it happened', () => {
    const phone = (minutes: number, until = DAY_S) => day({ screen: screen([at(8, 0, minutes)], until) })
    const rule = habit('limit', [{ of: 'screen_minutes' }], { target: 600, weekly: true })
    const quiet = Array.from({ length: 7 }, () => phone(60))
    expect(quiet.map((_, index) => ruleStanding(rule, quiet.slice(0, index + 1), null).status)).toEqual([null, null, null, null, null, null, 'done'])
    // A Sunday still going says nothing yet.
    expect(ruleStanding(rule, [...quiet.slice(0, 6), { ...phone(60, 12 * HOUR_S), passed: 12 * HOUR_S }], null)).toMatchObject({ value: 420, final: false, status: null })
    // A day that was not read leaves the week without a verdict.
    expect(ruleStanding(rule, [...quiet.slice(0, 6), rest], null)).toMatchObject({ value: 360, final: false, status: null })
    const loud = [phone(300), phone(250), phone(100), phone(60)]
    expect(loud.map((_, index) => ruleStanding(rule, loud.slice(0, index + 1), null).status)).toEqual([null, null, 'missed', null])
  })

  it('takes the evening before Monday for a window over midnight', () => {
    const rule = habit('boolean', [{ of: 'screen_minutes', from: 22, to: 6, least: 30 }], { weekly: true })
    const sunday = day({ screen: screen([at(23, 0, 40)]) })
    const monday = day({ screen: screen([]) })
    expect(ruleStanding(rule, [monday], sunday)).toMatchObject({ value: 40, status: 'done' })
    expect(ruleStanding(rule, [monday], null)).toMatchObject({ value: null, status: null })
  })
})
