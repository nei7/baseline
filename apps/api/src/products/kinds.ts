/**
 * What some shops write beside a name: "do wyboru: kokos lub marakuja", "w plastrach", "klasa I". The app keeps a
 * name only, so what tells which thing it is goes into it: "Bazylia suszona", "Warzywa na patelnię z koperkiem". Of
 * several things under one name it has to be there, as the ingredients of one of them must not be shown as those of all
 * (isOfSeveral).
 */
import { normaliseText } from '@baseline/shared'
import { isOfSeveral } from './maker-match'
import { type Tile, amountOf, withoutDeposit } from './tiles'

/** How many one may buy, which also stands in front of what matters. */
const LIMIT = /\W*limit:?\s*[\d.,]+\s*(?:szt\p{L}*\.?|kg)\s*na\s+\p{L}+\.?/giu
/** What it is good for, and not what it is: "do przyrządzenia w piekarniku lub na patelni", "na rolady lub gulasz". */
export const ITS_USE = /^(?:idealn|doskonał|najleps|nadaj|na (?:rolad|gulasz|grill)|do (?!wyboru))/iu
/** How good it is, where it is from or how it is sold; and what goes without saying, as that pasta is made of durum. */
const SAYS_NOTHING = /(?<!\p{L})(?:klas[ay]|sezon|opakowani|skrzynce|gotow|przygotowani|śwież|wygodn|receptur|polska|hodowl|chów|wyprodukowan|luzem|na wynos|produkt|durum|piec[ua] kamien|pierwszego|konserwant|glutaminian)/iu
/** A few words, and no number but the type of a flour and the share of cocoa or fat. */
const TELLING = /^(?:typ \d+|\d+(?:,\d+)? ?% (?:kakao|tł\p{L}*)|\p{L}[\p{L}-]*(?: [\p{L}-]+){0,4})$/iu
/** Longer ones would fill the whole card. */
const LONGEST = 90

const statementsOf = (beside: string | null | undefined): string[] =>
  (beside ?? '')
    .replace(LIMIT, ';')
    .split(/[;\n•]/)
    .map((statement) => statement.replace(/\s+/g, ' ').replace(/ (?=[,;.:])/g, '').replace(/^[^\p{L}\d]+|[^\p{L}\d%)]+$/gu, ''))
    .filter((statement) => /\p{L}{2}/u.test(statement))

/** A name with what is written beside it, as far as it tells one thing from another: "Ser Gouda w plastrach", "Sorbet (do wyboru: kokos lub marakuja)". */
export function withKind(name: string, beside: string | null | undefined): string {
  const statements = statementsOf(beside).filter((statement) => !ITS_USE.test(statement))
  // A comma alone does not make several of one: "wieprzowa, wędzona, parzona" is a sausage.
  const several = statements.find((statement) => isOfSeveral(statement.replaceAll(',', ' ')))
  if (several) return `${name} (${several.length <= LONGEST ? several : 'różne rodzaje'})`
  const kind = statements.find((statement) => TELLING.test(statement) && !SAYS_NOTHING.test(statement))
  return kind ? `${name} ${kind}` : name
}

/** A product, and what its shop writes beside the name. */
export interface Described {
  tile: Tile
  beside: string | null | undefined
}

/**
 * The products, each with a name of its own as far as the words beside it allow. Those that share a brand, a name and a
 * size, as three bars with different nuts in them, get the first of these words as well: the app would take
 * them for one thing (namedTheSame), or show what is in one of them at all three.
 */
export function toldApart(things: readonly Described[]): Tile[] {
  const wordsBy = new Map<string, Set<string>>()
  const all = things.map(({ tile, beside }) => {
    const { brand, name, size } = tile
    const key = JSON.stringify([brand, normaliseText(name), amountOf(name, size)])
    const words = statementsOf(beside)[0] ?? ''
    wordsBy.set(key, (wordsBy.get(key) ?? new Set()).add(words))
    return { tile, key, words }
  })
  return all.map(({ tile, key, words }) => (wordsBy.get(key)!.size > 1 && words !== '' && !tile.name.endsWith(words) ? { ...tile, name: `${tile.name} ${words}` } : tile))
}

const COUNT = String.raw`(?:\d+\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*`
const UNIT = String.raw`(?:kg|gr?|da?g|dkg|ml|cl|l(?:itr\p{L}*)?)`
const MEASURE = new RegExp(`(?:${COUNT}${UNIT}\\s*\\+\\s*)*${COUNT}(?:${UNIT}|szt(?:uk\\p{L}*)?)(?![\\p{L}\\d])`, 'giu')
/** The size a name has last, but for what is in brackets, as the pieces of a pack are: "40 g (20 x 2 g)", "90 g + 10 g (100 g)". */
export function sizeIn(name: string): string | null {
  const said = withoutDeposit(name)
  return (said.replace(/\([^)]*\)/g, ' ').match(MEASURE) ?? said.match(MEASURE))?.at(-1) ?? null
}

const SIZES = /\d[\d\s.,x]*(?:(?:(?:k?g|m?l)?\s*\/|[–-])\s*\d[\d\s.,x]*)+(?:k?g|m?l|szt)(?!\p{L})/iu

/**
 * A name with its size. "Opak. 100/125/130 g" and "220-160 g" are the sizes of several kinds, or of several packs. None of
 * them is that of the whole, so they stand in the name: "Chrupki (różne rodzaje, 150-120 g)".
 */
export function sized(name: string, text: string | null | undefined): Pick<Tile, 'name' | 'size'> {
  const size = text?.trim() ?? ''
  const sizes = SIZES.exec(size)?.[0]
  if (sizes === undefined) return { name, size: /^sztuka$/i.test(size) ? '1 szt.' : size || null }
  return { name: name.endsWith(')') ? `${name.slice(0, -1)}, ${sizes})` : `${name} (${isOfSeveral(name) ? '' : 'różne opakowania, '}${sizes})`, size: null }
}
