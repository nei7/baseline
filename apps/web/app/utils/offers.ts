import { type LocalDate, type OfferDraft, type OfferUnit, isLocalDate } from '@baseline/shared'

/** What an amount is typed and shown in. Offers are kept in grams, millilitres and pieces. */
export const AMOUNT_UNITS = ['kg', 'g', 'l', 'ml', 'piece'] as const
export type AmountUnit = (typeof AMOUNT_UNITS)[number]

const STORED: Record<AmountUnit, { unit: OfferUnit, size: number }> = {
  kg: { unit: 'g', size: 1000 },
  g: { unit: 'g', size: 1 },
  l: { unit: 'ml', size: 1000 },
  ml: { unit: 'ml', size: 1 },
  piece: { unit: 'piece', size: 1 }
}

/** 1500 g is said as 1,5 kg. */
export function shownAmount(amount: number, unit: OfferUnit): { count: number, unit: AmountUnit } {
  if (unit === 'piece' || amount < 1000) return { count: amount, unit }
  return { count: amount / 1000, unit: unit === 'g' ? 'kg' : 'l' }
}

export function storedAmount(count: number, unit: AmountUnit): { amount: number, unit: OfferUnit } {
  const { unit: stored, size } = STORED[unit]
  return { amount: Math.round(count * size * 10) / 10, unit: stored }
}

export interface Dates {
  from: LocalDate | ''
  to: LocalDate | ''
}

const mostFrequent = (values: (LocalDate | null)[]): LocalDate | '' => {
  const counts = new Map<LocalDate, number>()
  for (const value of values) if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

/** The days a leaflet is for: those most of its offers have. Empty when no page says. */
export function leafletDates(drafts: readonly Pick<OfferDraft, 'validFrom' | 'validTo'>[]): Dates {
  const whole = drafts.filter(draft => draft.validFrom !== null && draft.validTo !== null)
  const pairs = mostFrequentPair(whole)
  return pairs ?? { from: mostFrequent(drafts.map(draft => draft.validFrom)), to: mostFrequent(drafts.map(draft => draft.validTo)) }
}

/** Both days from the same offers, so that the beginning of one week never meets the end of another. */
function mostFrequentPair(drafts: readonly Pick<OfferDraft, 'validFrom' | 'validTo'>[]): Dates | null {
  const pair = mostFrequent(drafts.map(draft => `${draft.validFrom}/${draft.validTo}`))
  const [from, to] = pair.split('/')
  return from && to ? { from, to } : null
}

/** The days of one offer: its own, or else those of the leaflet. null while a day is missing or they are the wrong way round. */
export function datesOf(draft: Pick<OfferDraft, 'validFrom' | 'validTo'>, leaflet: Dates): { validFrom: LocalDate, validTo: LocalDate } | null {
  const validFrom = draft.validFrom ?? leaflet.from
  const validTo = draft.validTo ?? leaflet.to
  return isLocalDate(validFrom) && isLocalDate(validTo) && validFrom <= validTo ? { validFrom, validTo } : null
}

/** An offer says something only with a price or a condition. */
export const saysEnough = ({ priceGr, condition }: Pick<OfferDraft, 'priceGr' | 'condition'>): boolean => priceGr !== null || condition !== null

export const capitalised = (text: string): string => text.charAt(0).toLocaleUpperCase('pl-PL') + text.slice(1)
/** For the name of a food in the middle of a sentence. */
export const uncapitalised = (text: string): string => text.charAt(0).toLocaleLowerCase('pl-PL') + text.slice(1)
