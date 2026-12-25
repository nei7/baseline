import { type Food, type FoodInput, type ShopProduct, normaliseText, typedWords } from '@baseline/shared'
import type { Page } from './parts'
import { type ShelfCard, byFood } from './products'

/** A food in the answer to a search, with its card when a shop sells it. */
export interface FoundFood { food: Food, card: ShelfCard | null }

/** What a search for food found: foods of the app, and things from the sites of the shops and from the leaflets. */
export interface Found {
  foods: FoundFood[]
  shops: ShelfCard[]
  /** The best answer is a thing from a shop: somebody typed a brand. */
  shopsFirst: boolean
}

/** What a search for food brought. */
export interface FoodAnswer {
  /** What was looked for in the end: as typed, or the roots of the words. Empty when nothing was. */
  words: string
  foods: readonly Food[]
  /** Of the shops, the likeliest first; null where the server did not say, and what the device has must do. */
  products: readonly ShopProduct[] | null
  /** In how many other chains the very same thing is, by the id of the product. */
  elsewhere: Readonly<Record<string, number>>
  /** The shops have more than these. */
  isMore: boolean
  /** Something of it is only what the device has. */
  offline: boolean
}

export const nothingFound = (): FoodAnswer => ({ words: '', foods: [], products: [], elsewhere: {}, isMore: false, offline: false })

/** How the server is asked for food. */
export interface FoodQuestions {
  /** Foods of the app and of the person, and `withShops` those that only shops sell too. It forgives mistakes. */
  foods: (query: string, withShops: boolean) => Promise<{ items: readonly Food[], offline: boolean }>
  /** Products of the shops with every word, the likeliest first; null without an answer. */
  products: (query: string) => Promise<Page<ShopProduct> | null>
}

/** The food of the app behind the values on a card; null where there is none yet. */
export const foodIdOf = ({ matched, product }: Pick<ShelfCard, 'matched' | 'product'>): string | null => (matched ? matched.foodId : (product?.foodId ?? null))

/** A product of a shop: the app says where any other food is from, and the person's own are their own. */
export const isShopFood = ({ source, custom }: Food): boolean => source === 'custom' && !custom

/** Shorter than this nothing is looked for. */
export const LEAST_TYPED = 2

/** Polish words change their endings: "jogurty" finds a yoghurt. */
const rootsOf = (words: readonly string[]) => words.map(word => (word.length > 4 ? word.slice(0, -1) : word))
const saysAll = (text: string, words: readonly string[]) => words.every(word => text.includes(word))
const startsAWord = (name: string, word: string) => name.startsWith(word) || name.includes(` ${word}`)

/** Those with all the words. What is not food, as far as its shop or its leaflet says, cannot be eaten. */
const cardsWith = (words: readonly string[], cards: readonly ShelfCard[]) => cards.filter(card => card.category !== null && saysAll(card.text, words))

/** Whether that is what a food is called, give or take an ending. */
const callOf = ({ name, namePl, brand }: Food) => normaliseText(`${namePl ?? ''} ${name} ${brand ?? ''}`)
const isCalled = (food: Food, words: readonly string[]) => saysAll(callOf(food), rootsOf(words))
const isCalledPartly = (food: Food, words: readonly string[]) => rootsOf(words).some(word => callOf(food).includes(word))

/**
 * Asks about the foods and the shops side by side. Where no shop has the words, they are asked for their roots, and where no
 * food is called so either, for whatever is written much alike: people misspell.
 * @param own the cards of the person, which are here.
 */
export async function findFood(query: string, ask: FoodQuestions, own: readonly ShelfCard[]): Promise<FoodAnswer> {
  const typed = query.trim()
  if (typed.length < LEAST_TYPED) return { ...nothingFound(), ...await ask.foods(typed, false).then(({ items, offline }) => ({ foods: items, offline })) }
  const words = typedWords(typed)
  const [{ items: foods, offline }, first] = await Promise.all([ask.foods(typed, false), ask.products(typed)])
  const answer = (said: string, page: Page<ShopProduct> | null, found = foods): FoodAnswer =>
    ({ words: said, foods: found, products: page?.items ?? null, elsewhere: page?.elsewhere ?? {}, isMore: page !== null && page.total > page.items.length, offline: offline || page === null })
  if (first === null || first.items.length > 0 || cardsWith(words, own).length > 0) return answer(typed, first)

  const roots = rootsOf(words)
  const second = roots.join(' ') === words.join(' ') ? first : await ask.products(roots.join(' '))
  if (second === null || second.items.length > 0 || cardsWith(roots, own).length > 0 || foods.some(food => isCalled(food, words))) return answer(roots.join(' '), second)

  const loose = await ask.foods(typed, true)
  return answer(typed, second, loose.offline ? foods : loose.items)
}

/** The things from the shops with every word typed, what is called so first. */
export function cardsFor(query: string, cards: readonly ShelfCard[]): ShelfCard[] {
  const words = typedWords(query)
  if (query.trim().length < LEAST_TYPED || words.length === 0) return []
  const roots = rootsOf(words)
  const found = cardsWith(words, cards)
  const rank = (card: ShelfCard) => {
    const name = normaliseText(card.name)
    return (roots.every(word => startsAWord(name, word)) ? 0 : 4) + (name.startsWith(roots[0]!) ? 0 : 2) + (card.facts ? 0 : 1)
  }
  return (found.length > 0 ? found : cardsWith(roots, cards))
    .map(card => ({ card, rank: rank(card), offered: card.offer !== null && !card.ended }))
    .sort((a, b) => a.rank - b.rank || Number(b.offered) - Number(a.offered) || a.card.name.length - b.card.name.length || a.card.name.localeCompare(b.card.name, 'pl'))
    .map(({ card }) => card)
}

const calledOf = ({ name, brand }: { name: string, brand: string | null }) => `${normaliseText(name)}|${normaliseText(brand ?? '')}`

const foodsOf = ({ product }: ShelfCard) => byFood(product ? [product] : []).map(([foodId]) => foodId)

/**
 * Puts together what was found among the foods and in the shops, so that nothing is there twice. A
 * product of a shop stands with the shops, unless the person has eaten it before: then it is one of
 * their foods.
 * @param cards those of the person, those of the products found and those of the foods. Of the same food in several chains the first counts.
 */
export function foundBy({ words, foods }: Pick<FoodAnswer, 'words' | 'foods'>, cards: readonly ShelfCard[]): Found {
  const sold = new Map(cards.flatMap(card => foodsOf(card).map(foodId => [foodId, card] as const)).reverse())
  const chosen = new Map(cards.flatMap(card => (card.matched?.by === 'person' && card.matched.foodId ? [[card.matched.foodId, card] as const] : [])))
  const isOfShop = (food: Food) => !food.custom && food.lastGrams === null && sold.has(food.id)

  const kept = foods.filter(food => !isOfShop(food)).map(food => ({ food, card: sold.get(food.id) ?? (food.custom ? chosen.get(food.id) : undefined) ?? null }))
  const shown = new Set(kept.map(({ card }) => card?.id))
  const eaten = new Set(kept.map(({ food }) => food.id))
  const own = new Set(kept.filter(({ food }) => food.custom).map(({ food }) => calledOf(food)))
  // The server looks more loosely: what it alone found comes after.
  const shops = [...new Set([...cardsFor(words, cards), ...foods.filter(isOfShop).map(({ id }) => sold.get(id)!)])]
    .filter(card => !shown.has(card.id) && !own.has(calledOf(card)) && !foodsOf(card).some(id => eaten.has(id)))
  // The server puts both in one order only where nobody knows the words as they were typed.
  const isMisspelt = foods.some(isOfShop)
  // The likeliest food comes first. Where even that lacks a word, only the shops know what was meant.
  const isFoodMeant = kept.length > 0 && (isMisspelt ? !isOfShop(foods[0]!) : isCalled(kept[0]!.food, typedWords(words)))
  const shopsFirst = shops.length > 0 && !isFoodMeant
  // What is only written much alike helps somebody who has misspelt, and nobody else: for "skyr" that is starch and apricots.
  return { foods: shopsFirst && !isMisspelt ? kept.filter(({ food }) => isCalledPartly(food, typedWords(words))) : kept, shops, shopsFirst }
}

/** A product of a shop as the food it is on the server, for when the server cannot be asked. */
export function foodOfProduct({ matched, product }: ShelfCard): Food | null {
  if (matched || !product?.foodId || !product.per100) return null
  return { id: product.foodId, source: 'custom', name: product.name, namePl: null, brand: product.brand, category: product.category, ...product.per100, nutrients: {}, servingLabel: null, servingG: null, barcode: null, custom: false, archived: false, lastGrams: null }
}

/** What is known of a thing whose food has to be made first, for the person to compare with the label. */
export function startOf({ name, brand, facts, matched, product }: ShelfCard): Partial<FoodInput> {
  const barcode = matched?.barcode ?? product?.barcode ?? null
  return { ...facts?.per100, name: name.slice(0, 120), brand: brand?.slice(0, 80) ?? null, ...(barcode ? { barcode } : {}) }
}
