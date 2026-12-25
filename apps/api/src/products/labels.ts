/**
 * What the page of a product says in words: what it is made of, and what 100 g of it has. Lidl
 * puts both in one description, each time in the layout its maker sent, so the names of the rows
 * are looked for wherever they stand. Numbers that cannot be true are not taken.
 */
import { plain } from '../leaflets/sources'
import type { ShopValues } from './facts'

/** The words of a piece of a page, with its lines kept apart by " / ". */
export const textOf = (html: string): string =>
  plain(html.replace(/<(?:br|\/p|\/li|\/tr|\/div)\b[^>]*>/gi, ' / ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/ (?=[,;.:])/g, '').trim()

export type ReadValues = Partial<Record<keyof ShopValues, number>>

/** Values a label can have. null when one of the four is missing, or they cannot be true together: a slipped decimal point, a row of another product. */
export function possible({ kcal, proteinG, fatG, carbsG, fiberG = null, sugarsG = null, satFatG = null, saltG = null }: { [Row in keyof ReadValues]: ReadValues[Row] | null }): ShopValues | null {
  if (kcal == null || proteinG == null || fatG == null || carbsG == null) return null
  if (kcal > 905 || proteinG + fatG + carbsG > 101.5) return null
  // Far more or far less energy than its parts have. Fibre and alcohol explain the rest.
  const parts = 4 * proteinG + 9 * fatG + 4 * carbsG
  if (Math.abs(kcal - parts) > Math.max(60, 0.35 * parts)) return null
  return { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }
}

/** Where the values begin. */
const TABLE = /(?:średnia )?wartoś[ćc]i? (?:odżywcz|energetyczn)|(?<![\p{L}])energia\b/iu

/** Between the name of a row and its number: "(g): 9,7", ": 3,7", " 24,1", ": <0,5", ", w tym: 0,8", " ogółem 52". */
const TO_NUMBER = String.raw`(?: ogółem)?(?: ?\([^)]{0,12}\))?(?:,? ?w tym)? ?[:–-]? ?(?:<|poniżej|ok\.)? ?(\d+(?:[.,]\d+)?)(?![\d.,]*\s*%)`

const ROWS: [keyof ShopValues, RegExp][] = (
  [
    ['satFatG', 'nasycone(?: k?wasy| kasy)?(?: tłuszczowe)?'],
    ['fatG', 'tłuszcze?'],
    ['sugarsG', 'w tym cuk(?:ry|ier)|cukry'],
    ['carbsG', 'węglowodany'],
    ['fiberG', 'błonnik(?: pokarmowy)?'],
    ['proteinG', 'białk[oa]'],
    ['saltG', 'sól|soli']
  ] as const
).map(([row, name]) => [row, new RegExp(String.raw`(?<!\p{L})(?:${name})(?!\p{L})${TO_NUMBER}`, 'iu')])

/** "1084 kJ / 256 kcal", "375 kcl"; "1084/256 kJ/kcal"; "(kJ/kcal): 1084/256". */
const ENERGY = [/(\d+(?:[.,]\d+)?) ?kca?l/i, /\d ?\/ ?(\d+(?:[.,]\d+)?) ?\(?kJ ?\/ ?kcal/i, /kJ ?\/ ?kcal\)? ?[:–-]? ?\d+(?:[.,]\d+)? ?\/ ?(\d+(?:[.,]\d+)?)/i]

const numberIn = (text: string, ...patterns: RegExp[]): number | undefined => {
  const digits = patterns.map((pattern) => pattern.exec(text)?.[1]).find((found) => found !== undefined)
  return digits === undefined ? undefined : Number(digits.replace(',', '.'))
}

/** What 100 g has, out of a description. null when it does not say, or only for a portion. */
export function valuesIn(text: string): ShopValues | null {
  const at = text.search(TABLE)
  if (at < 0) return null
  const table = text.slice(at)
  if (!/100 ?(g|ml)/i.test(table) && /na (porcj|sztuk)|w (porcji|sztuce)|\/ ?(porcj|szt)/i.test(table)) return null
  const read: ReadValues = Object.fromEntries(ROWS.map(([row, pattern]) => [row, numberIn(table, pattern)]))
  const values = possible({ ...read, kcal: numberIn(table, ...ENERGY) })
  // A table that nobody has filled in.
  return values && values.kcal > 0 ? values : null
}

/** Longer than any list: after this comes something else. */
const LONGEST = 3000

const NONE = /^(brak|nie dotyczy)\.?$/i

/** The list of ingredients out of a description, with what may be in it by accident. null when there is none. */
export function ingredientsIn(text: string): string | null {
  const [mark] = /(?<!\p{L})składniki(?: \p{L}+)?:/iu.exec(text) ?? []
  if (!mark) return null
  const rest = text.slice(text.indexOf(mark) + mark.length)
  const end = rest.search(TABLE)
  const list = (end < 0 ? rest : rest.slice(0, end)).replace(/(?: \/)+ ?$/, '').trim()
  return list.length > 2 && !NONE.test(list) ? list.slice(0, LONGEST) : null
}
