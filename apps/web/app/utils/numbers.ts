/**
 * Reads a number the way a person in Poland types it: with a comma or a dot as the decimal
 * separator, and with spaces between thousands. The numeric keypad of a phone gives a comma, a
 * desktop keyboard usually a dot; both must work in every field of the app.
 *
 * Returns null for an empty field and NaN for text that is not a number, so a form can tell
 * "nothing entered" from "entered wrongly".
 */
export function parseDecimal(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null
  if (typeof input === 'number') return input
  const text = input.replace(/\s/g, '').replace(',', '.')
  if (text === '') return null
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : Number.NaN
}

/** A number as text for an input field: a comma as the separator, no trailing zeros unless asked for. */
export function formatDecimal(value: number | null | undefined, maxFractionDigits = 2, minFractionDigits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return ''
  return value.toLocaleString('pl-PL', { minimumFractionDigits: minFractionDigits, maximumFractionDigits: maxFractionDigits, useGrouping: false })
}

/** How many of something there are, which may be tens of thousands: `85 123`. */
export const formatCount = (count: number): string => count.toLocaleString('pl-PL')

/** An amount of a vitamin or a mineral: three figures or so, whatever the unit. */
export const formatNutrient = (value: number): string => formatDecimal(value, value >= 100 ? 0 : value >= 10 ? 1 : 2)

const PRICE = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' })

/** A price in grosze, the way it stands on a shelf: `4,99 zł`. */
export const formatPrice = (gr: number): string => PRICE.format(gr / 100)
