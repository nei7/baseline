import { describe, expect, it } from 'vitest'
import { addDays, dateRange, diffDays, isLocalDate, isoWeekday, isTimeZone, localDateAt, startOfIsoWeek } from '../src/dates'

describe('isLocalDate', () => {
  it('accepts real calendar days only', () => {
    expect(isLocalDate('2026-12-16')).toBe(true)
    expect(isLocalDate('2028-02-29')).toBe(true)
    expect(isLocalDate('2026-02-29')).toBe(false)
    expect(isLocalDate('2026-13-01')).toBe(false)
    expect(isLocalDate('2026-1-01')).toBe(false)
    expect(isLocalDate('2026-12-16T00:00:00Z')).toBe(false)
    expect(isLocalDate(20261216)).toBe(false)
  })
})

describe('day arithmetic', () => {
  it('adds and subtracts days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('is not thrown off by the days the clocks change in Poland', () => {
    // 2026-03-29 has 23 hours and 2026-10-25 has 25 in Europe/Warsaw.
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2)
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2)
  })

  it('counts days between dates in both directions', () => {
    expect(diffDays('2026-12-16', '2026-12-16')).toBe(0)
    expect(diffDays('2026-12-01', '2026-12-16')).toBe(15)
    expect(diffDays('2026-12-16', '2026-12-01')).toBe(-15)
    expect(diffDays('2026-01-01', '2027-01-01')).toBe(365)
  })

  it('knows the ISO weekday and the Monday of the week', () => {
    expect(isoWeekday('2026-12-14')).toBe(1) // Monday
    expect(isoWeekday('2026-12-16')).toBe(3)
    expect(isoWeekday('2026-12-20')).toBe(7) // Sunday
    expect(startOfIsoWeek('2026-12-16')).toBe('2026-12-14')
    expect(startOfIsoWeek('2026-12-14')).toBe('2026-12-14')
    expect(startOfIsoWeek('2026-12-20')).toBe('2026-12-14')
    expect(startOfIsoWeek('2027-01-01')).toBe('2026-12-28')
  })

  it('lists a range with both ends', () => {
    expect(dateRange('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(dateRange('2026-12-16', '2026-12-16')).toEqual(['2026-12-16'])
    expect(dateRange('2026-12-16', '2026-12-15')).toEqual([])
  })
})

describe('localDateAt', () => {
  it('uses the time zone of the person, not UTC', () => {
    const lateEvening = new Date('2026-12-16T23:30:00Z')
    expect(localDateAt(lateEvening, 'UTC')).toBe('2026-12-16')
    expect(localDateAt(lateEvening, 'Europe/Warsaw')).toBe('2026-12-17')
    expect(localDateAt(lateEvening, 'America/New_York')).toBe('2026-12-16')
  })

  it('keeps the small hours with the day before when the day starts later', () => {
    // 01:30 in Warsaw on the 17th (winter time, UTC+1)
    const smallHours = new Date('2026-12-17T00:30:00Z')
    expect(localDateAt(smallHours, 'Europe/Warsaw', 0)).toBe('2026-12-17')
    expect(localDateAt(smallHours, 'Europe/Warsaw', 3)).toBe('2026-12-16')
    // 03:10 is already the new day
    expect(localDateAt(new Date('2026-12-17T02:10:00Z'), 'Europe/Warsaw', 3)).toBe('2026-12-17')
  })
})

describe('isTimeZone', () => {
  it('accepts IANA names and rejects anything else', () => {
    expect(isTimeZone('Europe/Warsaw')).toBe(true)
    expect(isTimeZone('UTC')).toBe(true)
    expect(isTimeZone('Europe/Atlantis')).toBe(false)
    expect(isTimeZone('')).toBe(false)
    expect(isTimeZone(undefined)).toBe(false)
  })
})
