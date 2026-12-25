/**
 * Lisek, a shop whose page has the list from the label of what it sells. By the decision of the owner of this app
 * it is asked about single barcodes, at the address it has for them, and only those that the shop of a product and
 * its maker say nothing of: 48 of 200 were known to it on 2026-12-22, 37 of them with a list. Its shelves are not
 * looked through. Its robots.txt lets programs read these pages.
 */
import { asked, unlessGone } from '../http/asking'
import type { MakerFacts } from './maker-pages'
import { carriedIn, readMakerPage } from './maker-pages'

export const LISEK = 'Lisek'
const HOST = 'lisek.app'

/** For a person to look at, and for the server to ask. It leads to the page of the product, or nowhere. */
export const lisekPage = (barcode: string): string => `https://${HOST}/sklep/produkt/${barcode}`

/** A long text stands apart from its product, which has only the number of it: "$4b" is what follows "4b:T5f0,", so many bytes of it. */
function inPlace(value: unknown, carried: string): string {
  if (typeof value !== 'string') return ''
  const number = /^\$([0-9a-f]+)$/.exec(value)?.[1]
  if (number === undefined) return value
  const row = new RegExp(`(?<![0-9a-f])${number}:T([0-9a-f]+),`).exec(carried)
  return row ? Buffer.from(carried.slice(row.index + row[0].length)).subarray(0, parseInt(row[1]!, 16)).toString() : ''
}

/** What the page says of the product with this barcode. It carries others as well, those that go with it. */
export function readLisekPage(html: string, barcode: string): MakerFacts | null {
  const carried = carriedIn(html)
  const from = carried.indexOf(`{"ean":"${barcode}","headline":`)
  const to = carried.indexOf(',"supplier":', from)
  if (from < 0 || to < 0) return null
  const { headline, ingredients, nutrition } = JSON.parse(`${carried.slice(from, to)}}`) as Record<string, unknown>
  if (typeof headline !== 'string') return null
  // "Wartość energetyczna (kcal) - 477"
  const values = inPlace(nutrition, carried).replace(/\((kJ|kcal)\) - (\d+(?:[.,]\d+)?)/g, '$2 $1')
  const page = `<body><h1>${headline}</h1><main>${inPlace(ingredients, carried)}</main><aside>${values}</aside></body>`
  // Of 650 tables 394 had no word of how much they are of on 2026-12-25, and that is 100 g. One that speaks of a portion has to say it.
  const isOf100 = !/porcj/i.test(values)
  const [facts = null] = readMakerPage(page, { ingredients: /<main>([\s\S]*)<\/main>/, values: /<aside>([\s\S]*)<\/aside>/, ...(isOf100 && { per100: true }) })
  // 100 ml of what is sold by the gram is the drink made of it.
  return facts && { ...facts, per100: facts.unit === 'g' && /100 ?ml/i.test(values) ? null : facts.per100 }
}

/** Asks once a second at most. null where it does not know the barcode, or says nothing of the product. */
export function lisek(): (barcode: string) => Promise<MakerFacts | null> {
  const get = asked([HOST])
  return async (barcode) => readLisekPage(await get(lisekPage(barcode)).catch(unlessGone), barcode)
}
