/**
 * What a thing is by its name alone, where that is enough: an apple is an apple whoever sells it,
 * and flour is flour. Anything more made than that has a list of ingredients, or is like other
 * products (alike.ts).
 */
import { type FoodCategory, normaliseText } from '@baseline/shared'
import { type Known, knownAs } from './composition'
import { readIngredients } from './ingredient-list'

/** Food for babies has needs of its own, and what is taken by the dose is a medicine: the method of the score leaves both out. */
const NOT_RATED = /gerber|\bhipp|bobovita|bebiko|bebilon|enfamil|\bnan (optipro|pro)|(dla|po) (niemowl|dzieci|\d+ ?(mies|m\b))|mleko (modyfik|poczatk|nastepn)|suplement|kapsulk|\d ?mg( |$)/

export const isNotRated = ({ name, brand }: { name: string, brand: string | null }): boolean => NOT_RATED.test(normaliseText(`${brand ?? ''} ${name}`))

const MEAT: ReadonlySet<string | null> = new Set<FoodCategory>(['pork', 'beef', 'poultry', 'lamb_game'])
const FRESH: ReadonlySet<string | null> = new Set([...MEAT, 'vegetables', 'fruits', 'fish'])
/** Then it is more than its name says. */
const DRESSED = /(^| )(w|we|z|ze|po) |smak|\bsm\b|aromat|lukier|sos|panier|marynow|nadziewan|faszerow|przypraw|smazon|pieczon|grillow|mix( |$)|miesz|zestaw|mini warzyw|salatk(?!ow)|surowk|koktajl|burger|kotlet|kielbas|salami|parowk|kaban|nugget|palusz|krokiet|surimi|carpaccio|tatar|gulasz|pulpet|klops|galaret|pasztet|past[aey]( |$)|wedlin|obiadow|piekarnik|frytk|talark/
/** Cured, whether or not the name says so: ham and loin that do not say what of are for bread, and herring comes salted. */
const CURED = /wedzon|dojrzew|szynka(?!.*(wieprzow|swiez|kosc|skor|miel))|poledwica(?!.*(wolow|wieprzow|swiez))/
const SALTED = /sledz(?!.*(swiez|mroz|tusz))/
/** "bez pestek", "z koscia", "w plastrach" change nothing about what it is. */
const AS_IT_IS = /(^| )(bez|z|ze|w) (\S+ )?(pest\S*|kosc\S*|skor\S*|osc\S*|glow\S*|plast\S*|kost[kc]\S*|wolowin\S*|wieprzowin\S*|kurczak\S*|indyk\S*|peczk\S*|doniczc\S*|siatc\S*|lisc\S*|natk\S*|piersi|udzc\S*|lopatk\S*|szynk\S*|karkowk\S*|karpi\S*|dorsz\S*|losos\S*|mintaj\S*|morszczuk\S*|mirun\S*|pstrag\S*|sandacz\S*|tilapi\S*|halibut\S*)/g
/** In a jar or a tin, "565/340g", it lies in something. */
const IN_A_TIN = /\d\/\d/
/** Cuts of meat the shop has put on no shelf. */
const CUT = /^(golonk|karkowk|schab( |$)|lopatk|zeberk|szponder|podgardl|poledwicz|antrykot|rostbef|udzc|udziec|gicz)/
const WATER = /(^| )woda (gaz|niegaz|mineral|zrodl|stolow)(?!.*(smak|\bsm\b|sok|cytryn|limon|malin|truskaw|jabl|miet|kokos|brzoz|witamin|vitamin))/
/** Herbs in a bunch are on the shelf with the dried ones. */
const MOSTLY_WATER = 50

/**
 * Kitchen goods that come down to one thing. Tried on 2026-12-21 on 520 of Open Food Facts that have
 * a list: by the name alone the energy was off by 5 % in the middle, and the score by 2 points.
 */
const STAPLE = /^(maka|makaron|kasza|ryz|platki (owsian\S*|jeczm\S*|zytn\S*|gorsk\S*)|mleko|maslo|olej|oliwa|cukier|miod|jaja|jajka|orzechy|migdaly|pestki|slonecznik|siemie|soczewica|daktyle|twarog)( |$)/
/** Then there is something more in it. */
const WITH_MORE = /(^| )(w|we|z|ze|po|do) |smak|kinder|\bsm\b|sos|truskaw|owoc|malin|jagod|brzoskw|wanil|czekol|czosnk|karmel|wedzon|solon|prazon|salatk|zup|krem|dani|lekk|light|bez|wysokobialk|protein|kakao|\bpitn|roslin|sojow|ryzow|kokos|zageszcz|proszk|pad thai|carbonar|bolo(gn|ns)|ramen|chow|soba|wonton|udon|instant/
const NOTHING_MORE = / z (oliwek|pest\S* \S+|peln\S* \S+|woln\S* \S+|chowu( \S+)?|sciolk\S*|gryki|lnu)/g
const comesDownToItself = (plain: string) => STAPLE.test(plain) && !WITH_MORE.test(plain.replace(NOTHING_MORE, ''))

/** One of those kitchen goods, and nothing else with it. */
export const isStaple = (name: string): boolean => comesDownToItself(normaliseText(name))

/** On these shelves everything is made of several things, whatever its name begins with ("Jajka niespodzianki"). */
const MADE: ReadonlySet<string | null> = new Set<FoodCategory>(['sweets', 'snacks', 'baked', 'meals', 'soups_sauces', 'sausages'])
export const isMade = (category: string | null): boolean => MADE.has(category)
/** But for sugar and honey among the sweets, and nuts among the snacks: of the products of the shops on 2026-12-21, only sugar and honey. */
const ON_MADE_SHELVES = /^(cukier|miod|orzechy|migdaly|pestki|slonecznik|daktyle)( |$)/

export interface PlainFood {
  known: Known
  /** Its name for the table of ingredients. */
  words: string
  /** From the field or the butcher, so no two are quite the same, and a table is as good as any label. */
  fresh: boolean
}

/** The list says no more than the name does. */
function isAllOf({ thing }: Known, ingredients: string): boolean {
  const list = readIngredients(ingredients).filter(({ additive }) => !additive)
  return list.length === 1 && knownAs(list[0]!.name)?.thing === thing
}

/** What a thing is by its name alone, where that is enough: fruit, vegetables, meat, fish, water, flour, milk. null for anything more made than that. */
export function plainFood({ name, category, ingredients }: { name: string, category: string | null, ingredients: string | null }): PlainFood | null {
  const plain = normaliseText(name)
  const as = (words: string, fresh: boolean): PlainFood | null => {
    const known = knownAs(words)
    return known && (ingredients === null || isAllOf(known, ingredients)) ? { known, words, fresh } : null
  }
  if (category === 'beverages') return WATER.test(plain) ? as('woda', false) : null
  if (STAPLE.test(plain)) return comesDownToItself(plain) && !NOT_RATED.test(plain) && (!isMade(category) || ON_MADE_SHELVES.test(plain)) ? as(plain, false) : null
  const isHerb = category === 'spices'
  if (!FRESH.has(category) && !isHerb && !(category === null && CUT.test(plain))) return null
  const isFruit = category === 'fruits' || category === 'vegetables'
  if (DRESSED.test(plain.replace(AS_IT_IS, ' ')) || (isFruit && IN_A_TIN.test(name)) || (MEAT.has(category) && CURED.test(plain)) || (category === 'fish' && SALTED.test(plain))) return null
  // In a list of ingredients sweet pepper is the spice, and what is for salads is cheese.
  const food = as(isFruit ? plain.replace(/ (slodk|salatkow|deserow)\S*/g, '') : plain, true)
  return food && isHerb && food.known.composition.water < MOSTLY_WATER ? null : food
}
