/**
 * How far a food has been processed, read from its list of ingredients: the NOVA groups, where one
 * substance that kitchens do not use, or one additive for looks, taste or feel, is enough for the
 * fourth (Monteiro and others 2019, doi:10.1017/S1368980018003762; the additives and substances
 * are named in the report of FAO, ca5644en).
 */
import { knownAs } from './composition'
import type { Processing } from './food-score'
import { type Ingredient, everyIngredient } from './ingredient-list'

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

export interface HowProcessed {
  group: Processing
  /** What puts it in the fourth group, as the list has it. */
  because: string[]
}

export function processingOf(list: Ingredient[]): HowProcessed {
  const all = everyIngredient(list)
  const pectinOnly = ({ name, parts }: Ingredient) => /pektyn/.test(name) || (parts.length > 0 && parts.every((part) => /pektyn/.test(part.name)))
  const ultra = all.filter((item) =>
    (item.additive && COSMETIC.test(item.name) && !pectinOnly(item)) || BY_NAME.test(item.name) || numbersIn(item.name).some(isCosmetic) || knownAs(item.name)?.industrial === true)
  if (ultra.length > 0) return { group: 4, because: [...new Set(ultra.map(({ name }) => name))] }
  const things = all.filter(({ additive, name }) => !additive && !/^(wod[ay]|zalewa)\b/.test(name)).map(({ name }) => ({ name, known: knownAs(name) }))
  if (things.length > 0 && things.every(({ known }) => known?.culinary)) return { group: 2, because: [] }
  if (things.some(({ name, known }) => known?.culinary || isMade(name))) return { group: 3, because: [] }
  return { group: 1, because: [] }
}

/** The five kinds of additives Food Compass takes a point for, each once. */
const COUNTED = [
  /(^| )(aromat|barwnik|slodzik|substanc\S* slodz|aspartam|acesulfam|sukraloz|sacharyn|cyklamin|glikozyd\S* stewiol)/,
  /czesciowo (utwardz|uwodorn)/,
  /(^| )(utwardz|uwodorn|calkowicie utwardz|calkowicie uwodorn)/,
  /syrop (glukozowo[- ]*fruktoz|fruktozowo|fruktozow)|izogluk/,
  /glutaminian|\be ?62\d/
]
export const additivesIn = (list: Ingredient[]): number => {
  const names = everyIngredient(list).map(({ name }) => name)
  return COUNTED.filter((kind) => names.some((name) => kind.test(name))).length
}

export const hasNitrites = (list: Ingredient[]): boolean => everyIngredient(list).some(({ name }) => /azot(yn|an)/.test(name) || numbersIn(name).some((number) => number >= 249 && number <= 252))
