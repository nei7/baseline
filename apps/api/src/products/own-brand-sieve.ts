/**
 * Which products of the own brands of the chains in the export of Open Food Facts are fit to be shown
 * as products of the shop, and on which shelf. scripts/build-product-catalog.ts makes
 * data/own-brand-products.json of them; what the shop lists already is left out later, when the
 * products are looked at again (own-brand-products.ts), for that changes from week to week.
 *
 * The shops sell abroad under the same brands, so anybody travelling adds things nobody here has seen;
 * packs change, and things go. What is left has values, a photograph of its front, a photograph of 2024
 * or later, and a name in Polish.
 */
import { type Aisle, type FoodCategory, type LocalDate, aisleOf, nameStems, normaliseText } from '@baseline/shared'
import { canHave } from '../nutrition/plain-food'
import type { ProductRow } from '../nutrition/product-catalog'
import { possible, textOf } from './labels'
import { type OwnBrandRow, inPolish } from './own-brand-products'
import { chainNamed, chainOf } from './own-brands'

/** Older ones are of things that may be long gone. Some of them are not: of 395 products that Glovo has for Biedronka and somebody took a photograph of, 128 have none as late. */
const PHOTOGRAPHED_SINCE: LocalDate = '2024-01-01'

export interface ExportedProduct {
  row: ProductRow
  /** As people typed them, with commas between. */
  brands: string
  stores: string
  /** "en:dairies,en:yogurts": from the widest to the narrowest. */
  tags: string
  /** The day of the last photograph, of any side of the pack: the export does not say which. */
  photographedOn: LocalDate | null
}

// ---- the language of a name ----------------------------------------------------------------------

const POLISH_LETTER = /[ąćęłńśźż]/i
/** "Ogórki kiszone". It is in Spanish and Hungarian too, though seldom like that: enough for the name it stands in, but nothing is learnt from it. */
const LIKE_POLISH = /ó(?=\p{L})(?!n|bo)/iu
/** "Purée" and "café" are on Polish packs as well, and "jogurtové" is not. */
const POLISH_ALPHABET = /^([a-ząćęłńóśźż]|ée|(?<=caf|pok)é)*$/i
const isForeign = (text: string): boolean => !POLISH_ALPHABET.test(text.replace(/\P{L}/gu, ''))
/** With a Polish letter, and none from elsewhere. */
export const isSurelyPolish = (text: string): boolean => POLISH_LETTER.test(text) && !isForeign(text)

/** How much of a name has to be Polish, in each round of learning. The last one is what counts. */
const POLISH_ENOUGH = [0.08, 0.45, 0.6]

/**
 * Tells whether a name is in Polish. A name with a Polish letter is, but many have none ("Ser gouda",
 * "Pierogi z serem"), as people leave them out as well. So the words are learnt from the names: "mleko"
 * stands next to words with such letters in 27 names of 100 and "milk" in 1. Names made of words like
 * "mleko" are taken for Polish, and in the next round all of them are what is learnt from, by which
 * "mleko" gets to 99 and "milk" to 4.
 *
 * Tried on 2026-12-23 on the 2,320 products of the chains with a photograph of 2024 or later. Of the 1,603
 * without a Polish letter it takes 892; among them are a few dozen that are written the same in any language
 * ("Skyr", "Passata"), and "Riso per risotto". Lost are about 40 Polish ones made of rare words ("Kolba
 * kukurydzy") or of half English ones ("Protein baton").
 */
export function polishNames(names: readonly string[]): (name: string) => boolean {
  const wordsOf = (name: string) => [...new Set(normaliseText(name).match(/\p{L}+/gu) ?? [])]
  const words = names.map(wordsOf)
  let areTaken = names.map(isSurelyPolish)
  let isPolish = (_name: string): boolean => false
  for (const enough of POLISH_ENOUGH) {
    const seen = new Map<string, { all: number, polish: number }>()
    words.forEach((its, at) => {
      for (const word of its) {
        const { all, polish } = seen.get(word) ?? { all: 0, polish: 0 }
        seen.set(word, { all: all + 1, polish: polish + Number(areTaken[at]) })
      }
    })
    const share = (word: string) => {
      const found = seen.get(word)
      return found ? found.polish / found.all : 0
    }
    isPolish = (name) => {
      if (isForeign(name)) return false
      const its = wordsOf(name)
      return POLISH_LETTER.test(name) || (its.length > 0 && its.reduce((sum, word) => sum + share(word), 0) / its.length >= enough)
    }
    areTaken = names.map(isPolish)
  }
  return (name) => isPolish(name) || (LIKE_POLISH.test(name) && !isForeign(name))
}

// ---- the shelf -----------------------------------------------------------------------------------

/** What the tags say a product is; the first line with one of them. The narrow ones come first, as a pizza is a snack and has cheese on it too. */
const SHELVES: [tags: string, FoodCategory][] = [
  ['ice-creams-and-sorbets ice-creams frozen-desserts', 'sweets'],
  ['fish-preparations fish-fingers', 'fish'],
  ['pates meat-spreads canned-meats', 'sausages'],
  ['meals soups dried-soups pizzas sandwiches prepared-salads pierogi sushi stuffed-pastas gnocchi breaded-products meat-analogues meat-alternatives tofu hummus crepes-and-pancakes', 'meals'],
  ['plant-based-milk-alternatives milk-substitutes', 'beverages'],
  ['margarines vegetable-oils lard', 'fats_oils'],
  ['dairies eggs butters dairy-spreads non-dairy-yogurts cheese-substitutes', 'dairy_eggs'],
  ['nut-butters peanut-butters', 'nuts_seeds'],
  ['sweet-spreads jams honeys sugars sweeteners', 'sweets'],
  ['sauces broths bouillons dressings', 'soups_sauces'],
  ['canned-fishes canned-seafood fishes seafood', 'fish'],
  ['pickles canned-vegetables canned-legumes canned-tomatoes canned-plant-based-foods olives dried-tomatoes tomato-pastes tomato-purees sauerkrauts', 'vegetables'],
  ['spices herbs-and-spices salts vinegars food-additives baker-s-yeast', 'spices'],
  ['breads flatbreads crispbreads puffed-cereal-cakes viennoiseries breadcrumbs pie-dough', 'baked'],
  ['pastas noodles rices groats flours breakfast-cereals cereal-grains mueslis cereal-flakes flakes', 'grains'],
  ['crisps salty-snacks popcorn', 'snacks'],
  ['dried-fruits', 'fruits'],
  ['nuts', 'nuts_seeds'],
  ['legumes pulses dried-beans', 'legumes'],
  ['seeds', 'nuts_seeds'],
  ['cocoa-powders beverages juices-and-nectars waters teas coffees smoothies', 'beverages'],
  ['sweet-snacks biscuits-and-cakes confectioneries chocolates bars desserts dessert-mixes', 'sweets'],
  ['prepared-meats sausages hams polish-meat-products bacon', 'sausages'],
  ['poultries poultry chickens turkeys chicken-and-its-products', 'poultry'],
  ['pork', 'pork'],
  ['beef', 'beef'],
  ['potatoes-and-their-products frozen-vegetables vegetables fresh-vegetables tomatoes', 'vegetables'],
  ['fruits berries fresh-fruits', 'fruits'],
  ['condiments', 'spices']
]
const CATEGORY_OF = SHELVES.map(([tags, category]) => [new Set(tags.split(' ')), category] as const)

const CANNED = new Set(['canned-foods', 'canned-fishes', 'pickles', 'pates', 'olives', 'dried-tomatoes', 'tomato-pastes', 'tomato-purees'])
const DRY = new Set(['instant-noodles', 'dried-soups', 'dried-fruits'])
/** Almost all of their products with tags are frozen, 111 of 116 on 2026-12-23, and all 32 of those in the shops. */
const FROZEN_BRANDS: ReadonlySet<string | null> = new Set(['Ballino', 'Bon Gelati', 'Diuna', 'Gelatelli', 'Marletto', 'Mroźna Kraina', 'Mroźny Ogród'])
const FOR_CHILDREN = new Set(['baby-foods', 'baby-milks'])

const tagsOf = (tags: string): string[] => tags.split(',').flatMap((tag) => (tag === '' ? [] : [tag.replace(/^[a-z]{2}:/, '')]))
const isAny = (tags: readonly string[], of: ReadonlySet<string>) => tags.some((tag) => of.has(tag))

interface Place {
  category: FoodCategory
  aisle: Aisle
}

/** Where a thing belongs by its tags; null where they do not say, as for a quarter of these products. */
function placeTagged(tags: readonly string[]): Place | null {
  const category = CATEGORY_OF.find(([names]) => isAny(tags, names))?.[1]
  if (!category) return null
  const aisle = tags.some((tag) => tag.startsWith('frozen-') || tag.startsWith('ice-cream')) ? 'frozen' : isAny(tags, CANNED) ? 'canned' : isAny(tags, DRY) ? 'dry' : aisleOf({ name: '', category })
  return { category, aisle }
}

/** In so many names, and in so many of 100 of them, a first word has to go with one category to stand for it. "Filet" does not. */
const LEARNT = { names: 6, share: 0.85 }
/** A bar is called after what it tastes of: "Smoothie bar truskawka". */
const BAR = /(^| )(bar|baton(y|ik\S*)?)( |$)/
const firstWord = (name: string): string => (BAR.test(normaliseText(name)) ? 'baton' : ([...nameStems(name)][0] ?? ''))

/** What stands there the most often, and how often. */
function usual<Item>(items: readonly Item[]): [Item, number] {
  const times = new Map<Item, number>()
  for (const item of items) times.set(item, (times.get(item) ?? 0) + 1)
  return [...times].reduce((a, b) => (b[1] > a[1] ? b : a))
}

/**
 * Where a thing belongs: by its tags or, where they do not say, by the first word of its name, learnt from
 * those with tags, for a "Jogurt" is dairy. Tried on 2026-12-23 on 333 products whose shop says the
 * category: the tags are right about 297, wrong about 20 and silent about 16, and the first word alone is
 * right about 221, wrong about 8 and silent about the rest.
 */
export function placeFinder(products: readonly Pick<ExportedProduct, 'row' | 'tags'>[]): (name: string, tags: string) => Place | null {
  const learnt = new Map<string, Place[]>()
  for (const { row: [, name], tags } of products) {
    const place = placeTagged(tagsOf(tags))
    if (place === null) continue
    const word = firstWord(name)
    const seen = learnt.get(word)
    if (seen) seen.push(place)
    else learnt.set(word, [place])
  }
  const placeNamed = (name: string): Place | null => {
    const places = learnt.get(firstWord(name)) ?? []
    if (places.length < LEARNT.names) return null
    const [category, times] = usual(places.map((place) => place.category))
    if (times < LEARNT.share * places.length) return null
    return { category, aisle: usual(places.filter((place) => place.category === category).map(({ aisle }) => aisle))[0] }
  }
  return (name, tags) => placeTagged(tagsOf(tags)) ?? placeNamed(name)
}

// ---- the sieve -----------------------------------------------------------------------------------

const NOT_FOOD = new Set(['alcoholic-beverages', 'pet-food', 'non-food-products'])
/** Wine and beer by their names, unless there is no alcohol in them, and what is taken by the dose. */
const NOT_FOOD_NAMED = /^(piwo|wino|wodka|likier|nalewka|cydr|grzaniec)\b(?!.*(bezalk|0[.,]0))|suplement|elektrolit|\b(wp[ci]|whey)\b|^bialko (?!jaj)/

/**
 * Numbers of France and Belgium. What Carrefour has made for its shops there people have noted for Poland as well, but of
 * the 648 such things only 97 were in its shops here on 2026-12-25. Those of Auchan and E.Leclerc are sold here by the hundred.
 */
const OF_FRANCE = /^(?:3\d\d|54\d)\d{10}$/

/** The products of the own brands of the chains that are fit to be shown, of all those in the export. */
export function ownBrandRows(all: readonly ExportedProduct[]): OwnBrandRow[] {
  const isPolish = polishNames(all.map(({ row: [, name] }) => inPolish(name)))
  const placeOf = placeFinder(all)
  return all.flatMap(({ row, brands, stores, tags: tagged, photographedOn }): OwnBrandRow[] => {
    const [barcode, name, made, , kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG, picture] = row
    if (picture === null || photographedOn === null || photographedOn < PHOTOGRAPHED_SINCE || !isPolish(inPolish(name))) return []
    const from = chainOf({ barcode, name, brands, stores })
    const tags = tagsOf(tagged)
    if (!from || (from.chain === 'Carrefour' && OF_FRANCE.test(barcode)) || isAny(tags, NOT_FOOD) || NOT_FOOD_NAMED.test(normaliseText(name))) return []
    const values = possible({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG })
    const { category, aisle } = placeOf(name, tagged) ?? { category: null, aisle: 'other' as const }
    // Values it cannot have would be passed over later, and then it would be guessed at from others: from itself as well.
    if (!values || !canHave(values, { name, category })) return []
    const brand = from.brand ?? (made !== null && chainNamed(made) === null ? textOf(made) : null)
    return [[barcode, from.chain, photographedOn, brand, ...(isAny(tags, FOR_CHILDREN) ? ([null, 'children'] as const) : ([category, FROZEN_BRANDS.has(brand) ? 'frozen' : aisle] as const))]]
  })
}
