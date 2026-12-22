import { type Food, type FoodInput, normaliseText } from '@baseline/shared'
import { type ShelfCard, twinsOf } from './products'

/** A food in the answer to a search, with its card when a shop sells it. */
export interface FoundFood { food: Food, card: ShelfCard | null }

/** What a search for food found: foods of the app, and things from the sites of the shops and from the leaflets. */
export interface Found {
  foods: FoundFood[]
  shops: ShelfCard[]
  /** The best answer is a thing from a shop: somebody typed a brand. */
  shopsFirst: boolean
}

/** The food of the app behind the values on a card; null where there is none yet. */
export const foodIdOf = ({ matched, product }: Pick<ShelfCard, 'matched' | 'product'>): string | null => (matched ? matched.foodId : (product?.foodId ?? null))

const wordsOf = (query: string) => normaliseText(query).split(/\s+/).filter(Boolean)
const startsAWord = (name: string, word: string) => name.startsWith(word) || name.includes(` ${word}`)

/**
 * The things from the shops with every word typed, what is called so first. What is not food, as
 * far as its shop or its leaflet says, cannot be eaten.
 */
export function cardsFor(query: string, cards: readonly ShelfCard[]): ShelfCard[] {
  const words = wordsOf(query)
  if (query.trim().length < 2 || words.length === 0) return []
  const withWords = (all: readonly string[]) => cards.filter(card => card.category !== null && all.every(word => card.text.includes(word)))
  const found = withWords(words)
  // Polish words change their endings: "jogurty" finds a yoghurt.
  const roots = words.map(word => (word.length > 4 ? word.slice(0, -1) : word))
  const rank = (card: ShelfCard) => {
    const name = normaliseText(card.name)
    return (roots.every(word => startsAWord(name, word)) ? 0 : 4) + (name.startsWith(roots[0]!) ? 0 : 2) + (card.facts ? 0 : 1)
  }
  return (found.length > 0 ? found : withWords(roots))
    .map(card => ({ card, rank: rank(card), offered: card.offer !== null && !card.ended }))
    .sort((a, b) => a.rank - b.rank || Number(b.offered) - Number(a.offered) || a.card.name.length - b.card.name.length || a.card.name.localeCompare(b.card.name, 'pl'))
    .map(({ card }) => card)
}

const calledOf = ({ name, brand }: { name: string, brand: string | null }) => `${normaliseText(name)}|${normaliseText(brand ?? '')}`

/**
 * Puts together what the server found among the foods and what the device knows from the shops,
 * so that nothing is there twice. A product of a shop stands with the shops, unless the person
 * has eaten it before: then it is one of their foods.
 */
export function foundBy(query: string, foods: readonly Food[], cards: readonly ShelfCard[]): Found {
  const sold = new Map(cards.flatMap(card => (card.product ? [card.product, ...twinsOf(card.product)] : []).flatMap(({ foodId }) => (foodId ? [[foodId, card] as const] : []))))
  const chosen = new Map(cards.flatMap(card => (card.matched?.by === 'person' && card.matched.foodId ? [[card.matched.foodId, card] as const] : [])))
  const isOfShop = (food: Food) => !food.custom && food.lastGrams === null && sold.has(food.id)

  const kept = foods.filter(food => !isOfShop(food)).map(food => ({ food, card: sold.get(food.id) ?? (food.custom ? chosen.get(food.id) : undefined) ?? null }))
  const shown = new Set(kept.map(({ card }) => card?.id))
  const own = new Set(kept.filter(({ food }) => food.custom).map(({ food }) => calledOf(food)))
  // The server looks more loosely: what it alone found comes after.
  const shops = [...new Set([...cardsFor(query, cards), ...foods.filter(isOfShop).map(({ id }) => sold.get(id)!)])]
    .filter(card => !shown.has(card.id) && !own.has(calledOf(card)))
  return { foods: kept, shops, shopsFirst: shops.length > 0 && (kept.length === 0 || (foods.length > 0 && isOfShop(foods[0]!))) }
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
