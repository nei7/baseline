import { type LocalDate, type ScoreDay, dateRange } from '@baseline/shared'

/**
 * The scores of days: of the night, of the recovery after it, of the load on its scale and of the
 * stress of the body. The server works them out when they are read, and those of today change through
 * the day, so this app only shows them. Like nights, it keeps no copy: they live in memory alone.
 */
export const useScoresStore = defineStore('scores', () => {
  const api = useApi()

  /** By day. null: the day was asked about and has no score at all. A day that is not here was not asked about yet. */
  const days = ref<Record<string, ScoreDay | null>>({})

  /**
   * Asks for the scores of the days between two, at most 31 of them. What is there already stays on
   * the screen while it is asked for anew. Resolves to whether those days are known.
   */
  async function load(from: LocalDate, to: LocalDate): Promise<boolean> {
    const asked = dateRange(from, to)
    try {
      const { items } = await unwrap(api.GET('/api/v1/scores', { params: { query: { from, to } } }))
      const found = new Map(items.map(day => [day.date, day]))
      days.value = { ...days.value, ...Object.fromEntries(asked.map(date => [date, found.get(date) ?? null])) }
      return true
    } catch {
      return asked.every(known)
    }
  }

  /** The days that end on one, as many as a row of bars shows. */
  const loadUpTo = (date: LocalDate): Promise<boolean> => load(scoresFrom(date), date)

  /** Whether a day was asked about, whatever came of it. */
  const known = (date: LocalDate): boolean => days.value[date] !== undefined

  /** The scores of a day. null also while nothing is known of it. */
  const dayOf = (date: LocalDate): ScoreDay | null => days.value[date] ?? null

  /** The days between two that have a score, in order of day. */
  const between = (from: LocalDate, to: LocalDate): ScoreDay[] => dateRange(from, to).flatMap(date => days.value[date] ?? [])

  function reset() {
    days.value = {}
  }

  return { days, load, loadUpTo, known, dayOf, between, reset }
})
