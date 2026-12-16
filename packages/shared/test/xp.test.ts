import { describe, expect, it } from 'vitest'
import { ACTIVITY_RULES, AREAS, levelForXp, levelProgress, xpForLevel } from '../src/domain/xp'

describe('level curve', () => {
  it('needs 0, 100, 300, 600, 1000 XP for the first five levels', () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 100, 300, 600, 1000])
  })

  it('moves to the next level exactly at its threshold', () => {
    expect(levelForXp(0)).toBe(1)
    expect(levelForXp(99)).toBe(1)
    expect(levelForXp(100)).toBe(2)
    expect(levelForXp(299)).toBe(2)
    expect(levelForXp(300)).toBe(3)
    expect(levelForXp(999)).toBe(4)
    expect(levelForXp(1000)).toBe(5)
  })

  it('agrees with xpForLevel at and around every threshold up to level 200', () => {
    for (let level = 1; level <= 200; level++) {
      const threshold = xpForLevel(level)
      expect(levelForXp(threshold)).toBe(level)
      if (level > 1) expect(levelForXp(threshold - 1)).toBe(level - 1)
      expect(levelForXp(threshold + 1)).toBe(level)
    }
  })

  it('treats nonsense as level 1', () => {
    expect(levelForXp(-5)).toBe(1)
    expect(levelForXp(Number.NaN)).toBe(1)
  })

  it('rejects a level that is not a positive integer', () => {
    expect(() => xpForLevel(0)).toThrow(RangeError)
    expect(() => xpForLevel(1.5)).toThrow(RangeError)
  })
})

describe('levelProgress', () => {
  it('reports how far into the level the person is', () => {
    expect(levelProgress(0)).toEqual({ level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0 })
    expect(levelProgress(150)).toEqual({ level: 2, xp: 150, intoLevel: 50, levelSpan: 200, fraction: 0.25 })
    expect(levelProgress(599.9)).toMatchObject({ level: 3, xp: 599, intoLevel: 299, levelSpan: 300 })
  })
})

describe('activity rules', () => {
  it('give every event a known area (or leave it to the event), positive XP and a sane daily cap', () => {
    for (const [type, rule] of Object.entries(ACTIVITY_RULES)) {
      if (rule.area !== null) expect(AREAS, type).toContain(rule.area)
      expect(rule.xp, type).toBeGreaterThan(0)
      expect(Number.isInteger(rule.xp), type).toBe(true)
      if (rule.dailyCap !== null) expect(rule.dailyCap, type).toBeGreaterThan(0)
    }
  })
})
