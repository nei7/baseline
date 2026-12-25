/**
 * Offers of shops: which of them are for a thing on the shopping list or in a recipe, what they
 * cost per kilogram, and which is the best one. Pure functions: the app works with them in a shop,
 * without a connection.
 *
 * Names are compared word by word, with the endings of Polish declension taken off. It is a rule of
 * thumb that can miss an offer and now and then show a wrong one, so a screen always shows the
 * name as it stands in the leaflet.
 */
import type { LocalDate } from '../dates'
import type { Aisle } from './shopping'
import { normaliseText } from './text'

/** What the amount of an offer is counted in. Kilograms and litres are 1000 of the first two. */
export const OFFER_UNITS = ['g', 'ml', 'piece'] as const
export type OfferUnit = (typeof OFFER_UNITS)[number]

// ---- the words of a name ----------------------------------------------------------------------

/** Longest first. */
const ENDINGS = ['ami', 'ach', 'ych', 'ich', 'ego', 'emu', 'ymi', 'imi', 'iej', 'ow', 'om', 'ej', 'ia', 'ie', 'iu', 'ii', 'a', 'e', 'i', 'o', 'u', 'y']
const SHORTEST_STEM = 3

/** Other words for the same thing in a shop, as stems. */
const SAME: Record<string, string> = { marchewk: 'marchew', marchw: 'marchew', jaj: 'jajk', kartofl: 'ziemniak', pomidork: 'pomidor', uda: 'udo', udk: 'udo', konserwow: 'puszk', prazon: 'palon', zageszczon: 'skondensowan' }

function stem(word: string): string {
  // Poppy seed, which would otherwise be the stem of flour.
  if (word === 'mak') return 'mak-seed'
  // The e that comes and goes: ogórek, ogórki.
  const base = word.length >= 5 && /e[kc]$/.test(word) ? `${word.slice(0, -2)}${word.at(-1)}` : word
  const ending = base === word ? ENDINGS.find((end) => word.endsWith(end) && word.length - end.length >= SHORTEST_STEM) : undefined
  const cut = ending ? base.slice(0, -ending.length) : base
  return SAME[cut] ?? cut
}

const stems = (words: string): Set<string> => new Set(words.split(' ').map(stem))

/** Words that say nothing about which product it is: its state, its quality, its packaging. */
const IDLE = stems('oraz bez dla kolo okolo swieze surowe suche obrane odsaczone cale kurze luz luzem polskie krajowe eko bio ekologiczne wolny wybieg uht klasa duze male niesolone kuchenna jodowana uniwersalna skora skorka kosci tluszczu sztuka sztuki opakowanie rozne rodzaje wybrane extra premium')

/**
 * Words that make another product of it. Peanut butter is no butter, and tinned tomatoes are not
 * what a salad is made of: when only one of two names has such a word, they are different things.
 */
const CHANGING = stems('puszki sloika suszone mrozone wedzone kiszone konserwowe marynowane mielona granulowany proszku topiony skondensowane modyfikowane zsiadle czekoladowe roslinne wegetarianskie kokosowe orzechowe migdalowe sojowe owsiane ryzowe kukurydziane ziemniaczane gryczana przepiorcze')

/** Families: "cheese" on offer says nothing about feta. On a list, "cheese" means any. */
const FAMILIES = stems('ser sok sos maka kasza olej orzechy mieso fasola pasta napoj platki przyprawa ziola nasiona')

interface Words {
  /** What it is; the rest says which one. */
  head: string
  all: Set<string>
}

const stemsIn = (name: string): string[] =>
  normaliseText(name)
    .replace(/\([^)]*\)/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3 && !/\d/.test(word))
    .map(stem)
    .filter((word) => !IDLE.has(word))

/** The words of a name that tell products apart, without their endings. */
export const nameStems = (name: string): Set<string> => new Set(stemsIn(name))

function wordsOf(name: string): Words | null {
  const words = stemsIn(name)
  // "Filet z piersi kurczaka" is the breast.
  if (words.length > 1 && words[0] === 'filet') words.shift()
  const head = words[0]
  return head === undefined ? null : { head, all: new Set(words) }
}

/**
 * The word of a name that says what a thing is, without its ending. Of two names with different
 * ones neither is for the other (isOfferFor), so a long list is looked through by it first.
 */
export const nameHead = (name: string): string | null => wordsOf(name)?.head ?? null

const within = (inner: Set<string>, outer: Set<string>): boolean => [...inner].every((word) => outer.has(word))

function isFor(wanted: Words, offered: Words): boolean {
  if (wanted.head !== offered.head) return false
  for (const word of CHANGING) if (wanted.all.has(word) !== offered.all.has(word)) return false
  if (within(wanted.all, offered.all)) return true
  return within(offered.all, wanted.all) && !(offered.all.size === 1 && FAMILIES.has(offered.head))
}

/** Whether an offer for `offered` is of use to somebody who needs `wanted`. */
export function isOfferFor(wanted: string, offered: string): boolean {
  const [a, b] = [wordsOf(wanted), wordsOf(offered)]
  return a !== null && b !== null && isFor(a, b)
}

// ---- in the kitchen ---------------------------------------------------------------------------

/** Of CHANGING, how a thing is kept. Frozen is not here: in a dish it does as well as fresh. */
const KEPT = stems('puszki sloika suszone wedzone kiszone marynowane mielona granulowany proszku topiony skondensowane')
/** How a spice is sold, which a jar of it does not always say. */
const DRIED = stems('suszone mielona granulowany proszku')
/** What goes without saying: sausage for cooking is smoked, olives come in brine. */
const UNSAID: Record<string, string> = { kielbas: 'wedzon', oliwk: 'puszk' }

/** Things of which another kind does as well: penne for spaghetti, a yellow pepper for a red one. */
const ANY_KIND = stems('makaron ryz chleb ziemniaki pomidory papryka cebula salata dynia losos kielbasa oliwki pieczarki mozzarella twarog smietana smietanka')

/** What comes after such a word is what a ready-made thing has in it, or is meant for. */
const PHRASE = /\s(?:z|ze|w|we|o|na|do)\s/u

const except = (words: Set<string>, ...left: (string | undefined)[]): Set<string> => new Set([...words].filter((word) => !left.includes(word)))

/** Something somebody has or wants to cook with. The shelf says what its name may leave out: that chickpeas are tinned. */
export interface OnHand {
  name: string
  aisle: Aisle
}

/**
 * Whether something can go into a dish that asks for `wanted`. Kinder than isOfferFor, which is
 * about buying the very thing: another shape of pasta or another sausage will do, and frozen does
 * for fresh. A flavoured or filled thing does not do for a plain one. `wanted` is the name of the
 * food as the catalogue has it: ", surowy" in it says that a tinned one will not do.
 */
export function goesInto(wanted: string, { name, aisle }: OnHand): boolean {
  const [asked, there] = [wordsOf(wanted), wordsOf(name)]
  if (!asked || !there || asked.head !== there.head) return false
  const { head } = asked
  const [a, b] = [asked, there].map(({ all }) => except(all, 'mrozon', UNSAID[head])) as [Set<string>, Set<string>]
  if (![...KEPT].some((word) => b.has(word))) {
    if (aisle === 'canned' && UNSAID[head] !== 'puszk') {
      if (/, (?:surow|śwież)/u.test(wanted)) return false
      if (a.has('puszk')) b.add('puszk')
    }
    if (aisle === 'seasoning') for (const word of DRIED) a.delete(word)
  }
  for (const word of KEPT) if (a.has(word) !== b.has(word)) return false
  if (isFor({ head, all: a }, { head, all: b })) return true
  // Among the spices "papryka" is the powder: no other kind of it does.
  if (aisle === 'seasoning') return false
  const added = name.split(PHRASE).slice(1).flatMap(stemsIn)
  if (added.some((word) => !a.has(word))) return false
  if ([...a].some((word) => word !== head && !KEPT.has(word) && b.has(word))) return true
  return ANY_KIND.has(head) && [...CHANGING].every((word) => a.has(word) === b.has(word))
}

/** How a thing is sold or cut, which changes nothing about which product it is. */
const PACKING = stems('waga wage plastry pakowany prozniowo paczkowane opak szt deserowa mega paka')

/** What the names of one product have in common: just its words, in any order, its share of fat or cocoa ("3,2%") and the type of a flour ("typ 500"). null when it has no words. */
export function nameKey(name: string): string | null {
  const words = [...nameStems(name)].filter((word) => !PACKING.has(word)).sort()
  const numbers = [...name.matchAll(/(\d+(?:[.,]\d+)?)\s*%|\btyp\s*(\d+)/gi)].map(([, share, type]) => (share ? `${Number(share.replace(',', '.'))}%` : type!)).sort()
  return words.length === 0 ? null : [...words, ...numbers].join(' ')
}

/**
 * Looks up the things with the same key of their name. Much stricter than nameFinder: for telling
 * that two shops, or a shop and its leaflet, mean one product, where a wrong picture or price would
 * be worse than none.
 */
export function namesakeFinder<Item>(items: readonly Item[], nameOf: (item: Item) => string): (name: string) => Item[] {
  const byKey = new Map<string, Item[]>()
  for (const item of items) {
    const key = nameKey(nameOf(item))
    if (key !== null) byKey.set(key, [...(byKey.get(key) ?? []), item])
  }
  return (name) => byKey.get(nameKey(name) ?? '') ?? []
}

// ---- prices -----------------------------------------------------------------------------------

export interface Priced {
  /** In grosze; null when the leaflet gives only a condition ("2 + 1 gratis"). */
  priceGr: number | null
  amount: number | null
  unit: OfferUnit | null
}

export interface UnitPrice {
  gr: number
  per: 'kg' | 'l' | 'piece'
}

const BASE: Record<OfferUnit, { size: number, per: UnitPrice['per'] }> = { g: { size: 1000, per: 'kg' }, ml: { size: 1000, per: 'l' }, piece: { size: 1, per: 'piece' } }

/** What a kilogram, a litre or a piece costs; null when the offer does not say how much there is. */
export function unitPrice({ priceGr, amount, unit }: Priced): UnitPrice | null {
  if (priceGr === null || amount === null || unit === null || amount <= 0) return null
  const { size, per } = BASE[unit]
  return { gr: Math.round((priceGr * size) / amount), per }
}

/**
 * Grams of protein a złoty buys at the price of an offer, from what 100 g of its product has (100 ml
 * where it is sold by volume, as the values of a drink are). null when the offer does not say how
 * much there is by weight or volume: a piece weighs what it weighs.
 */
export function proteinPerZloty({ priceGr, amount, unit }: Priced, proteinPer100: number): number | null {
  if (priceGr === null || amount === null || unit === null || unit === 'piece' || amount <= 0) return null
  return (proteinPer100 * amount) / priceGr
}

/** Those priced by weight or volume first, then by the piece, then the rest; the cheapest of each first. */
export function byPrice(a: Priced, b: Priced): number {
  const key = (offer: Priced): [number, number] => {
    const unit = unitPrice(offer)
    if (unit) return [unit.per === 'piece' ? 1 : 0, unit.gr]
    return [offer.priceGr === null ? 3 : 2, offer.priceGr ?? 0]
  }
  const [x, y] = [key(a), key(b)]
  return x[0] - y[0] || x[1] - y[1]
}

// ---- offers -----------------------------------------------------------------------------------

export interface OfferLike extends Priced {
  /** What it is in plain words ("marchew"), which is what names are compared with. */
  product: string
  validFrom: LocalDate
  validTo: LocalDate
}

export const isValidOn = ({ validFrom, validTo }: Pick<OfferLike, 'validFrom' | 'validTo'>, date: LocalDate): boolean => validFrom <= date && date <= validTo

/** Looks up what is for a name, by the rule of isOfferFor. Made once for a list and asked for every row of a screen. */
export function nameFinder<Item>(items: readonly Item[], nameOf: (item: Item) => string): (name: string) => Item[] {
  const byHead = new Map<string, { item: Item, words: Words }[]>()
  for (const item of items) {
    const words = wordsOf(nameOf(item))
    if (words) byHead.set(words.head, [...(byHead.get(words.head) ?? []), { item, words }])
  }
  return (name) => {
    const wanted = wordsOf(name)
    if (!wanted) return []
    return (byHead.get(wanted.head) ?? []).filter(({ words }) => isFor(wanted, words)).map(({ item }) => item)
  }
}

/** Looks up the offers for a name, the cheapest first. */
export function offerFinder<Offer extends OfferLike>(offers: readonly Offer[]): (name: string) => Offer[] {
  const find = nameFinder(offers, (offer) => offer.product)
  return (name) => find(name).sort(byPrice)
}
