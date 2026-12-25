/**
 * What is known of a product of a shop beyond its name and price: what 100 g of it has, what it is
 * made of, and how good it is for health. The page of the shop has the last word. Where it is
 * silent, that of the maker may tell (maker-match.ts), then whoever knows the barcode: another shop, whose copy of the
 * label is newer than what people typed into Open Food Facts, and then those. After them comes a product of
 * just this name there, or of just these ingredients. An apple is what every apple is. Only then come estimates, and they say so.
 *
 * It takes some milliseconds for one product, so for those of the shops it is done in the background and kept
 * in the database (worked.ts).
 */
import { type FoodScore, type IngredientsFrom, type Macros, type SourcePage, type ValuesFrom, normaliseText } from '@baseline/shared'
import { sameRecipe, valuesLike } from '../nutrition/alike'
import { isAsServed } from '../nutrition/as-served'
import { asOnLabel } from '../nutrition/ingredient-shares'
import { canHave, isBySpoon, isNotRated, plainFood } from '../nutrition/plain-food'
import { isBalanced } from '../nutrition/printed-list'
import { type ProductRow, amountOf, ingredientsUnder, listedProducts, productUnder, sameProducts } from '../nutrition/product-catalog'
import { scoreOf } from '../nutrition/rated'
import type { ShopProduct } from './facts'
import { LISEK, lisekPage } from './lisek'
import { type BarcodeAnswer, type MakerProductFile, makerProducts } from './maker-file'
import { type PageSays, isOfSeveral, makerPageOf, shareWords } from './maker-match'

export interface KnownProduct {
  per100: Macros | null
  per100From: ValuesFrom | null
  ingredients: string | null
  ingredientsFrom: IngredientsFrom | null
  score: FoodScore | null
  /** The pages of the maker or of another shop the values and the list are from, where that is so. */
  per100Page: SourcePage | null
  ingredientsPage: SourcePage | null
  /** How much is in a pack, as the same product in the copy of Open Food Facts has it printed. */
  quantity: string | null
  /** Food for small children, by the shelf it stands on or by its maker. */
  forChildren: boolean
}

const macrosOf = ([, , , , kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG]: ProductRow): Macros => ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG })

/** A list with a gap, or in pieces, may still say what things are alike, but it is not shown as that of a product. */
function wholeListOf(barcode: string): string | null {
  const list = ingredientsUnder(barcode)
  return list !== null && isBalanced(list) ? list : null
}

/** Of several entries of one product the one in the middle: some have a slip of the pen. Those with a list first, for it says more. */
function typical(rows: ProductRow[]): ProductRow | null {
  const listed = rows.filter(([barcode]) => wholeListOf(barcode) !== null)
  const some = (listed.length > 0 ? listed : rows).toSorted((a, b) => a[4] - b[4] || a[0].localeCompare(b[0]))
  return some[Math.floor((some.length - 1) / 2)] ?? null
}

const tenth = (value: number) => Math.round(value * 10) / 10
const rounded = ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }: Macros): Macros => {
  const part = (value: number | null) => value === null ? null : tenth(value)
  return { kcal: Math.round(kcal), proteinG: tenth(proteinG), fatG: tenth(fatG), carbsG: tenth(carbsG), fiberG: part(fiberG), sugarsG: part(sugarsG), satFatG: part(satFatG), saltG: saltG === null ? null : Math.round(saltG * 100) / 100 }
}

/** All that goes into the working out. */
export interface ToKnow extends Pick<ShopProduct, 'name' | 'brand' | 'amount' | 'unit' | 'category' | 'aisle' | 'barcode' | 'per100' | 'ingredients' | 'forChildren'> {
  /** What it is in plain words, where the name has the brand in it. */
  what?: string
}

/** "Coca-Cola lub Coca-Cola Zero", "Zestaw słodyczy", "Wszystkie wędliny": of several things that have little in common a name alone says nothing. */
const SEVERAL = /^zestaw |(wszystkie|selekcja) (\S+ )?wedlin|(,(?!\d)| lub | i ).*\b(zero|light|bez cukru)\b|\b(zero|light|bez cukru)\b.*(,(?!\d)| lub | i )/

/** Whether nothing is to be told of what is in a thing: food for small children, whose needs are others, and a name of several things of which nobody has said more. */
export const isUntold = ({ name, brand }: Pick<ToKnow, 'name' | 'brand'>, { forChildren, per100, ingredients }: Pick<KnownProduct, 'forChildren' | 'per100' | 'ingredients'>): boolean =>
  forChildren || isNotRated({ name, brand }) || (per100 === null && ingredients === null && SEVERAL.test(normaliseText(name)))

/** What somebody says of the product, and where. */
interface Said {
  from: IngredientsFrom
  list: string | null
  values: Macros | null
  page?: SourcePage
}

/** What another chain says of the product with the same barcode. */
export interface ElsewhereSays extends Pick<BarcodeAnswer, 'name' | 'ingredients' | 'per100'> {
  page: SourcePage
}

/** What the maker, the shop Lisek, other chains and Open Food Facts itself say of a product, as far as they were asked. */
export interface Asked {
  maker: PageSays | null
  lisek: BarcodeAnswer | null
  others: readonly ElsewhereSays[]
  openFoodFacts: BarcodeAnswer | null
}
export function askedAbout(product: ToKnow, others: readonly ElsewhereSays[] = []): Asked {
  const { lisek, openFoodFacts } = makerProducts()
  const under = (answers: Record<string, BarcodeAnswer>) => (product.barcode === null ? null : (answers[product.barcode] ?? null))
  return { maker: makerPageOf(product), lisek: under(lisek), others, openFoodFacts: under(openFoodFacts) }
}

export function workedOut(product: ToKnow, { maker, lisek, others, openFoodFacts }: Asked = askedAbout(product)): KnownProduct {
  const { name, what, brand, amount, unit, category, aisle, barcode, per100: label, ingredients: listed = null } = product
  /** null for values it cannot have, and for those of what is made of it with water or milk: what counts is in the pack. */
  const right = <Values extends Macros>(values: Values | null | undefined, list: string | null = null): Values | null =>
    values && canHave(values, { name, category }) && !isAsServed({ name, amount, unit, ingredients: list ?? listed }, values) ? values : null
  const isRight = (row: ProductRow) => right(macrosOf(row), wholeListOf(row[0])) !== null
  const found = barcode === null ? undefined : productUnder(barcode)
  const byBarcode = found && isRight(found) ? found : null
  // What is said of this very product, the surest first. One of them may know only the list, and another only the values.
  // Under one barcode there is one thing: at a name of several its list would be of one of them.
  const several = isOfSeveral(name)
  const said = (from: IngredientsFrom, says: Omit<BarcodeAnswer, 'readOn'> | null, page?: SourcePage): Said => {
    const isIt = says !== null && !several && (says.name === null || shareWords(`${brand ?? ''} ${name}`, says.name))
    return { from, list: isIt ? says.ingredients : null, values: isIt ? right(says.per100, says.ingredients) : null, page }
  }
  const own: Said[] = [
    { from: 'label', list: listed, values: right(label) },
    { from: 'maker', list: maker?.facts.ingredients ?? null, values: right(maker?.facts.per100, maker?.facts.ingredients), page: maker ? { name: maker.maker.name, url: maker.url } : undefined },
    said('elsewhere', lisek, barcode === null ? undefined : { name: LISEK, url: lisekPage(barcode) }),
    ...others.map((other) => said('elsewhere', other, other.page)),
    { from: 'barcode', list: byBarcode && !several ? wholeListOf(byBarcode[0]) : null, values: byBarcode && macrosOf(byBarcode) },
    said('barcode', openFoodFacts)
  ]
  const [list, values] = [own.find(({ list }) => list !== null), own.find(({ values }) => values !== null)]
  const ownList = list?.list ?? null

  // Where the shop sells it as food for small children, its name need not say so: on 2026-12-21 those of 3 of the 51 on that shelf of Biedronka did not.
  const forChildren = product.forChildren === true || maker?.maker.forChildren === true
  const notRated = forChildren || isNotRated({ name, brand })
  const bySpoon = isBySpoon({ name, what, category, amount, unit })
  const plain = notRated || bySpoon ? null : plainFood({ name, category, ingredients: ownList, amount, unit })
  const isSeveral = ownList === null && SEVERAL.test(normaliseText(name))
  const same = () => typical(sameProducts({ name, brand, amount, unit }).filter(isRight)) ?? (ownList === null ? null : typical(sameRecipe(ownList, name).filter(isRight)))
  const row = byBarcode ?? (plain?.fresh || isSeveral ? null : same())
  const ingredients = ownList ?? (row && !several ? wholeListOf(row[0]) : null)
  const ingredientsFrom = list?.from ?? (ingredients === null ? null : 'same')
  const whole = (per100: Macros | null, from: ValuesFrom): KnownProduct => ({
    per100,
    per100From: per100 && from,
    ingredients,
    ingredientsFrom,
    score: isUntold(product, { forChildren, per100, ingredients }) ? null : scoreOf({ name, what, brand, ingredients, per100, category, amount, unit, estimated: from === 'alike' }),
    per100Page: values?.page ?? null,
    ingredientsPage: list?.page ?? null,
    quantity: row?.[3] ?? null,
    forChildren
  })
  if (values) return whole(values.values, values.from)
  if (row) return whole(macrosOf(row), 'same')
  if (plain) return whole(rounded(asOnLabel(plain.known.composition)), 'table')
  // Too few of what is on these shelves are in the copy, and their names are also those of crisps, seeds and drinks.
  const saysEnough = ownList !== null || (aisle !== 'produce' && category !== 'spices')
  const guess = saysEnough && !notRated && !isSeveral && !bySpoon ? right(valuesLike({ name, what, brand, category, ingredients }), ingredients) : null
  return whole(guess && rounded(guess), 'alike')
}

export const askedOf = ({ name, what, brand, amount, unit, category, aisle, barcode, per100, ingredients, forChildren }: ToKnow): string => JSON.stringify([name, what, brand, amount, unit, category, aisle, barcode, per100, ingredients, forChildren])

interface Remembered {
  asked: string
  /** What the pages and Open Food Facts said, and in which file. */
  said: string
  file: MakerProductFile
  answer: KnownProduct
}

/** What is known of what an offer names, or a person typed in. The same again needs no working out: that is done once, and again only when somebody says something else, or there is another catalogue to look in. */
export function rememberedProducts(most = Infinity) {
  let known: { by: Map<string, string>, answers: Map<string, Remembered> } | null = null
  const has = (key: string) => known !== null && known.by === listedProducts() && known.answers.get(key)?.file === makerProducts()
  const of = (key: string, product: ToKnow): KnownProduct => {
    const by = listedProducts()
    if (known?.by !== by || (known.answers.size >= most && !known.answers.has(key))) known = { by, answers: new Map() }
    const file = makerProducts()
    const asked = askedOf(product)
    const before = known.answers.get(key)
    if (before?.asked === asked && before.file === file) return before.answer
    const about = askedAbout(product)
    const said = JSON.stringify(about)
    const answer = before?.asked === asked && before.said === said ? before.answer : workedOut(product, about)
    known.answers.set(key, { asked, said, file, answer })
    return answer
  }
  return { has, of }
}

/** The size of a pack, where the shop does not give it. */
export const sizeIn = ({ quantity }: KnownProduct): { amount: number, unit: 'g' | 'ml' } | null => amountOf(quantity)
