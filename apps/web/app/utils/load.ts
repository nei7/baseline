import { EFFORT_ZONES, type EffortZone, type LoadDay, type LocalDate, addDays, diffDays } from '@baseline/shared'
import { formatDecimal } from './numbers'

/** How many days of load are shown at once: those that end on the chosen one. */
export const LOAD_DAYS = 30

/** The first of the days shown with a day. */
export const loadFrom = (to: LocalDate): LocalDate => addDays(to, 1 - LOAD_DAYS)

/**
 * The colour of a zone of effort: four steps of one hue (--zone-* in assets/css/main.css), checked as
 * an ordered ramp. It fills marks only, and the order of the zones is always the second sign.
 */
export const zoneColor = (zone: EffortZone): string => `var(--zone-${zone === 'nearMax' ? 'near-max' : zone})`

export interface ZonePart {
  zone: EffortZone
  minutes: number
  /** Its part of the time spent in any zone, from 0 to 1. */
  share: number
}

/** The zones in their order, from the lightest effort, each with its minutes. */
export function zoneParts(zoneMin: Record<EffortZone, number>): ZonePart[] {
  const all = EFFORT_ZONES.reduce((sum, zone) => sum + zoneMin[zone], 0)
  return EFFORT_ZONES.map(zone => ({ zone, minutes: zoneMin[zone], share: all > 0 ? zoneMin[zone] / all : 0 }))
}

/** A load or a number of minutes as it is shown: whole from ten on, with one decimal place below. */
export const amountText = (value: number): string => formatDecimal(value, Math.round(value * 10) < 100 ? 1 : 0)

export interface LoadBar {
  date: LocalDate
  /** Which of the days shown it is, from 0. */
  index: number
  load: number
  measuredMin: number
  whole: boolean
}

/** The days between two that have a number, each with its place among them. */
export function loadBars(days: readonly LoadDay[], from: LocalDate, to: LocalDate): LoadBar[] {
  return days.flatMap(({ date, load, measuredMin, whole }) => (load === null || date < from || date > to ? [] : [{ date, index: diffDays(from, date), load, measuredMin, whole }]))
}
