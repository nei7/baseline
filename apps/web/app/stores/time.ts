import type { CodingLink, LocalDate, TimeDay, TimeReport } from '@baseline/shared'

/**
 * Where the days went: the time on the phone, which Baseline on Android sends, and the time coding,
 * which the server reads from WakaTime, on one clock with sleep, workouts and the plan. The server
 * puts them together when it is asked, so this app only shows them. Like nights and steps, it keeps
 * no copy: all of this lives in memory, and without a connection there is nothing to show.
 */
export const useTimeStore = defineStore('time', () => {
  const today = useTodayStore()
  const api = useApi()

  /** By day. A day that is not here was not asked about yet. */
  const days = ref<Record<string, TimeDay>>({})
  /** What is usual for the person on the days before one, by that day. */
  const usuals = ref<Record<string, TimeReport['usual']>>({})
  /** Many days that end today, by how far back they go. */
  const reports = ref<Partial<Record<TimePeriod, TimeReport>>>({})
  /** The link with WakaTime. null: not asked about yet. */
  const link = ref<CodingLink | null>(null)
  /** Why the last day asked for is not there. */
  const errorKey = ref<string | null>(null)
  /** Goes up when what is known stops being true: an answer asked for before that is not kept. */
  let turn = 0

  /** What is there already stays on the screen while it is asked for anew. Resolves to whether it is there. */
  async function loadDay(date: LocalDate): Promise<boolean> {
    const asked = turn
    try {
      const day = await unwrap(api.GET('/api/v1/time/{date}', { params: { path: { date } } }))
      if (asked === turn) days.value = { ...days.value, [date]: day }
      errorKey.value = null
      return true
    } catch (error) {
      if (days.value[date] === undefined) errorKey.value = problemMessageKey(error)
      return days.value[date] !== undefined
    }
  }

  /** What is usual on the four weeks before a day: the server says it of the last day of those asked for, so that day is asked for alone. */
  async function loadUsual(date: LocalDate): Promise<boolean> {
    const asked = turn
    try {
      const { usual } = await unwrap(api.GET('/api/v1/time', { params: { query: { from: date, to: date } } }))
      if (asked === turn) usuals.value = { ...usuals.value, [date]: usual }
      return true
    } catch {
      return usuals.value[date] !== undefined
    }
  }

  /** The days of a look back that ends today, and what they add up to. */
  async function loadReport(period: TimePeriod): Promise<boolean> {
    const asked = turn
    const to = today.currentDate()
    try {
      const report = await unwrap(api.GET('/api/v1/time', { params: { query: { from: periodFrom(to, period), to } } }))
      if (asked === turn) reports.value = { ...reports.value, [period]: report }
      return true
    } catch {
      return reports.value[period] !== undefined
    }
  }

  async function loadLink(): Promise<boolean> {
    try {
      link.value = await unwrap(api.GET('/api/v1/coding/link'))
      return true
    } catch {
      return link.value !== null
    }
  }

  /** Days that were read may be gone or new ones there: everything is asked for again when it is next looked at. */
  function forget() {
    turn++
    days.value = {}
    usuals.value = {}
    reports.value = {}
  }

  /**
   * Links WakaTime with a token of the person, or replaces the one that is kept. The server tries the
   * token first and does not keep one WakaTime refuses: the answer then says why, in `problem`.
   */
  async function saveToken(token: string): Promise<CodingLink> {
    link.value = await unwrap(api.PUT('/api/v1/coding/link', { body: { token } }))
    if (link.value.linked) forget()
    return link.value
  }

  /** Has today and yesterday read now. Refused with `rate_limited` when it was asked for a moment ago. */
  async function refresh(): Promise<CodingLink> {
    link.value = await unwrap(api.POST('/api/v1/coding/refresh'))
    forget()
    return link.value
  }

  /** Has the token forgotten, and with `withDays` the days read with it as well. */
  async function unlink(withDays: boolean): Promise<void> {
    link.value = await unwrap(api.DELETE('/api/v1/coding/link', { params: { query: { days: withDays ? 'true' : 'false' } } }))
    if (withDays) forget()
  }

  /** Has everything the phones sent of their use removed. Resolves to how many days that was. */
  async function forgetScreen(): Promise<number> {
    const { days: removed } = await unwrap(api.DELETE('/api/v1/screen'))
    forget()
    return removed
  }

  function reset() {
    forget()
    link.value = null
    errorKey.value = null
  }

  return { days, usuals, reports, link, errorKey, loadDay, loadUsual, loadReport, loadLink, saveToken, refresh, unlink, forgetScreen, reset }
})
