/**
 * How far a food has been processed, read from its list of ingredients: the NOVA groups, where one
 * substance that kitchens do not use, or one additive for looks, taste or feel, is enough for the
 * fourth (Monteiro and others 2019, doi:10.1017/S1368980018003762; the additives and substances
 * are named in the report of FAO, ca5644en).
 */
import { type ListedIngredient, type Substance, everyIngredient, normaliseText, substancesOf } from '@baseline/shared'
import { knownAs } from './composition'
import type { Processing } from './food-score'

/** By what the law calls them. Pectin is left out: every shop sells it for jam at home. */
const COSMETIC = /(^| )(aromat|barwnik|emulgator|wzmacniacz\S* smak|substanc\S* (slodz|zageszcz|zelu|glazur|pianotw|przeciwpian|wypeln|wiaz)|srod\S* (slodz|zageszcz|zelu)|zageszcz(acz|aj)|zagestn|slodzik|sol\S* emulg)/
/** By name, whatever they are said to do. */
const BY_NAME = /(^| )(guma (guar|ksantan|arab|akac|karob|gellan|tara|celuloz)|gumy (guar|ksantan)|karagen|maczka chleba|agar|mono- ?i|(etylo)?wanilin|celuloz|karboksymetylo|alginian|glutaminian|inozynian|guanylan|(di|tri|poli)fosforan)/
const NUMBER = /\be ?(\d{3,4})/g

/** Colours, sweeteners, flavour enhancers, emulsifiers, thickeners and glazing agents by number. */
function isCosmetic(number: number): boolean {
  if (number === 440 || number === 509) return false
  return (number >= 100 && number < 200) || (number >= 400 && number < 500) || number === 322 || (number >= 338 && number < 344) || (number >= 620 && number < 650) || (number >= 900 && number < 970) || (number >= 1400 && number < 1460)
}

const numbersIn = (name: string) => [...name.matchAll(NUMBER)].map(([, number]) => Number(number))

/** Milk, water and cultures need no salt or sugar to be more than they were: cheese, bread and ham are made foods. */
const isMade = (name: string) => knownAs(name)?.whole === true

const isOfFactories = (name: string) => BY_NAME.test(name) || numbersIn(name).some(isCosmetic) || knownAs(name)?.industrial === true

export function processingOf(list: ListedIngredient[]): Processing {
  const all = everyIngredient(list)
  const pectinOnly = ({ name, parts }: ListedIngredient) => /pektyn/.test(name) || (parts.length > 0 && parts.every((part) => /pektyn/.test(part.name)))
  if (all.some((item) => (item.additive && COSMETIC.test(item.name) && !pectinOnly(item)) || isOfFactories(item.name))) return 4
  const things = all.filter(({ additive, name }) => !additive && !/^(wod[ay]|zalewa)\b/.test(name)).map(({ name }) => ({ name, known: knownAs(name) }))
  if (things.length > 0 && things.every(({ known }) => known?.culinary)) return 2
  if (things.some(({ name, known }) => known?.culinary || isMade(name))) return 3
  return 1
}

/** Citric acid and pectin, which every shop sells for cooking. */
const FOR_KITCHENS = /^E (330|440)\b/

const isFood = (name: string) => {
  const known = knownAs(name)
  return known?.culinary === true || known?.whole === true
}

/** Added vitamins and minerals share their numbers with colours: riboflavin, chalk. */
const isCosmeticNumber = ({ additive, kind }: Substance) => additive !== null && kind !== 'vitamin' && kind !== 'mineral' && isCosmetic(Number(/\d+/.exec(additive.number)?.[0]))

/**
 * What puts a food in the fourth group, in the words of the label. It is read as a person reads it,
 * for one word is often said of several: "barwniki: karoteny, kurkumina" are two colours.
 */
export function ofFactories(list: string): string[] {
  const every = (items: Substance[]): Substance[] => items.flatMap((item) => [item, ...every(item.parts)])
  const named = every(substancesOf(list).items).filter((item) => {
    const name = normaliseText(item.name)
    if (item.additive && FOR_KITCHENS.test(item.additive.number)) return false
    // Salt or chocolate that a list without order puts behind a role is still food.
    if (item.role !== null && COSMETIC.test(normaliseText(item.role))) return item.additive !== null || !isFood(name)
    return isOfFactories(name) || COSMETIC.exec(name)?.index === 0 || (item.kind === 'aroma' && COSMETIC.test(name)) || (isCosmeticNumber(item) && !isFood(name))
  })
  return [...new Set(named.map(({ name }) => name.toLocaleLowerCase('pl-PL')))]
}

/** The five kinds of additives Food Compass takes a point for, each once. */
const COUNTED = [
  /(^| )(aromat|barwnik|slodzik|substanc\S* slodz|aspartam|acesulfam|sukraloz|sacharyn|cyklamin|glikozyd\S* stewiol)/,
  /czesciowo (utwardz|uwodorn)/,
  /(^| )(utwardz|uwodorn|calkowicie utwardz|calkowicie uwodorn)/,
  /syrop (glukozowo[- ]*fruktoz|fruktozowo|fruktozow)|izogluk/,
  /glutaminian|\be ?62\d/
]
/** Which of the five are in a list, by their place among them: a dish has each of them once, whichever of its ingredients it is in. */
export const additiveKinds = (list: ListedIngredient[]): number[] => {
  const names = everyIngredient(list).map(({ name }) => name)
  return COUNTED.flatMap((kind, at) => (names.some((name) => kind.test(name)) ? [at] : []))
}
export const additivesIn = (list: ListedIngredient[]): number => additiveKinds(list).length

export const hasNitrites = (list: ListedIngredient[]): boolean => everyIngredient(list).some(({ name }) => /azot(yn|an)/.test(name) || numbersIn(name).some((number) => number >= 249 && number <= 252))
