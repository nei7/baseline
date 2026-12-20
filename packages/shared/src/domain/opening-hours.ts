/**
 * Opening hours as OpenStreetMap writes them ("Mo-Sa 06:00-21:00; Su off"), read only as far as
 * they are simple. Anything else, such as the trading Sundays of a year, gives null: no hours are
 * better than wrong ones.
 */

/** From and to, as HH:MM. Empty: closed. 00:00-24:00: all day. */
export type OpenSpan = [from: string, to: string]

export interface OpenDays {
  /** ISO weekdays, 1 (Monday) to 7, one after another; `holidays` for public holidays. */
  days: { from: number, to: number } | 'holidays'
  spans: OpenSpan[]
}

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const HOLIDAYS = 8
const ALL_WEEK = [1, 2, 3, 4, 5, 6, 7]

function readDays(text: string): number[] | null {
  const days: number[] = []
  for (const part of text.split(',')) {
    if (part === 'PH') {
      days.push(HOLIDAYS)
      continue
    }
    const [from, to = from, ...rest] = part.split('-').map((day) => DAYS.indexOf(day) + 1)
    if (!from || !to || rest.length > 0 || to < from) return null
    for (let day = from; day <= to; day++) days.push(day)
  }
  return days
}

function readSpans(text: string): OpenSpan[] | null {
  if (text === 'off' || text === 'closed') return []
  if (text === '24/7') return [['00:00', '24:00']]
  const spans: OpenSpan[] = []
  for (const part of text.split(',')) {
    const [, from, to] = /^((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d|24:00)$/.exec(part) ?? []
    if (!from || !to) return null
    spans.push([from, to])
  }
  return spans
}

const same = (a: OpenSpan[], b: OpenSpan[]): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Days with the same hours come together; days the text says nothing about are left out. */
export function readOpeningHours(text: string): OpenDays[] | null {
  const byDay = new Map<number, OpenSpan[]>()
  for (const rule of text.split(';').map((part) => part.trim().replace(/\s*([,-])\s*/g, '$1')).filter(Boolean)) {
    const words = rule.split(/\s+/)
    if (words.length > 2) return null
    const days = words.length === 2 ? readDays(words[0]!) : ALL_WEEK
    const spans = readSpans(words.at(-1)!)
    if (!days || !spans) return null
    // A later rule is an exception to the earlier ones.
    for (const day of days) byDay.set(day, spans)
  }
  const found: OpenDays[] = []
  for (const day of ALL_WEEK) {
    const spans = byDay.get(day)
    if (!spans) continue
    const last = found.at(-1)
    if (last && last.days !== 'holidays' && last.days.to === day - 1 && same(last.spans, spans)) last.days.to = day
    else found.push({ days: { from: day, to: day }, spans })
  }
  const holidays = byDay.get(HOLIDAYS)
  if (holidays) found.push({ days: 'holidays', spans: holidays })
  return found.length > 0 ? found : null
}
