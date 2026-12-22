/**
 * What the name of a substance tells by itself: the number an additive has in the law, and whether it
 * is a vitamin, a mineral, an amino acid, a culture of bacteria or an aroma. Everything here reads
 * small letters without Polish signs. A name that may as well be food tells nothing.
 */
import { ADDITIVES, SPLIT_ADDITIVES } from '../content/additives'
import { AMINO_ACIDS, MINERAL_FORMS, MINERAL_SALTS, VITAMIN_FORMS } from '../content/nutrient-forms'
import type { Substance, SubstanceKind } from './ingredients'
import { normaliseText } from './text'

export type Additive = NonNullable<Substance['additive']>

/** The Roman number of a salt or of a kind of an additive: "siarczan żelaza (II)", "E 160b (ii)". */
const ROMAN = 'i{1,3}|iv|vi{0,3}|ix'

/** One name, however it is spelled: "siarczan żelaza (II)" and "siarczan żelazawy", "trójfosforany" and "trifosforany". */
const keyOf = (plain: string): string =>
  plain
    .replace(/["'’′`„”“®™]/g, '')
    .replace(/(?<![\p{L}\d])(?:dl|d|l)(?:\(\+\))?-/gu, '')
    .replace(/[-–,]/g, ' ')
    .replace(/(?<=\d)(?=\p{L}{3})/gu, ' ')
    .replace(/(?<!\p{L})troj(?=\p{L})/gu, 'tri')
    .replace(/(?<!\p{L})dwu(?=\p{L})/gu, 'di')
    .replace(new RegExp(`\\s*\\(?(?<![\\p{L}\\d])(?:${ROMAN})\\)?(?![\\p{L}\\d])`, 'gu'), ' ')
    .replace(/(?<=\p{L} (?:mono|di|tri|tetra|penta)?)(zelaz|zelez|sod|potas|wapni|magnez|cynk|miedzi|mangan|amon)[ao]w[yaei]$/u, (_, metal: string) => ({ zelaz: 'zelaza', zelez: 'zelaza', wapni: 'wapnia', miedzi: 'miedzi' })[metal] ?? `${metal}u`)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/pantothen/g, 'pantoten')
    // "ekstrakt papryki", "mieszanka tokoferoli"
    .replace(/^(ekstrakt|wyciag)([yi]?) (?!ze? )(?=\p{L}+$)/u, '$1$2 z ')
    .replace(/^mieszanka (?=tokoferoli$)/, 'mieszanina ')

/** The first word in the singular and the plural alike: "lecytyna", "lecytyny". */
const stemOf = (key: string): string => key.replace(/^(\p{L}{4,}?)[aeyi](?= |$)/u, '$1')

/** Names the law's table shares with food, or with the metal of a pan: an additive only where the list says what for. */
const FOOD_TOO = [
  'karmel', 'amarant', 'ekstrakt z papryki', 'oleożywica z papryki', 'ekstrakty z rozmarynu', 'wyciągi z rozmarynu', 'luteina', 'likopen', 'konjac', 'ocet buforowany',
  'kwasy tłuszczowe', 'karbamid', 'glin', 'srebro', 'złoto', 'argon', 'hel', 'azot', 'butan', 'izobutan', 'propan', 'tlen', 'wodór'
]

const keysOf = (names: readonly string[]): string[] => names.map((name) => keyOf(normaliseText(name)))

function readTables() {
  const numbers = new Map<string, Additive>()
  const names = new Map<string, Additive>()
  for (const [number, name, ...others] of [...ADDITIVES, ...SPLIT_ADDITIVES]) {
    const additive = { number, name }
    numbers.set(normaliseText(number).replace(/[^a-z\d]/g, ''), additive)
    // Labels leave out the letters behind the name of a dye: "błękit brylantowy" of "błękit brylantowy FCF".
    for (const one of [name, ...others]) for (const print of [one, one.replace(/(?<=\p{L} \p{L}+) \p{Lu}{1,3}$/u, '')]) names.set(stemOf(keyOf(normaliseText(print))), additive)
  }
  return {
    numbers,
    names,
    words: new Set([...names.keys()].flatMap((name) => name.split(' '))),
    foodToo: new Set(keysOf(FOOD_TOO).map(stemOf)),
    vitamins: new Set(keysOf(VITAMIN_FORMS)),
    minerals: new Set(keysOf([...MINERAL_FORMS, ...Object.entries(MINERAL_SALTS).flatMap(([of, salts]) => salts.map((salt) => `${salt} ${of}`))])),
    amino: new Set(keysOf(AMINO_ACIDS))
  }
}

let tables: ReturnType<typeof readTables> | null = null
/** Read at the first question: a page that asks none neither waits for the tables nor loads them. */
const known = () => (tables ??= readTables())

/** "E 322", "E471", "e-450(i)", "E 160 b (ii)". */
export const E_NUMBER = new RegExp(`(?<![\\p{L}\\d])e ?-? ?(\\d{3,4})(?: ?([a-f])(?![\\p{L}\\d]))?(?: ?\\(?(${ROMAN})\\)?(?![\\p{L}\\d]))?(?!\\d)`, 'u')

/** The additive whose number is printed; null for a number the law does not have (any more). */
export function numbered(plain: string): Additive | null {
  const [, digits, letter = '', part = ''] = E_NUMBER.exec(plain) ?? []
  const { numbers } = known()
  const whole = numbers.get(`e${digits}${letter}${part}`)
  if (whole) return whole
  // "E 500 (ii)": the law's table names all the kinds of a number together.
  const additive = numbers.get(`e${digits}${letter}`)
  return additive ? (part === '' ? additive : { ...additive, number: `${additive.number}(${part})` }) : null
}

/** The additive whose name is printed. */
export function named(plain: string): Additive | null {
  const { names } = known()
  const key = stemOf(keyOf(plain))
  return (
    names.get(key) ??
    // "lecytyny sojowe", "lecytyny z soi", "lizozym z jaja": what it was taken from is no part of the name in the law.
    names.get(key.replace(/^(lecytyn) (?:sojow|slonecznikow|rzepakow)\p{L}*$/u, '$1')) ??
    names.get(key.replace(/ (?:ze?|pochodzenia) .+$/, '')) ??
    // "przetworzone wodorosty Eucheuma", in the law "… morskie z gatunku Eucheuma"
    names.get(key.replace(/^przetworzon\p{L}* wodorost\p{L}*(?: morsk\p{L}+)?(?: z gatunku)? euche?u?ma$/u, 'przetworzon wodorosty morskie z gatunku eucheuma')) ??
    null
  )
}

/** Whether one letter too many, too few, wrong or swapped with the next one makes the one out of the other. */
function isSlip(printed: string, name: string): boolean {
  let same = 0
  while (same < printed.length && printed[same] === name[same]) same++
  const [is, was] = [printed.slice(same), name.slice(same)]
  return is.slice(1) === was.slice(1) || is.slice(1) === was || is === was.slice(1) || (is[0] === was[1] && is[1] === was[0] && is.slice(2) === was.slice(2))
}

/**
 * The additive that is meant where its name has one slip of the pen: "wosk carnuba", "mono- i doglicerydy kwasów tłuszczowych".
 * Between two names it tells nothing, and "siarczyn potasu" is no "siarczan potasu" misspelled: there every
 * word is one the law has.
 */
function meant(plain: string): Additive | null {
  const { names, words } = known()
  const key = stemOf(keyOf(plain))
  // "celulaza" is an enzyme and "celuloza" is none.
  if (key.length < 8 || /az[ay]?$/.test(key) || key.split(' ').every((word) => words.has(word))) return null
  const found = new Set<Additive>()
  for (const [name, additive] of names) if (isSlip(key, name) || isSlip(keyOf(plain), name)) found.add(additive)
  return found.size === 1 ? [...found][0]! : null
}

/** The additive behind the name of a role, where nothing else can stand: there a slip of the pen may be put right. */
export const additiveOf = (plain: string): Additive | null => named(plain) ?? meant(plain)

const CULTURE = new RegExp(
  `^(?:\\p{L}+ ){0,2}(?:${[
    'kultur\\p{L}* (?!drozdz|plesni)|bakteri[aei](?!\\p{L})',
    '(?:lacto|limosilacto|lacticaseib|lactib|lactiplantib|ligilacto|bifido|strepto|leuco|propioni|brevi)(?:bac|coc|nostoc|act)\\p{L}*',
    '(?:l|lb|b|s|str)\\. ?(?:acidophilus|animalis|bifidum|bulgaricus|casei|delbrueckii|fermentum|gasseri|helveticus|lactis|longum|paracasei|plantarum|reuteri|rhamnosus|thermophilus)'
  ].join('|')})`,
  'u'
)
const AROMA = /^(?:(?:inn|naturaln|identyczn|sztuczn)\p{L}* |z ){0,3}(?:aromat(?:y|ow|u|em)?(?!\p{L}| i (?!\p{L}* ?aromat))|(?:etylo)?wanilina$)|^(?:preparat|srodek|substancj|srodk|mieszank)\p{L}* aromat/u

/** What the name alone tells; that it is an additive only where nothing else has that name. */
export function kindOf(plain: string): SubstanceKind | null {
  const { vitamins, minerals, amino, foodToo } = known()
  const key = keyOf(plain)
  if (/^(?:pro)?witamin\p{L}*(?!\p{L}| (?:i )?(?:skladnik|mineral))/u.test(key) || vitamins.has(key)) return 'vitamin'
  if (minerals.has(key) || /^(?:skladnik|substancj|zwiazk)\p{L}* mineraln|^sole (?:wapniow|magnezow|sodow|potasow)\p{L} kwasu (?:ortofosforow|cytrynow)/u.test(key)) return 'mineral'
  if (amino.has(key)) return 'amino'
  if (CULTURE.test(plain)) return 'culture'
  if (AROMA.test(plain)) return 'aroma'
  // The one additive whose name is its role: annex VII lets it stand without a number.
  if (/^skrobi[ae](?: \p{L}+)? modyfikowan|^modyfikowan\p{L}+ skrobi/u.test(key)) return 'additive'
  return named(plain) && !foodToo.has(stemOf(key)) ? 'additive' : null
}

/** "wodorowęglan magnezu", "mleczan żelaza" */
export const SALT = /^\p{L}{5,}(?:[ -].*)? (?:sodu|potasu|wapnia|magnezu|zelaz\p{L}+|zelez\p{L}+|cynku|miedzi|manganu|chromu|molibdenu|selenu)$/u

/** "A", "B12" after "witaminy". */
export const VITAMIN_LETTER = /^(?:[a-ek]\d{0,2}|b ?\d{1,2}|pp)$/
