/**
 * Whether a text is the list of ingredients of a pack. People type it into Open Food Facts and makers
 * put it on their pages next to much else, so it is judged by what is in it: at least half of the
 * things have to be in the table of ingredients of this app.
 */
import { readIngredients } from '@baseline/shared'
import { knownAs } from './composition'

/** Longer than this it is a page of a shop, not a list. */
const LONGEST_LIST = 1500

export function isList(text: string): boolean {
  const things = readIngredients(text).filter(({ additive }) => !additive)
  const known = things.filter(({ name, parts }) => knownAs(name) !== null || parts.some((part) => knownAs(part.name) !== null))
  return things.length > 0 && known.length * 2 >= things.length
}

/** With its own barcode in it, a text is everything that stands on the pack, as a machine has read it. */
const isWholePack = (text: string, barcode: string): boolean => text.replace(/(?<=\d)[^\p{L}\d]+(?=\d)/gu, '').includes(barcode)

/** What comes after the list on a pack. */
const VALUES = /[\s*]*(?:średnia\s+)?wartość (?:odżywcza|energetyczna).*$/iu
/** With energy in it, or a share of the day, a text is not a list either, but words from all over the pack. */
const OF_THE_PACK = /\d\s?k(?:cal|J)\b|referencyjnej wartości/iu

/** The list of a product in Open Food Facts. Allergens stand between underscores there, or in tags. null for one that is not in Polish, or was not read well. */
export function listIn(text: string, barcode: string): string | null {
  const list = text.replace(/<[^>]*>/g, '').replaceAll('_', '').replaceAll('&quot;', '"').replace(/\s+/g, ' ').replace(VALUES, '').trim().slice(0, LONGEST_LIST)
  return !isWholePack(list, barcode) && !OF_THE_PACK.test(list) && isList(list) ? list : null
}

/** It breaks off: in the middle of a sentence, or inside of a bracket. */
const BREAKS_OFF = /(?:…|\.{3}|[:(\[/&-]|(?<!\p{L})(?:i|oraz|w tym|z|ze|w|lub|m\.in\.?))\s*$/iu
const isCut = (list: string): boolean => !isBalanced(list) || BREAKS_OFF.test(list)

/** Every bracket that opens closes, and the other way round. Where one does not, something is missing, or stands in another place. */
export function isBalanced(list: string): boolean {
  const open: string[] = []
  for (const sign of list) {
    if ('([{'.includes(sign)) open.push(sign)
    else if (')]}'.includes(sign) && open.pop() !== '([{'[')]}'.indexOf(sign)]) return false
  }
  return open.length === 0
}

/** As listIn, for a text nobody has looked at since a machine read it: what stands before the list goes, and one with a gap is none. */
export function wholeListIn(text: string, barcode: string): string | null {
  const list = listIn(text.replace(/^[\s\S]*?(?<!\p{L})składniki\s*:\s*/iu, ''), barcode)
  return list !== null && isBalanced(list) ? list : null
}

/** "2 jajka", "200 g mąki", "szklanka mleka": that is a recipe. */
const MEASURED = /(?:^|[,;.]\s*)(?:ok\. )?(?:(?:\d+(?:[.,/]\d+)?|pół|½)(?: ?[–-] ?\d+)?\s*(?:g|dag|kg|ml|l|łyż\p{L}*|szklan\p{L}*|szt\p{L}*|ząb\p{L}*|puszk\p{L}*|słoik\p{L}*|opakowa\p{L}*|kost\p{L}*|plast\p{L}*|jaj\p{L}*)|kilka|garść|szczypta)(?!\p{L})/giu
const PRAISES = /(?<!\p{L})(?:nasz\p{L}*|wasz\p{L}*|twoj\p{L}*|twój|pyszn\p{L}*|idealn\p{L}*|doskonał\p{L}*|wyjątkow\p{L}*|poznaj\p{L}*|spróbuj\p{L}*|odkryj\p{L}*|smakuj\p{L}*|powsta\p{L}*|zachwyc\p{L}*|kliknij|zobacz|przejrzyj|list[aęy] składników|kart[aęy]|w skład|cookie\p{L}*)(?!\p{L})/iu

/** The rows of a table of values, which are said to be ingredients on some pages. */
const ROWS = /(?<!\p{L})(?:węglowodany|kwasy tłuszczowe nasycone|w tym (?:cukry|kwasy))(?!\p{L})/iu

/** The whole list, of one product, and nothing but it: what a page of a maker has to say to be believed. */
export function isWholeList(text: string): boolean {
  return text.length > 2 && text.length <= LONGEST_LIST && isList(text) && !isCut(text) && (text.match(MEASURED) ?? []).length < 2 && !PRAISES.test(text) && !ROWS.test(text)
}
