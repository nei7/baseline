import { describe, expect, it } from 'vitest'
import { barPath, brokenPath, linePath, linearScale, nearestIndex, niceAxis, niceStep } from '../../app/utils/chart'

describe('linearScale', () => {
  it('maps a domain onto a range, upside down too', () => {
    const y = linearScale([70, 90], [200, 0])
    expect(y(70)).toBe(200)
    expect(y(80)).toBe(100)
    expect(y(90)).toBe(0)
  })

  it('puts the only value of a domain in the middle', () => {
    expect(linearScale([5, 5], [0, 100])(5)).toBe(50)
  })
})

describe('niceStep', () => {
  it.each([
    [10, 4, 2.5],
    [4, 4, 1],
    [1.8, 4, 0.5],
    [37, 4, 10],
    [90, 4, 25],
    [0.4, 4, 0.1]
  ])('a span of %s in about %s steps moves by %s', (span, count, step) => {
    expect(niceStep(span, count)).toBeCloseTo(step, 10)
  })
})

describe('niceAxis', () => {
  it('ends on round ticks with the data inside', () => {
    expect(niceAxis(81.2, 83.9)).toEqual({ domain: [81, 84], ticks: [81, 82, 83, 84] })
    expect(niceAxis(72, 110)).toEqual({ domain: [70, 110], ticks: [70, 80, 90, 100, 110] })
  })

  it('has no floating point leftovers in its ticks', () => {
    expect(niceAxis(0.1, 0.5).ticks).toEqual([0.1, 0.2, 0.3, 0.4, 0.5])
  })

  it('gives a single value room above and below', () => {
    const axis = niceAxis(80, 80)
    expect(axis.domain[0]).toBeLessThan(80)
    expect(axis.domain[1]).toBeGreaterThan(80)
    expect(axis.ticks.length).toBeGreaterThanOrEqual(2)
  })

  it('survives no data', () => {
    expect(niceAxis(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)).toEqual({ domain: [0, 1], ticks: [0, 1] })
  })
})

describe('linePath', () => {
  it('draws through the points in order', () => {
    expect(linePath([{ x: 0, y: 10 }, { x: 5.26, y: 3.14159 }, { x: 10, y: 0 }])).toBe('M0,10L5.3,3.1L10,0')
    expect(linePath([])).toBe('')
  })
})

describe('brokenPath', () => {
  it('breaks where nothing was measured, and keeps a point that stands alone', () => {
    const at = (x: number) => ({ x, y: 1 })
    expect(brokenPath([null, at(1), at(2), null, at(4), null, null, at(7), at(8)])).toBe('M1,1L2,1M4,1L4,1M7,1L8,1')
    expect(brokenPath([null, null])).toBe('')
  })
})

describe('barPath', () => {
  it('stands on the axis, and a bar lower than its corners has smaller ones', () => {
    expect(barPath(10, 20, 8, 100)).toBe('M10,100V23Q10,20 13,20H15Q18,20 18,23V100Z')
    expect(barPath(10, 99, 8, 100)).toBe('M10,100V100Q10,99 11,99H17Q18,99 18,100V100Z')
  })
})

describe('nearestIndex', () => {
  it('finds the closest point', () => {
    expect(nearestIndex([0, 10, 20], 14)).toBe(1)
    expect(nearestIndex([0, 10, 20], 16)).toBe(2)
    expect(nearestIndex([0, 10, 20], -50)).toBe(0)
    expect(nearestIndex([], 3)).toBe(-1)
  })
})
