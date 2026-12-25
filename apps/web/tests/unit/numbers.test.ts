import { describe, expect, it } from 'vitest'
import { formatCount, formatDecimal, parseDecimal } from '~/utils/numbers'

describe('formatCount', () => {
  it('keeps the thousands apart, with a space that does not break', () => {
    expect([formatCount(0), formatCount(985), formatCount(85_123), formatCount(166_002)]).toEqual(['0', '985', '85\u00A0123', '166\u00A0002'])
  })
})

describe('parseDecimal', () => {
  it('reads a comma and a dot the same way', () => {
    expect(parseDecimal('82,5')).toBe(82.5)
    expect(parseDecimal('82.5')).toBe(82.5)
    expect(parseDecimal('181')).toBe(181)
    expect(parseDecimal(',5')).toBe(0.5)
    expect(parseDecimal('5,')).toBe(5)
  })

  it('ignores spaces, including the narrow ones used between thousands', () => {
    expect(parseDecimal(' 1 250,5 ')).toBe(1250.5)
    expect(parseDecimal('1 250')).toBe(1250)
    expect(parseDecimal('1 250')).toBe(1250)
  })

  it('returns null for nothing entered', () => {
    expect(parseDecimal('')).toBeNull()
    expect(parseDecimal('   ')).toBeNull()
    expect(parseDecimal(null)).toBeNull()
    expect(parseDecimal(undefined)).toBeNull()
  })

  it('returns NaN for text that is not a number, so a form can say so', () => {
    for (const text of ['abc', '12kg', '1,2,3', '1.2.3', '--5', ',', '.']) expect(parseDecimal(text), text).toBeNaN()
  })

  it('accepts a sign and passes numbers through', () => {
    expect(parseDecimal('-2,5')).toBe(-2.5)
    expect(parseDecimal('+3')).toBe(3)
    expect(parseDecimal(7.25)).toBe(7.25)
  })
})

describe('formatDecimal', () => {
  it('writes numbers the Polish way, without grouping or trailing zeros', () => {
    expect(formatDecimal(82.5)).toBe('82,5')
    expect(formatDecimal(181)).toBe('181')
    expect(formatDecimal(1250.456)).toBe('1250,46')
    expect(formatDecimal(1250.456, 1)).toBe('1250,5')
  })

  it('gives an empty field for no value', () => {
    expect(formatDecimal(null)).toBe('')
    expect(formatDecimal(undefined)).toBe('')
    expect(formatDecimal(Number.NaN)).toBe('')
  })

  it('round-trips through parseDecimal', () => {
    for (const value of [0, 0.5, 72.25, 181, 1250.4]) expect(parseDecimal(formatDecimal(value))).toBe(value)
  })
})
