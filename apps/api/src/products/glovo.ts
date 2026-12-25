/**
 * The shop of Biedronka at Glovo, which delivers from it: by the decision of the owner of this app
 * the prices and the barcodes its own site has not, and products it does not name. Like the rest it
 * is no official API, and it is asked as slowly.
 *
 * Its front page names the parts of the shop, and the page of a part shows the products of its
 * first group ("Sery żółte" of "Sery"). The further groups come only as somebody scrolls, from
 * the API of Glovo, which on 2026-12-23 refused a plain question, so they are not read. A name has
 * the brand first and the size last, a price is in złoty, and the barcodes stand only in what the page
 * tells about being looked at. That day 57 parts had 1187 products of food, 917 of them with a barcode that is of use.
 *
 * What stands in the further groups the search of the shop finds: up to a hundred things for a word, with the same names,
 * prices and photographs, but without a barcode, and without the part they are in. On 2026-12-25 the parts had 1143 foods,
 * and with the words below it was over 2700. Three times as many words found hardly more, and whole names of what was still missing nothing.
 *
 * Behind that one address are several shops in Warsaw, and Glovo shows whichever it likes: twelve hours later it was
 * one with 694 products, and on 2026-12-25 one took over from the other within an hour. Each has numbers of its own for its parts
 * and for every product, not one of them the same. The names, the barcodes and the photographs are, and so are the prices: 356 of
 * 357, and then 337 of 340. So a product goes by its name here.
 */
import { createHash } from 'node:crypto'
import { type Aisle, type FoodCategory, type LocalDate, addDays, aisleOf, nameStems, namesakeFinder, normaliseText, wordsKey } from '@baseline/shared'
import { asked } from '../http/asking'
import { barcodesOf, jsonAt, packed, pageOf } from '../leaflets/sources'
import { ingredientsOf, productOf, squeezed } from '../nutrition/product-catalog'
import { type ProductFacts, type SeenPrice, type ShopProduct, keyOf, pricesWith, sitePrices } from './facts'
import { saysTheSame } from './maker-match'
import { carriedIn } from './maker-pages'
import { isFoodByName } from './no-food'
import { patience } from './patience'
import { placeOn } from './shelves'
import { apart, sizeOf } from './sites'

const SHOP = 'https://glovoapp.com/pl/pl/warszawa/stores/biedronka-waw'
/** The page of a part, for a person to look at as well. */
const pageOfPart = (part: string) => `${SHOP}?content=${encodeURIComponent(part)}`
/** What the search shows for a word, or first of all for the whole name of a thing. */
const searchFor = (words: string) => `${SHOP}?search=${encodeURIComponent(words)}`
/** The only host of its photographs that is asked. On 2026-12-23 one of 1187 products had its own elsewhere. */
const PHOTOS = 'https://glovo.dhmedia.io/'

// ---- the parts of the shop ----------------------------------------------------------------------

/** The parts with food. Those of a season ("Czas na Święta!") only repeat what stands in the others. */
const FOOD = ['warzywa-i-owoce', 'miesa-ryby-wedliny', 'piekarnia', 'mleka-nabialy-jaja', 'szybkie-dania', 'przekaski', 'slodycze', 'napoje', 'lody-mrozonki', 'kawy-herbaty-kakao', 'spizarnia', 'produkty-sypkie', 'produkty-roslinne', 'produkty-dla-dzieci/jedzenie-dla-dzieci']
const FOR_CHILDREN = /^produkty-dla-dzieci\//
/** Whatever stands there is weighed, also where its name does not say how much the price is for. */
const BY_WEIGHT = /\/cukierki-na-wage\//

/** What a group has, by its path, as BIEDRONKA_PARTS has it for the shop itself; the first that fits. */
const PLACES: [RegExp, FoodCategory | null, Aisle?][] = [
  [FOR_CHILDREN, null],
  [/^lody-mrozonki\/lody/, 'sweets', 'frozen'],
  [/\/mrozone-owoce$/, 'fruits', 'frozen'],
  [/^lody-mrozonki\/owoce-i-warzywa/, 'vegetables', 'frozen'],
  [/^lody-mrozonki\/ryby|\/mrozone-ryby/, 'fish', 'frozen'],
  [/^lody-mrozonki|\/dania-mrozone/, 'meals', 'frozen'],
  [/^szybkie-dania|\/roslinne-zamienniki-miesa/, 'meals'],
  [/^warzywa-i-owoce\/owoce/, 'fruits'],
  [/^warzywa-i-owoce\/.*\/ziola$/, 'spices', 'produce'],
  [/^warzywa-i-owoce/, 'vegetables'],
  [/\/konserwy-rybne$/, 'fish', 'canned'],
  [/^miesa-ryby-wedliny\/ryby/, 'fish'],
  [/\/wedliny-i-kielbasy/, 'sausages'],
  [/\/miesa\/drob$/, 'poultry'],
  [/\/miesa\/wieprzowina$/, 'pork'],
  [/\/miesa\/wolowina$/, 'beef'],
  [/^miesa-ryby-wedliny/, null, 'meat'],
  [/^piekarnia/, 'baked'],
  [/\/napoje-(z-roslin|roslinne)/, 'beverages'],
  [/\/margaryny$/, 'fats_oils', 'dairy'],
  [/^mleka-nabialy-jaja/, 'dairy_eggs'],
  [/\/owoce-suszone/, 'fruits', 'dry'],
  [/\/orzechy-i-bakalie|\/maslo-orzechowe$/, 'nuts_seeds'],
  [/^przekaski/, 'snacks'],
  [/^(napoje|kawy-herbaty-kakao)/, 'beverages'],
  [/\/(warzywa|grzyby)-konserwowe$|\/(przeciery|pomidory-w-puszcze|inne-produkty-pomidorowe)/, 'vegetables', 'canned'],
  [/\/owoce-konserwowe$|^spizarnia\/.*\/owoce$/, 'fruits', 'canned'],
  [/\/pasty-i-pasztety$/, 'sausages', 'canned'],
  [/\/produkty-konserwowe\/konserwy/, null, 'canned'],
  [/^spizarnia\/sosy|\/(zakwasy|chrzan|majonez|musztarda|ketchupy?|bulion)$/, 'soups_sauces'],
  [/\/dania-w-proszku$/, 'meals', 'dry'],
  [/\/(oliwa|olej|ocet-i-smalec)$/, 'fats_oils'],
  [/\/(przyprawy-sol-i-pieprz|dodatki-do-ciast)/, 'spices'],
  [/\/gotowe-mieszanki$|^produkty-sypkie\/(makaron|kasza|ryz|maka|platki)/, 'grains'],
  [/^produkty-sypkie\/pozostale/, null, 'dry'],
  [/^(slodycze|spizarnia|produkty-sypkie)/, 'sweets']
]

type Placed = Pick<ProductFacts, 'category' | 'aisle' | 'forChildren'>

function placeOf(path: string): Placed {
  const [, category, aisle] = PLACES.find(([place]) => place.test(path)) ?? [null, null]
  return { category, aisle: aisle ?? aisleOf({ name: '', category }), forChildren: FOR_CHILDREN.test(path) || undefined }
}

/**
 * Of a thing without a part only its name can tell where it belongs. null for what is no food, and for what no shelf is known for:
 * on 2026-12-25 that was 30 of 1913, half of them bags, plasters and tights.
 */
function placeByName(name: string): Placed | null {
  const place = isFoodByName(name) ? placeOn([], name) : null
  return place === null || (place.category === null && place.aisle === 'other' && !place.forChildren) ? null : place
}

/** "sery-c.46704446" without its number, which may change. */
const bare = (slug: string) => slug.replace(/-(?:sc|c|s)\.\d+$/, '')
const pathOf = (part: string) => part.split('/').map(bare).join('/')
const isFood = (part: string) => FOOD.some((food) => `${pathOf(part)}/`.startsWith(`${food}/`))

// ---- what a tile says ---------------------------------------------------------------------------

/** The size in brackets after the size of the whole: "150 g (3 x (2 x 25 g))", "29 g (21 sztuk)". */
const INSIDE = /\s*\((?:[^()]|\([^()]*\))*\)$/
/** "…, opak. ok. 250 g", and what is left of how the shop weighs it: "Trufle kg ok. 200 g". */
const ABOUT = /[\s,]*(?:\s(?:opak\.?|kg|luz))*\s+(ok\.\s*\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l))$/i
const TOGETHER = /(\d+(?:[.,]\d+)?\s*(?:g|ml))\s*\+\s*(\d+(?:[.,]\d+)?\s*(?:g|ml))$/i
const BAGS = /(\d+)\s*(?:toreb\p{L}+|sztuk\p{L}*|saszet\p{L}+|kapsuł\p{L}+)$/iu

/** The name without the size of what is weighed, as the shop itself writes it, and the size. A pack keeps its size in its name. */
function sizeApart(name: string): { title: string } & Pick<ProductFacts, 'amount' | 'unit' | 'loose'> {
  const about = ABOUT.exec(name)
  if (about) return { ...sizeOf('', about[1]!), title: sizeApart(name.slice(0, about.index)).title }
  const whole = name.replace(INSIDE, '')
  // "750 g + 150 g" is paid for together.
  const [one, other] = (TOGETHER.exec(whole) ?? []).slice(1).map((size) => packed(size))
  if (one?.amount && other?.amount && one.unit === other.unit) return { title: name, amount: one.amount + other.amount, unit: one.unit, loose: false }
  const size = sizeOf(whole, whole)
  const bags = size.amount === null ? BAGS.exec(whole)?.[1] : undefined
  return { title: name.replace(/(?<=\p{L})\s(?:kg|luz)$/iu, ''), ...(bags ? { amount: Number(bags), unit: 'piece' } : size), loose: false }
}

/** "BONITKI BISZKOPCIKI 170G" is not shouted. */
const calm = (name: string) => (/\p{Ll}{2}/u.test(name) ? name : name.toLowerCase().replace(/^\p{L}/u, (letter) => letter.toUpperCase()))

/** Brands as they are looked up. The shop itself writes some in two ways ("Fruvita" and "FruVita"): the usual one stays. */
function spelled(brands: Iterable<string>): Map<string, string> {
  const often = new Map<string, number>()
  for (const brand of brands) often.set(brand, (often.get(brand) ?? 0) + 1)
  return new Map([...often].sort(([, a], [, b]) => a - b).map(([brand]) => [squeezed(brand), brand]))
}

/** The words at the beginning of a name that are one of these brands, however it is written there; the longest one. */
export function beginning(name: string, isBrand: (squeezed: string) => boolean): string | null {
  const words = name.split(' ')
  for (let long = Math.min(words.length - 1, 5); long > 0; long--) {
    const begins = words.slice(0, long).join(' ')
    if (isBrand(squeezed(begins))) return begins
  }
  return null
}

/** 14 digits: "05900820002350", and "00000090375408" of a small pack, which has 8. */
const short = (code: string) => code.replace(/^0{6}(?=\d{8}$)/, '')
/** The numbers Biedronka gives its things itself. Open Food Facts has four of the 78 there were, one as another thing, and for others they are of Lidl. */
const isOwnNumber = (code: string) => /^2\d{7}$/.test(code)

/** What drinks, sweets and crisps of one kind differ in, by the beginnings of its words, as people write it into Open Food Facts here and abroad. */
const TASTES = ['jabl|apple', 'wisn|cherry', 'brzoskw|peach', 'pomaran|orange', 'arbuz|watermelon', 'miet|mint', 'jagod|blueberr', 'cytryn|lemon', 'limon|lime', 'malin|raspberr', 'truskaw|strawberr', 'porzecz|currant', 'banan', 'mango', 'ananas|pineapple', 'kokos|coconut', 'wanil|vanil', 'czekol|choco', 'karmel|caramel|toff', 'pistac', 'cebul|onion', 'papryk|paprika', 'czosn|garlic'].map((words) => new RegExp(`(?<!\\p{L})(?:${words})`, 'u'))

/** Whether each of two names has a taste the other does not say. */
function isAnotherTaste(name: string, other: string): boolean {
  const [one, two] = [name, other].map((text) => TASTES.map((taste) => taste.test(normaliseText(text))))
  return one!.some((has, at) => has && !two![at]) && two!.some((has, at) => has && !one![at])
}

/**
 * Whether Open Food Facts has something else under this barcode, whoever of the two is wrong. A list of
 * ingredients would come with it, and people with allergies go by that. So it may not be of another taste, nor, where there
 * is a list, have a name without a single word of this one but the brand.
 *
 * Read by eye on 2026-12-23: of 505 it knew 5 were of another taste, all of them wrong ("Budyń czekoladowy"
 * with the barcode of "budyń waniliowy"). Of 127 lists 12 had no word in common: two were of another drink, and
 * the other ten, most of them in another language, are the price of that. At least two without a list are still wrong: "Mango Loco" of Monster
 * has the values of "Ultra", and sprouts of radish those of another kind.
 */
function isOfAnother(name: string, code: string): boolean {
  const row = productOf(code)
  if (!row) return false
  const [, called, brand] = row
  if (isAnotherTaste(name, called)) return true
  const brands = nameStems(brand ?? '')
  const [words, its] = [name, called].map((text) => [...nameStems(text)].filter((word) => !brands.has(word)))
  return ingredientsOf(code) !== null && its!.length > 0 && !its!.some((word) => words!.includes(word))
}

/**
 * The barcode of a tile. Several are older packs of the thing, those of other countries or, at
 * vegetables for a pan, those of 17 packs of all kinds: nobody says which one is on the shelf. So of several
 * only one that Open Food Facts has under the most words of the name, and none where it has none.
 */
function barcodeOf(name: string, codes: readonly string[]): string | null {
  const own = [...new Set(barcodesOf(codes.map(short)))].filter((code) => !isOwnNumber(code) && !isOfAnother(name, code))
  if (own.length <= 1) return own[0] ?? null
  const words = nameStems(name)
  const shared = own.map((code) => {
    const row = productOf(code)
    return { code, words: row ? [...nameStems(`${row[2] ?? ''} ${row[1]}`)].filter((word) => words.has(word)).length : 0 }
  })
  const best = shared.reduce((a, b) => (b.words > a.words ? b : a))
  return best.words > 0 ? best.code : null
}

interface Tile extends ProductFacts {
  codes: string[]
}

type Named = Pick<ProductFacts, 'name' | 'brand' | 'amount' | 'unit' | 'loose'>

/** A product on a page of a shop, or a part of the shop. */
export interface Carried {
  type: string
  data: {
    id?: string
    /** Its number in the chain, where the chain has given Glovo one. */
    externalId?: string
    name?: string
    /** Of a part. */
    title?: string
    description?: string
    price?: number
    /** What it costs today, on offer. */
    promotion?: { price?: number } | null
    promotions?: unknown[]
    imageUrl?: string
    imageId?: string
  }
  actions?: { data?: { events?: { data?: { eans?: string } }[] } }[]
}

interface Shown {
  /** The part whose page it is. */
  activeElementSlug?: string
  body?: { data: { slug?: string, title?: string, elements?: Carried[] } }[]
}

/** What a page of a shop shows, group by group, as it carries it for its own scripts. null where it is the page of no shop. */
export function shownOn(html: string): Shown | null {
  const carried = carriedIn(html)
  const at = carried.indexOf('"initialStoreContent":{')
  return at < 0 ? null : ((jsonAt(carried, carried.indexOf('{', at)) as { data?: Shown }).data ?? null)
}

/** The barcodes stand in what a tile tells of being looked at. */
export const codesOf = ({ actions = [] }: Carried): string[] => actions.flatMap(({ data }) => (data?.events ?? []).flatMap(({ data }) => data?.eans?.split(',') ?? []))

/** A tile has the whole address of its photograph, and a row of the search what it ends with: "dh:global-catalog-glovo/…/1.jpg". */
function photoOf({ imageUrl, imageId }: Carried['data']): string | null {
  const url = imageUrl ?? (imageId?.startsWith('dh:') ? `${PHOTOS}image/${imageId.slice('dh:'.length)}` : '')
  return url.startsWith(PHOTOS) ? url : null
}

/** @param path the group it stands in, or null where only the search has shown it. */
function tileOf(element: Carried, path: string | null, url: string): Tile | null {
  const { id, name, price, promotions = [] } = element.data
  if (!/^PRODUCT_(?:TILE|ROW)$/.test(element.type) || !name || !/^\d+$/.test(id ?? '')) return null
  const { title, loose, ...size } = sizeApart(name.replace(/\s+(?:-\s+)?/g, ' ').trim())
  const place = path === null ? placeByName(title) : placeOf(path)
  if (place === null) return null
  return {
    id: id!,
    listedBy: 'glovo',
    name: calm(title),
    brand: null,
    url,
    photo: photoOf(element.data),
    ...place,
    ...size,
    loose: loose || (path !== null && BY_WEIGHT.test(path)),
    barcode: null,
    // With a promotion this is the price before the reduction, but whether it holds after it nobody says: the price known before stays.
    priceGr: promotions.length > 0 || !price ? null : Math.round(price * 100),
    per100: null,
    ingredients: null,
    codes: codesOf(element)
  }
}

/** The products on the page of a part. Throws when it is another page: Glovo answers with its front page where there is no such part. */
export function tilesOn(html: string, part: string): Tile[] {
  const shown = shownOn(html)
  if (shown?.activeElementSlug !== part.split('/').at(-1)) throw new Error('it is not the page of that part')
  return (shown?.body ?? []).flatMap(({ data: { slug = '', elements = [] } }) =>
    elements.flatMap((element) => tileOf(element, `${pathOf(part)}/${bare(slug)}`, pageOfPart(part)) ?? [])
  )
}

/** What the search shows. Throws when it shows nothing, not even that there is nothing: asked too often, it answers with a page on which something went wrong. */
function foundOn(html: string): Carried[] {
  const found = shownOn(html)?.body?.flatMap(({ data: { elements = [] } }) => elements)
  if (!found || found.some(({ type }) => type === 'ERROR')) throw new Error('the search shows nothing')
  return found
}

/**
 * The number of a product, the same in every shop of theirs: made of its words and its size. What is weighed is one thing,
 * whatever the piece on the tile weighs. It has 16 digits, more than a barcode or any number of the shops.
 */
export function numberOf(tile: Named): string {
  const made = createHash('sha256').update([wordsKey(tile), tile.loose ? 'loose' : tile.amount, tile.unit].join(' ')).digest('hex')
  return `9${String(parseInt(made.slice(0, 12), 16)).padStart(15, '0')}`
}
const costOf = ({ priceGr, amount, loose }: Tile) => (priceGr !== null && loose && amount !== null ? Math.round((priceGr * 1000) / amount) : priceGr)

/**
 * Every product once. Glovo lists some twice, under two barcodes: 15 of 1125, and 3 of those at two prices ("Coca-Cola
 * Napój gazowany 330 ml"). Nothing tells such two apart, so they are one without a price and a barcode.
 */
function once(tiles: readonly Tile[]): Tile[] {
  const found = new Map<string, Tile[]>()
  for (const tile of tiles) {
    const id = numberOf(tile)
    found.set(id, [...(found.get(id) ?? []), tile])
  }
  return [...found].map(([id, same]) => {
    // By the photograph, for its address is the same in every shop.
    const [first] = same.toSorted((a, b) => ((a.photo ?? '~') < (b.photo ?? '~') ? -1 : 1))
    const isOnePrice = new Set(same.map(costOf)).size === 1
    return { ...first!, id, priceGr: isOnePrice ? first!.priceGr : null, codes: isOnePrice ? same.flatMap(({ codes }) => codes) : [] }
  })
}

/**
 * What to search for: names of its own parts and groups, and words of what the shop itself lists. Of all the words asked for on 2026-12-25
 * these find the most, in this order: the first 40 found 91 in 100 of the foods, 80 found 99, and all of them every one, 91 in 100 of them more than once.
 * That is worth something, as which of its shops answers is chance.
 */
const WORDS = `
  Dania w proszku | Sery | jogurt | Pieprz | Kiełbasy | Konserwy rybne | herbata | Desery | jabłko | czekolady | bułka | Jedzenie dla dzieci
  Sosy | warzyw | kawa | Przekąski | Owoce | sałatka | napój | posiłek | ketchup | Wafelki | Śmietany | pomidor | Wędliny | galaretka
  Serki | Soczki | Oliwa | Makaron | Jogurty vege | Chleby | Musli | Chipsy i chrupki | woda | mleczna | kurka | Wypieki | Musztarda
  cytrynowy | Inne sery | Zupy | Cukierki | gusto | wieprzowina | Jogurty pitne | Ice tea | miesiącu | Kakao | Sól | bakello | Bulion
  Warzywa konserwowe | Dania na obiad | Majonez | Pasty i pasztety | Cukier | pano | donatello | Czekolada mleczna | knorr | Parówki | Masła
  Owsianka | Musy owocowe | Kefiry | delikate | Owoce suszone i mieszanki | półbagietka | chipsy | fresh | Ryby | miód | czerwona
  herbatniki | Ocet i smalec | mieszanka | Napoje gazowane | Mleka | Bombonierki | natury | Napoje witaminowe i izotoniczne
  Kawa rozpuszczalna | asia | deser | awokado | Lunchboxy, sałatki, antipasti i surówki | Przyprawy | przekąska | Tortille | kruszonką
  Lody i sorbety | Inne sosy | żelki | Napoje energetyczne | baton | Olej | Sery żółte | guma | Ketchupy | pomarańcza | kraina | ciasteczka
  Lizaki | Dżemy | fantasia | Owoce konserwowe | Woda gazowana | Mąka | biedronka | Orzechy i orzeszki | chleb | Owoce morza | Soki i napoje
  Tłuszcze | malina | Słone przekąski | Dania włoskie | eksportowa | śmietanka | knoppers | Inne produkty pomidorowe | kiwi | ziemniak
  grapefruit | pinsa | top | Jogurty z owocami | Budyń | culineo | Płatki śniadaniowe | Ryż | Herbata ziołowa | original | pasztet
  Produkty dla dzieci | ser | Syropy | vege | Wędliny w plastrach
`

/** On 2026-12-25 the search answered twenty questions a minute, and then for a minute none. */
const PACE_OF_SEARCH = 4
const search = asked([new URL(SHOP).hostname], PACE_OF_SEARCH)

/**
 * All the food Glovo has of Biedronka. The brand is not said apart, so it is one of those of the shop itself, or
 * one Open Food Facts has under the barcode of any of them, where the name begins with it. A page that does not
 * come is skipped: nothing is taken for gone because it was not seen once. Throws when there is
 * nothing to be seen, or when it stops answering.
 * @param missed told when only the search stops answering. What the parts show is worth having without it.
 */
export async function listedAtGlovo(known: Iterable<string>, missed: (error: unknown) => void = () => undefined): Promise<ProductFacts[]> {
  const front = carriedIn(await pageOf('Biedronka', SHOP))
  const parts = [...new Set([...front.matchAll(/link=([a-z0-9-]+-sc\.\d+\/[a-z0-9-]+-c\.\d+)"/g)].map(([, part]) => part!))].filter(isFood)
  const attempt = patience('Glovo')
  const found = new Map<string, Tile>()
  for (const part of parts) {
    const url = pageOfPart(part)
    // What stands in two parts belongs to the first.
    for (const tile of (await attempt(url, async () => tilesOn(await pageOf('Biedronka', url), part))) ?? []) if (!found.has(tile.id)) found.set(tile.id, tile)
  }
  if (found.size === 0) throw new Error('no products found')
  const lookFor = async (word: string) => {
    const rows = await attempt(word, async () => foundOn(await search(searchFor(word))))
    // A tile of a part says more of the same thing.
    for (const row of rows ?? []) {
      const tile = found.has(row.data.id ?? '') ? null : tileOf(row, null, searchFor(row.data.name ?? ''))
      if (tile) found.set(tile.id, tile)
    }
  }
  try {
    for (const word of WORDS.split(/[|\n]/).map((text) => text.trim()).filter(Boolean)) await lookFor(word)
  } catch (error) {
    missed(error)
  }
  const tiles = once([...found.values()]).map(({ codes, ...tile }) => ({ ...tile, barcode: barcodeOf(tile.name, codes) }))
  const told = tiles.flatMap(({ name, barcode }) => {
    const brand = barcode === null ? null : productOf(barcode)?.[2]
    return brand ? (beginning(name, (words) => words === squeezed(brand)) ?? []) : []
  })
  const brands = new Map([...spelled(told), ...spelled(known)])
  return tiles.map((tile) => {
    const begins = beginning(tile.name, (words) => brands.has(words))
    return { ...tile, ...apart(tile.name, begins && brands.get(squeezed(begins))!) }
  })
}

// ---- which product it is ------------------------------------------------------------------------

const nameOf = ({ brand, name }: Named) => `${brand ?? ''} ${name}`
/** How many are in the pack stands now before the size and now after it, and "kg" and "opak." only say how the shop weighs it. */
const saidIn = (name: string) => name.replace(/\((?=[^()]*\d)[^()]*\)/g, ' ').replace(/(?:\s(?:opak\.?|kg))+(?:\s+ok\..*)?$/i, '')

/**
 * Whether a product of the shop is the one of a tile. Words that nameKey passes over count here, as
 * a wrong price is worse than none: "Banan" was taken for "Banan Bio", and coffee of Cafe d'Or for that of MK Café.
 */
function isIt(product: Named, tile: Named): boolean {
  if (wordsKey(product) === wordsKey(tile)) return true
  const isOneSize = product.loose === tile.loose && (tile.loose || product.amount === tile.amount) && product.unit === tile.unit
  return tile.amount !== null && isOneSize && saysTheSame(saidIn(nameOf(product)), saidIn(nameOf(tile)))
}

export interface Joined<Product> {
  /** Products of the shop, each with its tile. */
  pairs: [Product, ProductFacts][]
  /** Tiles of what the shop itself does not list. */
  others: ProductFacts[]
}

/**
 * Puts the tiles to the products of the shop, where one product and one tile are about the same
 * thing. Where several are, nothing tells which is which: none of them gets anything, and the tile is
 * not another product either.
 */
export function joinedWith<Product extends Named>(products: readonly Product[], tiles: readonly ProductFacts[]): Joined<Product> {
  // "goVege" of one page is "Go Vege" of another, and of all the tiles.
  const brands = spelled(products.flatMap(({ brand }) => brand ?? []))
  const named = products.map((product) => ({ product, says: { ...product, brand: product.brand && brands.get(squeezed(product.brand))! } }))
  const namesakes = namesakeFinder(named, ({ says }) => nameOf(says))
  const taken = new Map<Product, number>()
  const found = tiles.map((tile) => {
    const its = namesakes(nameOf(tile)).flatMap(({ product, says }) => (isIt(says, tile) ? [product] : []))
    for (const product of its) taken.set(product, (taken.get(product) ?? 0) + 1)
    return { tile, its }
  })
  return {
    pairs: found.flatMap(({ tile, its: [product, ...more] }): [Product, ProductFacts][] => (product && more.length === 0 && taken.get(product) === 1 ? [[product, tile]] : [])),
    others: found.flatMap(({ tile, its }) => (its.length === 0 ? [tile] : []))
  }
}

/**
 * What a product costs at Glovo, for as much of it as the shop says it is. What is weighed costs the
 * same by the kilogram, whatever the piece on the tile weighs. null where the tile does not say how
 * much its price is for: some 30 of 1187 did not, most of them sweets sold by weight.
 */
export function priceFor(product: Named, { priceGr, amount, unit, loose }: ProductFacts): number | null {
  if (priceGr === null) return null
  if (!product.loose && !loose) return amount === null && product.amount === null ? null : priceGr
  if (amount === null || product.amount === null || unit !== product.unit) return null
  return Math.round((priceGr * product.amount) / amount)
}

// ---- the products with what Glovo says of them --------------------------------------------------

/** What is not seen at Glovo may only be sold out, stand in another group now, or be in another shop of theirs: a product is kept this long without being seen. */
const KEPT_DAYS = 90

/**
 * A product of the shop read again, with what Glovo said of it. That stays for as long as it is as much of
 * the same thing: the number of a product may be given to another one, and then neither its price nor its barcode holds.
 */
export function keepingGlovo(product: ShopProduct, known: ShopProduct | undefined): ShopProduct {
  if (!known?.glovo) return product
  const isSame = product.amount === known.amount && product.unit === known.unit && saysTheSame(nameOf(product), nameOf(known))
  if (isSame) return { ...product, barcode: product.barcode ?? known.barcode, priceGr: product.priceGr ?? known.priceGr, glovo: known.glovo }
  const { glovo: _, ...rest } = product
  return { ...rest, barcode: null, priceGr: null }
}

/** The product with what its tile says today. */
function told(product: ShopProduct, tile: ProductFacts, today: LocalDate): ShopProduct {
  const priceGr = priceFor(product, tile)
  return {
    ...product,
    barcode: tile.barcode ?? product.barcode,
    priceGr: priceGr ?? product.priceGr,
    glovo: { id: tile.id, pricedOn: priceGr === null ? (product.glovo?.pricedOn ?? null) : today },
    ...pricesWith(sitePrices(product), { priceGr, amount: product.amount, unit: product.unit, by: 'glovo' }, today)
  }
}

/** Two histories of one product as one. What stands in both was handed on before. */
function together(prices: readonly SeenPrice[]): SeenPrice[] {
  const sorted = [...prices].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
  return [...new Map(sorted.map((price) => [`${price.from} ${price.priceGr}`, price])).values()]
}

/** The product with what was known of it under another number, at Glovo or in the shop: what it has cost, and what it lacks. */
function heir(product: ShopProduct, from: ShopProduct): ShopProduct {
  const isPriced = product.priceGr === null && product.amount === from.amount && product.unit === from.unit
  const prices = together([...sitePrices(from), ...sitePrices(product)])
  const id = (product.glovo ?? from.glovo)?.id
  return {
    ...product,
    barcode: product.barcode ?? from.barcode,
    ...(isPriced && { priceGr: from.priceGr }),
    ...(id !== undefined && { glovo: { id, pricedOn: (isPriced ? from : product).glovo?.pricedOn ?? null } }),
    ...(prices.length > 0 && { prices })
  }
}

export interface Known {
  /** Those the shop lists, and those it does not and Glovo did. */
  products: readonly ShopProduct[]
  /** Those there were before the shop was looked through. */
  before: readonly ShopProduct[]
  /** What products that went have cost, by their keys. */
  past: ReadonlyMap<string, SeenPrice[]>
}

/**
 * The products of Biedronka with what Glovo has of them today: prices, barcodes, and what the shop itself
 * does not list. That goes as soon as the shop lists it, and what it has cost goes on with the product
 * of the shop; and the other way round when the shop drops one that Glovo still has.
 */
export function withGlovo({ products, before, past }: Known, tiles: readonly ProductFacts[], today: LocalDate): ShopProduct[] {
  const own = products.filter(({ listedBy }) => listedBy === undefined)
  const theirs = new Map(products.flatMap((product) => (product.listedBy === undefined ? [] : [[product.id, product]])))
  const all = new Map(own.map((product) => [keyOf(product), product]))
  const isOwn = new Set(all.keys())
  const lastWith = new Map([...before, ...products].flatMap((product) => (product.glovo ? [[product.glovo.id, product]] : [])))
  const put = (product: ShopProduct, tile: ProductFacts) => {
    const last = lastWith.get(tile.id)
    // Not from a product the shop still lists: then it is the tile that turned out to be another thing.
    const isMoved = last !== undefined && keyOf(last) !== keyOf(product) && !isOwn.has(keyOf(last))
    all.set(keyOf(product), told(isMoved ? heir(product, last) : product, tile, today))
  }
  const { pairs, others } = joinedWith(own, tiles)
  for (const [product, tile] of pairs) put(product, tile)
  for (const tile of others) {
    const last = theirs.get(tile.id)
    const key = keyOf({ chain: 'Biedronka', id: tile.id })
    const prices = last ? last.prices : past.get(key)
    put(keepingGlovo({ chain: 'Biedronka', ...tile, priceGr: null, readOn: today, picture: last?.picture ?? null, ...(prices && { prices }) }, last), tile)
  }
  // What is not at Glovo today: the shop has it now, or Glovo calls it another name, or it is not to be seen.
  const seen = new Set(tiles.map(({ id }) => id))
  const unseen = joinedWith([...all.values()], [...theirs.values()].filter(({ id }) => !seen.has(id)))
  for (const [product, { id }] of unseen.pairs) all.set(keyOf(product), heir(product, theirs.get(id)!))
  for (const { id } of unseen.others) {
    const last = theirs.get(id)!
    if (last.readOn > addDays(today, -KEPT_DAYS)) all.set(keyOf(last), last)
  }
  return [...all.values()]
}
