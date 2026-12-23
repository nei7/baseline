import { describe, expect, it } from 'vitest'
import { resolveLog } from '../src/domain/habits'
import { buttonLog, buttonsNow, habitWaits, hasMinimal, intoDay, laterAt, noticeActions } from '../src/domain/notices'

type Item = Parameters<typeof buttonLog>[0]

const stats = { consistency: null, kept: 0, expected: 0, streak: 0, streakUnit: 'days' as const, keptThisWeek: 0 }
const minutes = { kind: 'duration' as const, minimalTarget: 15, minimalLabel: null, schedule: { type: 'daily' as const }, archivedAt: null }
const waiting = (habit: Item['habit'] = minutes, log: Item['log'] = null): Item => ({ habit, due: true, log, stats })
const logged = (status: NonNullable<Item['log']>['status'], value: number | null): NonNullable<Item['log']> => ({
  habitId: '0194b6a0-0000-7000-8000-000000000001',
  date: '2026-12-14',
  status,
  value,
  auto: false,
  updatedAt: '2026-12-14T10:00:00.000Z'
})

describe('the buttons of a notification', () => {
  it('puts the most useful first, for a browser that shows two', () => {
    expect(noticeActions('plan')).toEqual(['later', 'quiet'])
    expect(noticeActions('habit')).toEqual(['done', 'later', 'skip'])
    expect(noticeActions('habit', { minimal: true })).toEqual(['done', 'minimal', 'later'])
    expect(noticeActions('week')).toEqual([])
  })

  it('offers a smaller version only of a habit that has one', () => {
    expect(hasMinimal(minutes)).toBe(true)
    expect(hasMinimal({ kind: 'boolean', minimalTarget: null, minimalLabel: 'Jedna strona' })).toBe(true)
    expect(hasMinimal({ kind: 'boolean', minimalTarget: null, minimalLabel: null })).toBe(false)
    expect(hasMinimal({ kind: 'limit', minimalTarget: 1, minimalLabel: null })).toBe(false)
  })
})

describe('a habit that waits', () => {
  it('is expected today and has nothing final logged', () => {
    expect(habitWaits(waiting())).toBe(true)
    expect(habitWaits(waiting(minutes, logged('partial', 5)))).toBe(true)
    expect(habitWaits(waiting(minutes, logged('minimal', 16)))).toBe(false)
    expect(habitWaits(waiting(minutes, logged('skipped', null)))).toBe(false)
    expect(habitWaits({ ...waiting(), due: false })).toBe(false)
    expect(habitWaits(waiting({ ...minutes, archivedAt: '2026-12-01T10:00:00.000Z' }))).toBe(false)
  })

  it('has had its times of the week', () => {
    const thrice = { ...minutes, schedule: { type: 'timesPerWeek' as const, times: 3 } }
    expect(habitWaits({ ...waiting(thrice), stats: { ...stats, keptThisWeek: 2 } })).toBe(true)
    expect(habitWaits({ ...waiting(thrice), stats: { ...stats, keptThisWeek: 3 } })).toBe(false)
  })
})

describe('what a button writes', () => {
  it('writes the status alone into a day that waits', () => {
    expect(buttonLog(waiting(), 'done')).toEqual({ status: 'done' })
    expect(buttonLog(waiting(), 'minimal')).toEqual({ status: 'minimal' })
    expect(buttonLog(waiting(), 'skip')).toEqual({ status: 'skipped' })
  })

  it('writes nothing over what the person wrote since the notification came', () => {
    for (const log of [logged('minimal', 16), logged('done', 25), logged('skipped', null), logged('missed', 0)]) {
      for (const answer of ['done', 'minimal', 'skip'] as const) expect(buttonLog(waiting(minutes, log), answer)).toBeNull()
    }
  })

  it('only raises an amount logged in part, and never takes it away', () => {
    const part = waiting(minutes, logged('partial', 5))
    expect(buttonLog(part, 'skip')).toBeNull()
    const version = { target: 20, minimalTarget: 15 }
    expect(resolveLog('duration', version, buttonLog(part, 'minimal')!)).toEqual({ status: 'minimal', value: 15 })
    expect(resolveLog('duration', version, buttonLog(part, 'done')!)).toEqual({ status: 'done', value: 20 })
  })

  it('has no smaller version of a habit that lost it', () => {
    expect(buttonLog(waiting({ ...minutes, minimalTarget: null }), 'minimal')).toBeNull()
  })
})

describe('the buttons as the day stands', () => {
  const whole = { ...minutes, minimalTarget: null }

  it('are all there in the middle of a day nothing is written into', () => {
    expect(buttonsNow('plan', { comesBack: true })).toEqual(['later', 'quiet'])
    expect(buttonsNow('habit', { item: waiting(), comesBack: true })).toEqual(['done', 'minimal', 'later'])
    expect(buttonsNow('habit', { item: waiting(whole), comesBack: true })).toEqual(['done', 'later', 'skip'])
    expect(buttonsNow('week', { comesBack: true })).toEqual([])
  })

  it('leave out the one that would do nothing', () => {
    // A day off would take the logged part away, so it is not offered.
    expect(buttonsNow('habit', { item: waiting(whole, logged('partial', 5)), comesBack: true })).toEqual(['done', 'later'])
    // In the last hour of the day nothing comes back.
    expect(buttonsNow('checkin', { comesBack: false })).toEqual(['quiet'])
    expect(buttonsNow('habit', { item: waiting(whole), comesBack: false })).toEqual(['done', 'skip'])
    expect(buttonsNow('habit', { item: waiting(), comesBack: false })).toEqual(['done', 'minimal'])
  })
})

describe('in an hour', () => {
  it('comes back within the day of the person, never after it', () => {
    expect(laterAt('08:00', 0)).toBe('09:00')
    expect(laterAt('23:30', 0)).toBeNull()
    // The day of somebody who starts it at four goes on past midnight.
    expect(laterAt('23:30', 4)).toBe('00:30')
    expect(laterAt('03:00', 4)).toBeNull()
    expect(laterAt('02:59', 4)).toBe('03:59')
  })

  it('counts an hour past midnight as late in the day', () => {
    expect(intoDay('01:00', 4)).toBe(21 * 60)
    expect(intoDay('04:00', 4)).toBe(0)
  })
})
