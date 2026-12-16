import { describe, expect, it } from 'vitest'
import { addDays } from '../src/dates'
import { type HabitHistory, NO_FACTS, type ScheduleVersion, habitStats, isDueOn, keptByFacts, resolveLog, versionOn } from '../src/domain/habits'
import { type HabitLogStatus, type HabitSchedule, HabitInputSchema, HabitLogInputSchema, HabitScheduleSchema, habitTargetProblem } from '../src/schemas/habits'

// 2026-12-14 is a Monday.
const MONDAY = '2026-12-14'

const daily: ScheduleVersion = { effectiveFrom: '2026-01-01', schedule: { type: 'daily' }, target: null, minimalTarget: null }

const CODES: Record<string, HabitLogStatus | undefined> = { 'x': 'done', 'm': 'minimal', 'p': 'partial', '!': 'missed', 's': 'skipped', '.': undefined }

/**
 * A history written as one character per day, ending on `lastDay`:
 * x done, m minimal, p partial, ! missed, s skipped, . no log.
 */
function history(days: string, lastDay: string, versions: ScheduleVersion[] = [daily], startDate?: string): HabitHistory {
  const first = addDays(lastDay, -(days.length - 1))
  const logs = new Map<string, HabitLogStatus>()
  ;[...days].forEach((code, index) => {
    const status = CODES[code]
    if (status) logs.set(addDays(first, index), status)
  })
  return { versions, startDate: startDate ?? first, logs }
}

describe('versionOn', () => {
  const versions: ScheduleVersion[] = [
    { effectiveFrom: '2026-12-10', schedule: { type: 'timesPerWeek', times: 3 }, target: null, minimalTarget: null },
    { effectiveFrom: '2026-12-01', schedule: { type: 'daily' }, target: null, minimalTarget: null }
  ]

  it('picks the latest version that had started, whatever the order', () => {
    expect(versionOn(versions, '2026-12-05').schedule.type).toBe('daily')
    expect(versionOn(versions, '2026-12-09').schedule.type).toBe('daily')
    expect(versionOn(versions, '2026-12-10').schedule.type).toBe('timesPerWeek')
    expect(versionOn(versions, '2027-01-01').schedule.type).toBe('timesPerWeek')
  })

  it('uses the first version for days before it existed', () => {
    expect(versionOn(versions, '2026-11-01').schedule.type).toBe('daily')
  })

  it('refuses a habit with no versions', () => {
    expect(() => versionOn([], MONDAY)).toThrow(RangeError)
  })
})

describe('isDueOn', () => {
  it('expects a daily habit every day and a weekday habit on its days', () => {
    expect(isDueOn({ type: 'daily' }, MONDAY)).toBe(true)
    const monWedFri: HabitSchedule = { type: 'weekdays', days: [1, 3, 5] }
    expect([0, 1, 2, 3, 4, 5, 6].map(offset => isDueOn(monWedFri, addDays(MONDAY, offset)))).toEqual([true, false, true, false, true, false, false])
  })

  it('lets a times-per-week habit be done on any day', () => {
    expect(isDueOn({ type: 'timesPerWeek', times: 3 }, addDays(MONDAY, 6))).toBe(true)
  })
})

describe('resolveLog', () => {
  const none = { target: null, minimalTarget: null }

  it('keeps a planned day off for any kind', () => {
    for (const kind of ['boolean', 'quantity', 'duration', 'limit'] as const) {
      expect(resolveLog(kind, { target: 2, minimalTarget: 1 }, { status: 'skipped', value: 5 })).toEqual({ status: 'skipped', value: null })
    }
  })

  it('takes the status of a yes/no habit as given', () => {
    expect(resolveLog('boolean', none, { status: 'done' })).toEqual({ status: 'done', value: null })
    expect(resolveLog('boolean', none, { status: 'minimal' })).toEqual({ status: 'minimal', value: null })
  })

  it('grades an amount against the target and the minimal target', () => {
    const version = { target: 2, minimalTarget: 0.5 }
    expect(resolveLog('quantity', version, { value: 2 })).toEqual({ status: 'done', value: 2 })
    expect(resolveLog('quantity', version, { value: 3.5 })).toEqual({ status: 'done', value: 3.5 })
    expect(resolveLog('quantity', version, { value: 0.5 })).toEqual({ status: 'minimal', value: 0.5 })
    expect(resolveLog('quantity', version, { value: 1.9 })).toEqual({ status: 'minimal', value: 1.9 })
    expect(resolveLog('quantity', version, { value: 0.4 })).toEqual({ status: 'partial', value: 0.4 })
    expect(resolveLog('duration', { target: 20, minimalTarget: null }, { value: 19 })).toEqual({ status: 'partial', value: 19 })
  })

  it('never lets a sent status disagree with the amount', () => {
    expect(resolveLog('quantity', { target: 2, minimalTarget: 0.5 }, { status: 'done', value: 0.1 })).toEqual({ status: 'partial', value: 0.1 })
  })

  it('fills in the target for a one-tap "done" or "minimal"', () => {
    const version = { target: 20, minimalTarget: 5 }
    expect(resolveLog('duration', version, { status: 'done' })).toEqual({ status: 'done', value: 20 })
    expect(resolveLog('duration', version, { status: 'minimal' })).toEqual({ status: 'minimal', value: 5 })
    // No minimal target set: "minimal" can only mean the whole thing.
    expect(resolveLog('duration', { target: 20, minimalTarget: null }, { status: 'minimal' })).toEqual({ status: 'done', value: 20 })
  })

  it('keeps a limit when the amount is within it', () => {
    const version = { target: 2, minimalTarget: null }
    expect(resolveLog('limit', version, { value: 0 })).toEqual({ status: 'done', value: 0 })
    expect(resolveLog('limit', version, { value: 2 })).toEqual({ status: 'done', value: 2 })
    expect(resolveLog('limit', version, { value: 3 })).toEqual({ status: 'missed', value: 3 })
    expect(resolveLog('limit', version, { status: 'done' })).toEqual({ status: 'done', value: 0 })
  })
})

describe('consistency of a daily habit', () => {
  it('is the share of expected days that were kept, with the minimal version counting in full', () => {
    const stats = habitStats(history('xxmx.xx.xx', MONDAY), MONDAY)
    expect(stats).toMatchObject({ kept: 8, expected: 10, consistency: 0.8 })
  })

  it('does not count today against the person before it is over', () => {
    expect(habitStats(history('xxx.', MONDAY), MONDAY)).toMatchObject({ kept: 3, expected: 3, consistency: 1 })
    expect(habitStats(history('xxxx', MONDAY), MONDAY)).toMatchObject({ kept: 4, expected: 4, consistency: 1 })
  })

  it('leaves planned days off out of both numbers', () => {
    expect(habitStats(history('xsxsx', MONDAY), MONDAY)).toMatchObject({ kept: 3, expected: 3, consistency: 1 })
  })

  it('treats a partial amount and an exceeded limit as not kept', () => {
    expect(habitStats(history('xp!x', MONDAY), MONDAY)).toMatchObject({ kept: 2, expected: 4, consistency: 0.5 })
  })

  it('looks at the last 30 days only', () => {
    const stats = habitStats(history('.'.repeat(20) + 'x'.repeat(30), MONDAY), MONDAY)
    expect(stats).toMatchObject({ kept: 30, expected: 30, consistency: 1 })
  })

  it('does not grade days before the habit started', () => {
    const started = addDays(MONDAY, -2)
    expect(habitStats(history('.....xxx', MONDAY, [daily], started), MONDAY)).toMatchObject({ kept: 3, expected: 3 })
  })

  it('has nothing to say on the first day before anything is logged', () => {
    expect(habitStats(history('.', MONDAY), MONDAY)).toMatchObject({ consistency: null, expected: 0, streak: 0 })
  })

  it('expects a weekday habit only on its days', () => {
    const monWedFri: ScheduleVersion = { effectiveFrom: '2026-01-01', schedule: { type: 'weekdays', days: [1, 3, 5] }, target: null, minimalTarget: null }
    // Mon..Sun of the week before, then Monday: kept Mon, missed Wed, kept Fri, kept Monday.
    const stats = habitStats(history('x...x..x', MONDAY, [monWedFri]), MONDAY)
    expect(stats).toMatchObject({ kept: 3, expected: 4, consistency: 0.75 })
  })

  it('grades each day by the schedule that was in force then', () => {
    const versions: ScheduleVersion[] = [
      { effectiveFrom: '2026-01-01', schedule: { type: 'daily' }, target: null, minimalTarget: null },
      // From this Monday on, only Mondays.
      { effectiveFrom: MONDAY, schedule: { type: 'weekdays', days: [1] }, target: null, minimalTarget: null }
    ]
    // Last week daily: 5 kept of 7. This Monday kept.
    const stats = habitStats(history('xxxxx..x', MONDAY, versions), MONDAY)
    expect(stats).toMatchObject({ kept: 6, expected: 8 })
  })
})

describe('streak of a daily habit', () => {
  const streakOf = (days: string) => habitStats(history(days, MONDAY), MONDAY).streak

  it('counts kept days in a row', () => {
    expect(streakOf('xxxx')).toBe(4)
    expect(streakOf('..xx')).toBe(2)
  })

  it('is not broken by today being still open', () => {
    expect(streakOf('xxx.')).toBe(3)
  })

  it('survives one missed day, without counting it', () => {
    expect(streakOf('xx.xx')).toBe(4)
    expect(streakOf('x.x.x')).toBe(3)
  })

  it('is broken by two missed days in a row', () => {
    expect(streakOf('xxx..xx')).toBe(2)
    expect(streakOf('xxxx...')).toBe(0)
  })

  it('steps over planned days off and days that are not due', () => {
    expect(streakOf('xxssx')).toBe(3)
    const monWedFri: ScheduleVersion = { effectiveFrom: '2026-01-01', schedule: { type: 'weekdays', days: [1, 3, 5] }, target: null, minimalTarget: null }
    // Mon, Wed, Fri of last week and this Monday: four in a row across six idle days.
    expect(habitStats(history('x.x.x..x', MONDAY, [monWedFri]), MONDAY).streak).toBe(4)
  })

  it('counts the minimal version like any kept day', () => {
    expect(streakOf('xmxm')).toBe(4)
  })
})

describe('a times-per-week habit', () => {
  const threeTimes: ScheduleVersion = { effectiveFrom: '2026-01-01', schedule: { type: 'timesPerWeek', times: 3 }, target: null, minimalTarget: null }
  const SUNDAY = addDays(MONDAY, 6)
  // Every string below ends on a Sunday and is a whole number of weeks, Monday first.

  it('is kept by any three days of a week', () => {
    const stats = habitStats(history('x..x..x' + 'xx....x', SUNDAY, [threeTimes]), SUNDAY)
    expect(stats).toMatchObject({ streak: 2, streakUnit: 'weeks', keptThisWeek: 3 })
  })

  it('does not reward more than the target in a week', () => {
    const stats = habitStats(history('xxxxxxx' + 'x......', SUNDAY, [threeTimes]), SUNDAY)
    // Last week 3 of 3 (not 7), this week 1 so far.
    expect(stats).toMatchObject({ kept: 4, expected: 4, keptThisWeek: 1 })
  })

  it('grades finished weeks and only adds what is done in the current one', () => {
    const wednesday = addDays(MONDAY, 2)
    // Three finished weeks: 3, 1 and 3 kept. This week: Monday done, Wednesday open.
    const stats = habitStats(history('x.x.x..' + '..x....' + 'xxx....' + 'x..', wednesday, [threeTimes]), wednesday)
    expect(stats).toMatchObject({ kept: 8, expected: 10, consistency: 0.8, keptThisWeek: 1 })
  })

  it('counts weeks in a row, forgiving one missed week and not two', () => {
    const weeks = (pattern: string[]) => habitStats(history(pattern.join(''), SUNDAY, [threeTimes]), SUNDAY).streak
    const kept = 'xxx....'
    const missed = 'x......'
    expect(weeks([kept, kept, kept])).toBe(3)
    expect(weeks([kept, missed, kept])).toBe(2)
    expect(weeks([kept, missed, missed, kept])).toBe(1)
    // The current week is still open: it adds to the run only once its target is met.
    expect(weeks([kept, kept, missed])).toBe(2)
  })

  it('does not hold a short first week against the person', () => {
    const friday = addDays(MONDAY, -3)
    // Started on a Friday, kept Friday and Saturday (2 of 3), then a full kept week.
    const stats = habitStats(history('xx.' + 'xxx....', SUNDAY, [threeTimes], friday), SUNDAY)
    expect(stats).toMatchObject({ streak: 1, kept: 3, expected: 3 })
  })
})

describe('schemas', () => {
  const base = {
    name: 'Woda',
    kind: 'quantity',
    area: 'nutrition',
    unit: 'l',
    target: 2,
    minimalTarget: 1,
    cue: null,
    minimalLabel: null,
    schedule: { type: 'daily' },
    templateId: null,
    effectiveFrom: MONDAY
  }

  it('accepts a sensible habit and fills in the defaults', () => {
    expect(HabitInputSchema.parse(base)).toMatchObject({ archived: false, target: 2 })
  })

  it('rejects numbers that make no sense for the kind', () => {
    const paths = (habit: Record<string, unknown>) => HabitInputSchema.safeParse(habit).error?.issues.map(issue => issue.path.join('.'))
    expect(paths({ ...base, kind: 'boolean' })).toEqual(['target'])
    expect(paths({ ...base, target: null })).toEqual(['target'])
    expect(paths({ ...base, target: 0 })).toEqual(['target'])
    expect(paths({ ...base, minimalTarget: 2 })).toEqual(['minimalTarget'])
    expect(paths({ ...base, kind: 'limit' })).toEqual(['minimalTarget'])
    expect(habitTargetProblem({ kind: 'limit', unit: 'kaw', target: 0, minimalTarget: null })).toBeNull()
    expect(habitTargetProblem({ kind: 'boolean', unit: null, target: null, minimalTarget: null })).toBeNull()
  })

  it('accepts each weekday once', () => {
    expect(HabitScheduleSchema.safeParse({ type: 'weekdays', days: [1, 3, 5] }).success).toBe(true)
    expect(HabitScheduleSchema.safeParse({ type: 'weekdays', days: [1, 1] }).success).toBe(false)
    expect(HabitScheduleSchema.safeParse({ type: 'weekdays', days: [] }).success).toBe(false)
    expect(HabitScheduleSchema.safeParse({ type: 'weekdays', days: [8] }).success).toBe(false)
    expect(HabitScheduleSchema.safeParse({ type: 'timesPerWeek', times: 0 }).success).toBe(false)
  })

  it('needs a status or an amount in a log', () => {
    expect(HabitLogInputSchema.safeParse({}).success).toBe(false)
    expect(HabitLogInputSchema.safeParse({ value: null }).success).toBe(false)
    expect(HabitLogInputSchema.safeParse({ value: 0 }).success).toBe(true)
    expect(HabitLogInputSchema.safeParse({ status: 'skipped' }).success).toBe(true)
    expect(HabitLogInputSchema.safeParse({ status: 'partial' }).success).toBe(false)
  })
})

describe('keptByFacts', () => {
  it('keeps a workout habit on a day with a finished workout', () => {
    expect(keptByFacts({ type: 'workout' }, { ...NO_FACTS, workouts: 1 })).toBe(true)
    expect(keptByFacts({ type: 'workout' }, NO_FACTS)).toBe(false)
  })

  it('keeps a sleep habit when the check-in reports enough sleep', () => {
    expect(keptByFacts({ type: 'sleep', hours: 7 }, { ...NO_FACTS, sleepHours: 7 })).toBe(true)
    expect(keptByFacts({ type: 'sleep', hours: 7 }, { ...NO_FACTS, sleepHours: 6.5 })).toBe(false)
    // No check-in is not a bad night: there is simply nothing to go by.
    expect(keptByFacts({ type: 'sleep', hours: 7 }, NO_FACTS)).toBe(false)
  })

  it('keeps a journal habit when an entry of the right kind was written', () => {
    const wrote = { ...NO_FACTS, journalKinds: ['free', 'three_good_things'] }
    expect(keptByFacts({ type: 'journal', kind: 'three_good_things' }, wrote)).toBe(true)
    expect(keptByFacts({ type: 'journal', kind: 'thought_record' }, wrote)).toBe(false)
    // Any kind will do when the habit names none.
    expect(keptByFacts({ type: 'journal', kind: null }, wrote)).toBe(true)
    expect(keptByFacts({ type: 'journal', kind: null }, NO_FACTS)).toBe(false)
  })
})
