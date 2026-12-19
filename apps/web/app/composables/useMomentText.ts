import { addDays, localDateAt } from '@baseline/shared'

/** When something happened, the way people say it: `dziś o 07:15`, `16 grudnia o 07:15`. */
export function useMomentText() {
  const { t, d } = useI18n()
  const session = useSessionStore()

  return (instant: string): string => {
    const timeZone = session.me?.profile?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    const moment = new Date(instant)
    const time = d(moment, { hour: '2-digit', minute: '2-digit', timeZone })
    const [day, today] = [localDateAt(moment, timeZone), localDateAt(new Date(), timeZone)]
    if (day === today) return t('moment.today', { time })
    if (day === addDays(today, -1)) return t('moment.yesterday', { time })
    return t('moment.day', { day: d(moment, { day: 'numeric', month: 'long', timeZone }), time })
  }
}
