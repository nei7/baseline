/**
 * Reads the ingredient list of a pack, as the shops and Open Food Facts write it out: in order of
 * weight, with a percentage here and there, compounds with their own list in brackets or after a
 * colon, additives after the name of what they do, and sentences about allergens at the end. The
 * writing is seldom tidy (brackets of two kinds that do not match, no spaces, commas in numbers),
 * so nothing here throws: what cannot be read is left out.
 */
import { NOT_A_SHARE, NOT_A_THING, OVER, PERCENT, SAYS, WENT_IN, apart, bitsOf, percentOf } from './ingredient-text'
import { normaliseText } from './text'

export interface ListedIngredient {
  /** Small letters, no Polish signs, no percentage: "maka pszenna". */
  name: string
  /** As printed. Inside a compound it may be a share of the whole product or of the compound. */
  percent: number | null
  /** What a compound is made of, or what is said more closely: "tluszcze roslinne" of "palmowy" and "shea". */
  parts: ListedIngredient[]
  /** "emulgator: lecytyny": the name says what it does, and the parts what it is. */
  additive: boolean
}

/** What an additive does, as the law names it (annex VII, part C of regulation 1169/2011). */
const DOES = /^(emulgator|stabilizator|regulator|przeciwutleniacz|barwnik|konserwant|wzmacniacz|zageszczacz|zagestnik|aromat|aroamt|naturaln\S* aro|(zywe )?kultur|kwas$|kwasy$|sol emulgujaca|sole emulgujace|substanc|srod(ek|ki) |sztuczn|slodzik|gaz |nosnik|enzym|kultur|bakteri|podpuszczk|witamin|skladnik mineraln|spulchniacz|polepszacz|izotonik)/

/** The end of the list in the text. */
function untilOver(text: string): string {
  let end = text.length
  for (const mark of OVER) {
    const at = text.search(new RegExp(`(?<![\\p{L}\\d])${mark.source}`, 'u'))
    // A list does not begin with its end: then the words are a part of a name.
    if (at > 3 && at < end) end = at
  }
  return text.slice(0, end)
}

const tidied = (name: string) =>
  name
    .replace(/["„”'’*¹²³°†]/g, ' ')
    .replace(/^(\s|w tym|zawiera|oraz|i|np\.|m\.in\.|:|-|–|\/)+(?=\s|$)/, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:/–-]+|[\s:/–.-]+$/g, '')

/** One item: "ser topiony (26 %) [ser, preparat serwatkowy (z mleka)]". */
function itemOf(text: string): ListedIngredient | null {
  let name = ''
  let percent: number | null = null
  const parts: ListedIngredient[] = []
  const takePercent = (from: string): string => {
    const found = PERCENT.exec(from)
    if (!found) return from
    percent ??= percentOf(found[1]!)
    return from.replace(PERCENT, ' ')
  }
  for (const { is, from, to } of bitsOf(text)) {
    const bit = text.slice(from, to)
    if (is === 'words') name += ` ${takePercent(bit)}`
    // "(69 %)" is a percentage; the rest of the brackets says what it is or what it is made of.
    else parts.push(...listOf(is === 'bracket' && /^[^\p{L}]*%?[^\p{L}]*$/u.test(bit.replace(PERCENT, '')) ? takePercent(bit) : bit))
  }
  const plain = tidied(name)
  if (NOT_A_THING.test(plain)) return null
  if (plain === '') return parts.length === 1 ? parts[0]! : null
  return { name: plain, percent, parts, additive: DOES.test(plain) }
}

/** "kluski (85 %): maka, olej, sol, przyprawy (15 %): ser, sol": what follows such a name belongs to it, up to the next. */
function listOf(text: string): ListedIngredient[] {
  const items: ListedIngredient[] = []
  let section: ListedIngredient | null = null
  for (const { from, to } of apart(text)) {
    const piece = text.slice(from, to).trim()
    if (!/\p{L}{2}|e ?\d{3}/u.test(piece)) continue
    const item = itemOf(piece)
    if (!item) continue
    const opens = !item.additive && item.parts.length > 0 && /^[^([{]*(?:[([{][^)\]}]*[)\]}])?\s*(?::| [-–] )/.test(piece) && !/^[^:]*(:| [-–] )\s*$/.test(piece)
    if (opens) {
      section = item
      items.push(item)
    } else (section?.parts ?? items).push(item)
  }
  return items
}

/** The list as a tree; empty where there is none. */
export function readIngredients(text: string): ListedIngredient[] {
  const plain = normaliseText(text).replace(/\s+/g, ' ').replace(NOT_A_SHARE, ' ').replace(WENT_IN, ' ')
  // What stands before "skladniki:" tells about the meat or the taste, not what is in it.
  const start = plain.search(SAYS)
  const lists = plain.slice(Math.max(0, start)).replace(new RegExp(SAYS, 'g'), ' ').replace(/^\s*skladniki\s+/, '')
  return listOf(untilOver(lists.replace(/ \/ /g, ' . ').trim()))
}

/** Every name in the list, of every depth. */
export const everyIngredient = (list: ListedIngredient[]): ListedIngredient[] => list.flatMap((item) => [item, ...everyIngredient(item.parts)])
