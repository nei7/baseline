/**
 * What of the export of Open Food Facts goes into the supplement of the product catalogue
 * (scripts/build-product-supplement.ts): things the shops here sell, though nobody there has marked them as sold in
 * Poland, and of those only what is of use. That is the values of what no shop says any of, and the list of
 * ingredients of what no shop has one of.
 *
 * Most of these things come from other countries, and what people typed in is in the language of the pack they had. On
 * 2026-12-25 only 30 of 286 lists that otherwise looked well were in Polish, and nobody here reads the others: neither a person
 * who must not eat something, nor what finds out how a thing is made. So a list has to be in Polish for sure.
 */
import { canHave } from '../nutrition/plain-food'
import { wholeListIn } from '../nutrition/printed-list'
import type { ProductRow } from '../nutrition/product-catalog'
import type { ShopProduct } from './facts'
import { possible } from './labels'
import { isSurelyPolish } from './own-brand-sieve'

/** What the shops say of the things they sell under one barcode. */
export interface Sold {
  /** What each of them calls it, and takes it for. */
  as: Pick<ShopProduct, 'name' | 'category'>[]
  hasValues: boolean
  hasList: boolean
}

/** What is kept of a product of the export, whose list of ingredients is the text; or why nothing is. */
export function sieved(row: ProductRow, text: string, { as, hasValues, hasList }: Sold): { row: ProductRow, list: string | null } | 'impossible' | 'saidByShops' {
  const [barcode, , , , kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG] = row
  const values = possible({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG })
  if (values === null || !as.some((it) => canHave(values, it))) return 'impossible'
  const whole = hasList ? null : wholeListIn(text, barcode)
  const list = whole !== null && isSurelyPolish(whole) ? whole : null
  return hasValues && list === null ? 'saidByShops' : { row, list }
}
