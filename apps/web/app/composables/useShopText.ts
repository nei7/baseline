import { type OpenDays, readOpeningHours } from '@baseline/shared'

/** Shops in words: how far, and when open. */
export function useShopText() {
  const { t } = useI18n()

  const distanceText = (metres: number) => (metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${formatDecimal(metres / 1000, 1)} km`)

  function daysText({ days }: OpenDays): string {
    if (days === 'holidays') return t('shops.hours.holidays')
    if (days.from === 1 && days.to === 7) return t('shops.hours.daily')
    return days.from === days.to ? weekdayShort(days.from) : `${weekdayShort(days.from)}–${weekdayShort(days.to)}`
  }

  function spansText({ spans }: OpenDays): string {
    if (spans.length === 0) return t('shops.hours.closed')
    return spans.map(([from, to]) => (from === '00:00' && to === '24:00' ? t('shops.hours.allDay') : `${from}–${to}`)).join(', ')
  }

  /** null when the hours are not known, or are written in a way that could be read wrongly. */
  function hoursText(openingHours: string | null): string | null {
    const days = openingHours === null ? null : readOpeningHours(openingHours)
    return days?.map(day => `${daysText(day)} ${spansText(day)}`).join(' · ') ?? null
  }

  const mapUrl = (sourceId: string) => `https://www.openstreetmap.org/${sourceId}`

  return { distanceText, hoursText, mapUrl }
}
