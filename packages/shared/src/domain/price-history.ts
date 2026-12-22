/**
 * What a thing has cost, and when: in its offers and outside them. Pure functions, web only for
 * now, like shop-products.ts: there is no version in Dart yet.
 *
 * Nobody tells the app about every day. An offer says from when to when it held; any other price
 * was only seen on some days, and what the thing cost in between is not guessed at.
 */
import { type LocalDate, addDays } from '../dates'
import { type Priced, type UnitPrice, unitPrice } from './offers'
import { PRICE_SOURCES, type PriceEntry, soldLoose } from './shopping-cost'

/** An offer, or what a price outside offers comes from. */
export const PAST_PRICE_SOURCES = ['offer', ...PRICE_SOURCES] as const
export type PastPriceSource = (typeof PAST_PRICE_SOURCES)[number]

export interface PastPrice extends Priced {
  /** The offer, the person's own entry, or what follows from where the price comes from. */
  id: string
  source: PastPriceSource
  priceGr: number
  /** Sold by weight: the price is for `amount`, and any weight can be bought. */
  loose: boolean
  /** The days of the offer; of any other price the first and the last day it was seen. */
  from: LocalDate
  to: LocalDate
  /** What had to be done to have the offer. */
  condition: string | null
}

export interface OfferWithPrices extends Priced {
  id: string
  /** As in the leaflet: "luz" there says it is sold by weight. */
  name: string
  regularPriceGr: number | null
  condition: string | null
  validFrom: LocalDate
  validTo: LocalDate
}

/** What an offer says of prices: its own, and the one before it, known for the day it began. Whether the thing is weighed its product knows better. */
export function pricesOfOffer({ id, name, priceGr, regularPriceGr, amount, unit, condition, validFrom, validTo }: OfferWithPrices, loose = soldLoose(name)): PastPrice[] {
  return [
    ...(priceGr === null ? [] : [{ id, source: 'offer' as const, priceGr, amount, unit, loose, from: validFrom, to: validTo, condition }]),
    ...(regularPriceGr === null ? [] : [{ id: `before:${id}`, source: 'leaflet' as const, priceGr: regularPriceGr, amount, unit, loose, from: validFrom, to: validFrom, condition: null }])
  ]
}

/** A price of the price book, seen on one day. */
export const priceOfDay = ({ id, source, priceGr, amount, unit, loose, seenOn }: Omit<PriceEntry, 'priceGr' | 'chain' | 'name' | 'shopId'> & { id: string, priceGr: number }): PastPrice => ({ id, source, priceGr, amount, unit, loose, from: seenOn, to: seenOn, condition: null })

/** One price in the history. Seen again, or read from two pages, it is still one. */
export interface PriceRow extends Omit<PastPrice, 'source'> {
  /** Everywhere it was seen, the latest first. */
  sources: PastPriceSource[]
}

/** What the prices are compared by: what is sold at once, or a kilogram, a litre or a piece where that differs. */
export type PriceMeasure = 'pack' | UnitPrice['per']

export interface PriceHistoryView {
  /** The latest first. */
  rows: PriceRow[]
  measure: PriceMeasure
  /** The lowest by that measure, the latest of equal ones; null when there is nothing to compare it with. */
  lowest: PriceRow | null
  /** In złoty; null while there is no change to draw. */
  chart: {
    /** Outside offers: the first and the last day each price was seen. */
    regular: { date: LocalDate, value: number }[]
    offers: { date: LocalDate, until: LocalDate, value: number }[]
  } | null
}

const isOffer = ({ sources }: PriceRow) => sources[0] === 'offer'
/** Outside offers, and not by the person. */
const isSeen = ({ sources }: PriceRow) => sources[0] !== 'offer' && sources[0] !== 'paid'

/** What is weighed is priced now for 100 g, now for a kilogram: the same price either way. */
function perKilogram(price: PastPrice): PastPrice {
  const { loose, priceGr, amount, unit } = price
  return loose && unit !== 'piece' && amount !== null && amount > 0 ? { ...price, priceGr: Math.round((priceGr * 1000) / amount), amount: 1000 } : price
}

const isSame = (a: Priced, b: Priced) => a.priceGr === b.priceGr && (a.amount === null || b.amount === null || (a.amount === b.amount && a.unit === b.unit))

/** One price at one time is one offer, however its condition is put on another page. The next one has to ask for the same. */
const goesOn = (row: PriceRow, offer: Omit<PastPrice, 'source'>) => isOffer(row) && isSame(row, offer) && (offer.from <= row.to || (offer.from === addDays(row.to, 1) && offer.condition === row.condition))

/** Two ways to say one condition: the longer one leaves out less. */
const fuller = (a: string | null, b: string | null) => ((b?.length ?? 0) > (a?.length ?? 0) ? b : a)

/**
 * The same price is one row. An offer goes on while there is no gap between its days; outside
 * offers a price goes on until another one comes, wherever it was seen, and one that was seen
 * elsewhere meanwhile does not end it. What the person typed in stands by itself, to be put right.
 */
function rowsOf(prices: readonly PastPrice[]): PriceRow[] {
  const rows: PriceRow[] = []
  /** Outside offers, the row that was seen last. */
  let outside: PriceRow | undefined
  for (const { source, ...price } of prices.map(perKilogram).sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))) {
    const isOutside = source !== 'offer' && source !== 'paid'
    // Two offers may hold at once, one with a card of the shop and one without it.
    const before = source === 'offer' ? rows.findLast((row) => goesOn(row, price)) : isOutside ? (rows.findLast((row) => isSeen(row) && isSame(row, price) && price.from <= row.to) ?? outside) : undefined
    if (before && isSame(before, price)) {
      const isLater = price.to >= before.to
      Object.assign(before, {
        amount: before.amount ?? price.amount,
        unit: before.unit ?? price.unit,
        to: isLater ? price.to : before.to,
        condition: fuller(before.condition, price.condition),
        sources: [...new Set(isLater ? [source, ...before.sources] : [...before.sources, source])]
      })
      if (isOutside && before.to >= outside!.to) outside = before
      continue
    }
    const row: PriceRow = { ...price, sources: [source] }
    rows.push(row)
    if (isOutside && (!outside || row.to >= outside.to)) outside = row
  }
  return rows.sort((a, b) => b.to.localeCompare(a.to) || b.from.localeCompare(a.from) || Number(isOffer(b)) - Number(isOffer(a)))
}

/** Packs of one size compare by what they cost. Those of several sizes, and what is weighed, by the unit most of them are sold in. */
function measureOf(rows: readonly PriceRow[]): PriceMeasure {
  const sized = rows.filter(({ amount }) => amount !== null)
  if (!sized.some(({ loose }) => loose) && new Set(sized.map(({ amount, unit }) => `${amount} ${unit}`)).size <= 1) return 'pack'
  const counts = new Map<PriceMeasure, number>()
  for (const row of sized) {
    const per = unitPrice(row)?.per
    if (per) counts.set(per, (counts.get(per) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'pack'
}

/** In grosze; null for a price that cannot be compared by the measure. */
function valueBy(measure: PriceMeasure, row: PriceRow): number | null {
  if (measure === 'pack') return row.priceGr
  const unit = unitPrice(row)
  return unit?.per === measure ? unit.gr : null
}

/** All that is known of what one thing has cost, in any order, as a history. */
export function priceHistory(prices: readonly PastPrice[]): PriceHistoryView {
  const rows = rowsOf(prices)
  const measure = measureOf(rows)
  const valued = rows.flatMap((row) => {
    const gr = valueBy(measure, row)
    return gr === null ? [] : [{ row, gr }]
  })
  const differ = new Set(valued.map(({ gr }) => gr)).size > 1
  const days = new Set(valued.flatMap(({ row }) => [row.from, row.to]))
  return {
    rows,
    measure,
    lowest: differ ? valued.reduce((least, next) => (next.gr < least.gr ? next : least)).row : null,
    chart: differ && days.size > 1
      ? {
          regular: valued.filter(({ row }) => !isOffer(row)).flatMap(({ row, gr }) => [...new Set([row.from, row.to])].map((date) => ({ date, value: gr / 100 }))),
          offers: valued.filter(({ row }) => isOffer(row)).map(({ row, gr }) => ({ date: row.from, until: row.to, value: gr / 100 }))
        }
      : null
  }
}
