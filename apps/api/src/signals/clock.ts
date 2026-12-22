/** Where a moment lies in the day of a person: the pulse of a day is kept by their own clock. */
import { type LocalDate, PIECE_MIN } from '@baseline/shared'

/** Says in which piece of which day a moment lies, on the clock of the person. */
export function clockOf(timeZone: string): (moment: number) => { date: LocalDate, piece: number } {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return (moment) => {
    const parts = Object.fromEntries(format.formatToParts(moment).map(({ type, value }) => [type, value]))
    return { date: `${parts.year}-${parts.month}-${parts.day}`, piece: Math.floor((Number(parts.hour) * 60 + Number(parts.minute)) / PIECE_MIN) }
  }
}
