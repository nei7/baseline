/**
 * Polski Koszyk (polskikoszyk.pl), which sends food by post, and in Warsaw brings it. The lists that its own pages ask for come as
 * JSON for anybody, 50 products at a time: 15,200 to eat and drink on 25 December 2026. Products asked for by their numbers come with
 * their descriptions, and in these is all that other shops say on the pages of products.
 *
 * Some parts it shows only to people who have signed in: all alcohol, and drinks for sport and with caffeine. The page of any part
 * names the numbers of these. The lists would give them to anybody all the same, but what the shop does not want to show is not read
 * here: nobody asks for these parts, and what belongs to them is left out where it stands in another one as well.
 */
import { normaliseText } from '@baseline/shared'
import { textIn, treeOf } from '../html'
import { sizeIn } from '../kinds'
import { again } from '../patience'
import type { Ask, ListedShop, PageSays, Tile } from '../tiles'
import { insideOf, isNoFood, isSupplement, tablesIn, typedIn } from './in-words'
import { thingsOn } from './shelf-by-shelf'

const SITE = 'https://polskikoszyk.pl'
const API = `${SITE}/webapi/front/pl_PL`
/** Any of the parts will do: next to its products each has the menu, and what is closed. */
const PAGE = `${SITE}/od-mleczarza`
const AT_A_TIME = 50

interface Item {
  id: number
  name: string
  url: string
  /** The narrowest part it belongs to. */
  category: { id: number, name: string } | null
  producer?: { name: string }
  ean: string
  price: { gross: { base_float: number, final_float: number } }
  main_image_filename?: string
}

// ---- its parts ----------------------------------------------------------------------------------

/**
 * The widest ones of food, with the numbers that the lists know them by. No page names these: they were found by asking for one
 * after another. What comes in packs of six or twelve has parts of its own, with the same things once more.
 */
const PARTS: readonly (readonly [number: number, name: string])[] = [
  [44, 'Prosto z sadu'], [61, 'Napoje, kawa i herbata'], [63, 'Na grilla'], [66, 'Przyprawy i dodatki'], [81, 'Słodkości, desery, przekąski'], [94, 'Prosto na stół'],
  [117, 'Ze spichlerza'], [129, 'Mama i dziecko'], [141, 'Produkty BIO'], [148, 'Wegańskie smaki'], [160, 'Od rzeźnika'], [162, 'Od rybaka'], [166, 'Od mleczarza'],
  [184, 'Od piekarza i cukiernika'], [237, 'Smaki Świata'], [300, 'Produkty XXL']
]
/** One name, and up to three places in the menu, of preserves, of what is frozen and of what is fresh: which number stands where. */
const PLACED: Readonly<Record<number, string>> = { 51: 'Przetwory warzywne', 304: 'Przetwory warzywne', 959: 'Mrożonki', 550: 'Świeże warzywa', 579: 'Świeże warzywa' }
const NO_FOOD = /alkohol|chemia|przemysłow|węgiel|dodatki do gril|akcesoria|pieluchy|kosmety|do prania|kremy do|szampony|zwierz|dla domu|gry i|biurow/i
const isNoFoodPart = (path: readonly string[]): boolean => path.some((part) => NO_FOOD.test(part))
const FOR_CHILDREN = /mama i dziecko|dla dzieci/i

/** The way to every part in the menu, by the addresses there: "/od-mleczarza/jogurty". */
function pathsIn(html: string): string[][] {
  const names = new Map<string, string>()
  for (const [, address, link] of html.matchAll(/<a\s[^>]*href="(?:https:\/\/polskikoszyk\.pl)?((?:\/[\w-]+)+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const name = textIn(treeOf(link!))
    if (name !== '' && !names.has(address!)) names.set(address!, name)
  }
  return [...names.keys()].flatMap((address) => {
    const path = address.split('/').slice(1).map((_, at, steps) => names.get(`/${steps.slice(0, at + 1).join('/')}`))
    return path.every((name) => name !== undefined) ? [path] : []
  })
}

const bare = (name: string): string => name.replace(/\s+/g, ' ').trim().toLowerCase()

/** A product and the widest parts it came with. */
interface Found { item: Item, parts: Set<string> }

/** Where a part stands is told by its name, and by the widest parts that all its products came with. Of a few the menu knows nothing, or only that they are no food. */
function pathsOf(found: Iterable<Found>, menu: readonly string[][]): Map<number, string[]> {
  const above = new Map<number, { name: string, widest: string[] }>()
  for (const { item: { category }, parts } of found) {
    if (category) above.set(category.id, { name: category.name, widest: (above.get(category.id)?.widest ?? [...parts]).filter((part) => parts.has(part)) })
  }
  return new Map([...above].flatMap(([id, { name, widest }]) => {
    const named = menu.filter((path) => bare(path.at(-1)!) === bare(name))
    const within = named.filter(([first]) => widest.includes(first!))
    const path = within.find((one) => one.includes(PLACED[id] ?? '')) ?? within[0] ?? named.find(isNoFoodPart)
    return path ? [[id, path]] : []
  }))
}

// ---- what is in them ----------------------------------------------------------------------------

/** "<p>Kraj pochodzenia: <span>Polska</span></p>" */
const saidIn = (html: string, label: string): string => textIn(treeOf(new RegExp(`<p>\\s*${label}\\s*:\\s*<span>([\\s\\S]*?)</span>`).exec(html)?.[1] ?? ''))
const SAYINGS = /<p>[^<:]*:\s*<span>[\s\S]*?<\/span>(?:<\/p>)?/g
/** Under a heading, or in a row of a table. */
const LISTS = /<h\d[^>]*>\s*skład(?:niki)?(?: produktu)?\s*:?\s*<\/h\d>([\s\S]*?)(?=<h\d|<div class="nutritions-table"|$)|<th[^>]*>\s*Składniki\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/gi

/** The rows of most tables, in the words of a label: how much 100 g has and, where that is missing or a share of what a day needs ("23 %RWS"), how much a portion has. */
const ROWS: readonly (readonly [row: string, of100: string, ofPortion?: string])[] = [
  ['Energia', 'Wartość energetyczna kcal'],
  ['Tłuszcz', 'Zawartość tłuszczów (ogólnie)', 'Zawartość tłuszczów w porcji (ogólnie)'],
  ['w tym kwasy tłuszczowe nasycone', 'Kwasy tłuszczowe nasycone', 'Zawartość tłuszczów w porcji (kwasy tłuszczowe nasycone)'],
  ['Węglowodany', 'Zawartość węglowodanów', 'Zawartość węglowodanów w porcji'],
  ['w tym cukry', 'Cukry', 'Zawartość węglowodanów w porcji (cukry)'],
  ['Błonnik', 'Zawartość błonnika', 'Zawartość błonnika w porcji (ogólnie)'],
  ['Białko', 'Zawartość białek', 'Zawartość białek w porcji (ogólnie)'],
  ['Sól', 'Zawartość soli', 'Zawartość soli w porcji (ogólnie)']
]
const gramsIn = (text = ''): number | null => {
  const digits = /^<?\s*(\d+(?:[.,]\d+)?)\s*(?:g|ml)?$/.exec(text)?.[1]
  return digits === undefined ? null : Number(digits.replace(',', '.'))
}

/** A table as on a label, of those rows. null where the description has none. */
function tableOf(description: string): string | null {
  const said = new Map([...description.matchAll(/<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, name, value]) => [textIn(treeOf(name!)), textIn(treeOf(value!))]))
  if (!said.has('Wartość energetyczna kcal') || !/100/.test(said.get('Jednostka będąca podstawą przeliczeń') ?? '')) return null
  const portion = gramsIn(said.get('Wielkość porcji'))
  const rows = ROWS.flatMap(([row, of100, ofPortion = '']) => {
    const value = said.get(of100) ?? '%'
    const part = gramsIn(said.get(ofPortion))
    if (!value.includes('%')) return [[row, value]]
    return portion && part !== null ? [[row, `${Math.round((part / portion) * 1000) / 10} g`]] : []
  })
  return `<table><tr><th>Wartość odżywcza</th><th>w 100 g</th></tr>${rows.map(([row, value]) => `<tr><td>${row}</td><td>${value}</td></tr>`).join('')}</table>`
}

/** Some numbers went through a spreadsheet that took them for days: 45813 is 5 June 2025, and was typed as "5.6". */
const DAY = /(?<![\d.,])4[56]\d{3}(?![\d.,])/g
const undated = (html: string): string =>
  html.replace(DAY, (number) => {
    const day = new Date(Date.UTC(1899, 11, 30 + Number(number)))
    return `${day.getUTCDate()}.${day.getUTCMonth() + 1}`
  })

function withoutBrackets(list: string): string {
  const less = list.replace(/[([{][^()[\]{}]*[)\]}]/g, '')
  return less === list ? list : withoutBrackets(less)
}
/** One product made of parts names them, and sugar and salt in each: "ciasto (60%): mąka, sól, nadzienie: ser, sól". */
const OF_PARTS = /(?:ciasto|nadzienie|farsz|spód|polewa|kluski|makaron|ryż|dodatki smakowe|mieszanka smakowa|sos|musztarda|czekolada(?: mleczna| gorzka| biała)?|warzywa|boczek|ser|płatki)[^:,;]{0,45}(?::|\(\d+(?:[.,]\d+)? ?%\))/iu
/** A set of teas or yoghurts has the lists of all its flavours in one text, and the same things come in it again and again. */
function isOfSeveral(list: string): boolean {
  if (OF_PARTS.test(list)) return false
  const things = withoutBrackets(list).split(/[,;.:]/).map((thing) => normaliseText(thing).replace(/[\d%*]/g, '').trim()).filter((thing) => thing.length > 2)
  return new Set(things.filter((thing, at) => things.indexOf(thing) < at)).size > 2
}

/** On some bags the starch stands in the row of sugars: 68 g of them in rice. */
const STARCH = /^(?:ryż|kasza|mąka|makaron|płatki (?:owsian|żytni|jaglan|jęczmienn|ryżow|orkiszow|gryczan))/i
const MOST_SUGARS = 20

function inside(name: string, whole: string): Pick<PageSays, 'ingredients' | 'per100'> {
  const description = whole.replace(SAYINGS, '')
  const lists = [...description.matchAll(LISTS)].map(([, under, beside]) => `<p>Składniki:</p>${under ?? beside}`).join('')
  const typed = typedIn(lists || description)
  if (typed.list !== null && isOfSeveral(typed.list)) return { ingredients: null, per100: null }
  const said = insideOf({ list: typed.list, rest: undated(tableOf(description) ?? (tablesIn(description) || typed.rest)) }, { per100: true })
  const isStarch = STARCH.test(name) && (said.per100?.sugarsG ?? 0) > MOST_SUGARS
  return isStarch ? { ...said, per100: { ...said.per100, sugarsG: null } } : said
}

// ---- the products -------------------------------------------------------------------------------

/** What stands there as a maker is a brand, nobody, or a company with its address. */
const NO_BRAND = /^(?:brak|inne|nie dotyczy|[\W_]*(?:nie przypisano marki[\W_]*)?)$|(?<!\p{L})(?:sp\.|spółk|spółdzieln|s\.? ?a\.|s\.? ?c\.|gmbh|ltd|s\.r\.l|z o\.? ?o|ul\.|p\.p\.h|zakład|przedsiębiorstwo|firma|dawniej)|\d\d-\d{3}/iu
const LONGEST_BRAND = 40
const isBrand = (text: string): boolean => text !== '' && text.length <= LONGEST_BRAND && !NO_BRAND.test(text)

const inGrosze = (zloty: number): number => Math.round(zloty * 100)

function tileOf({ id, name, url, producer, ean, price: { gross }, main_image_filename: file }: Item, path: string[], description: string): Tile {
  const photo = /^\d+(?=\.)/.exec(file ?? '')?.[0]
  return {
    id: String(id),
    name,
    brand: [saidIn(description, 'Marka produktu'), producer?.name.trim() ?? ''].find(isBrand) ?? null,
    url,
    photo: photo === undefined ? null : `${SITE}/environment/cache/images/productGfx_${photo}_500_500.webp`,
    path,
    size: sizeIn(name),
    priceGr: inGrosze(gross.final_float),
    // Until when, it does not say.
    ...(gross.base_float > gross.final_float && { regularPriceGr: inGrosze(gross.base_float) }),
    barcode: ean.trim() || null,
    ...inside(name, description),
    ...(path.some((part) => FOR_CHILDREN.test(part)) && { forChildren: true })
  }
}

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const page = await again(ask, PAGE)
  const closed = /"categories_to_block":"([\d,]*)"/.exec(page)?.[1]?.split(',').map(Number)
  if (!closed) throw new Error('Polski Koszyk does not say which of its parts are closed')
  const found = new Map<number, Found>()
  for (const [number, part] of PARTS) {
    if (closed.includes(number)) continue
    const items = await thingsOn<Item>(ask, {
      addressOf: (page) => `${API}/categories/${number}/products/PLN/?page=${page}&limit=${AT_A_TIME}`,
      mark: '"list":',
      read: (text) => {
        const { pages, list: things } = JSON.parse(text) as { pages: number, list: Item[] }
        return { things, last: pages }
      }
    })
    for (const item of items) found.set(item.id, { item, parts: new Set([...(found.get(item.id)?.parts ?? []), part]) })
    tell(`${part}: ${items.length} products, ${found.size} so far`)
  }
  const paths = pathsOf(found.values(), pathsIn(page))
  const foods = [...found.values()].flatMap(({ item, parts }) => {
    if (closed.includes(item.category?.id ?? 0) || isNoFood(item.name)) return []
    const path = paths.get(item.category?.id ?? 0) ?? [[...parts][0]!, item.category?.name ?? ''].filter(Boolean)
    return isNoFoodPart(path) ? [] : [{ item, path }]
  })
  if (foods.length === 0) throw new Error('Polski Koszyk has no food in its parts')
  const tiles: Tile[] = []
  for (let at = 0; at < foods.length; at += AT_A_TIME) {
    const some = foods.slice(at, at + AT_A_TIME)
    const described = JSON.parse(await again(ask, `${API}/products/PLN/list/${some.map(({ item }) => item.id).join(',')}?limit=${AT_A_TIME}`)) as { list: { id: number, description: string | null }[] }
    const descriptions = new Map(described.list.map(({ id, description }) => [id, description ?? '']))
    tiles.push(...structuredClone(some.flatMap(({ item, path }) => {
      const description = descriptions.get(item.id) ?? ''
      return isSupplement(`${item.name} ${description}`) ? [] : [tileOf(item, path, description)]
    })))
    if ((at / AT_A_TIME) % 50 === 0) tell(`${tiles.length} of ${foods.length} described`)
  }
  return tiles
}

export const polskiKoszyk: ListedShop = {
  chain: 'Polski Koszyk',
  hosts: ['polskikoszyk.pl'],
  photos: ['polskikoszyk.pl'],
  list
}
