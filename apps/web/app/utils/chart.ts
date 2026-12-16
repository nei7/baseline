/** The arithmetic of a small chart: where a value sits on an axis, and which values get a tick. */

export type Scale = (value: number) => number

/** Maps `domain` onto `range` in a straight line. A domain of one value sits in the middle. */
export function linearScale(domain: readonly [number, number], range: readonly [number, number]): Scale {
  const [d0, d1] = domain
  const [r0, r1] = range
  if (d1 === d0) return () => (r0 + r1) / 2
  return value => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0)
}

/** The step between ticks: 1, 2, 2.5 or 5 times a power of ten, whichever gives about `count` ticks. */
export function niceStep(span: number, count: number): number {
  if (!(span > 0) || count < 1) return 1
  const raw = span / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * power
}

export interface Axis {
  /** The ends of the axis, on ticks, with the data inside. */
  domain: [number, number]
  ticks: number[]
}

/** An axis for values between `min` and `max`: round ticks, and room around the data. */
export function niceAxis(min: number, max: number, count = 4): Axis {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { domain: [0, 1], ticks: [0, 1] }
  // One value, or all the same: an axis around it rather than a line of no height.
  const span = max - min || Math.max(1, Math.abs(max) * 0.1)
  const step = niceStep(span, count)
  const low = Math.floor((max === min ? min - span / 2 : min) / step) * step
  const high = Math.ceil((max === min ? max + span / 2 : max) / step) * step
  const ticks: number[] = []
  // Counted in whole steps, so 0.1 + 0.2 never shows up as a tick.
  for (let index = 0; index <= Math.round((high - low) / step); index++) ticks.push(Number((low + index * step).toPrecision(12)))
  return { domain: [low, high], ticks }
}

export interface Point {
  x: number
  y: number
}

/** An SVG path through the points, in order. */
export function linePath(points: readonly Point[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${round(point.x)},${round(point.y)}`).join('')
}

const round = (value: number): number => Math.round(value * 10) / 10

/** The index of the point whose x is nearest to `x`; -1 for no points. */
export function nearestIndex(xs: readonly number[], x: number): number {
  let best = -1
  let distance = Number.POSITIVE_INFINITY
  xs.forEach((value, index) => {
    const d = Math.abs(value - x)
    if (d < distance) {
      distance = d
      best = index
    }
  })
  return best
}
