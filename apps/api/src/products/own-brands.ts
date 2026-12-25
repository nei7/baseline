/**
 * Which chain has a product of Open Food Facts, where that can be told: by a brand only one of them
 * has, by a barcode that chain has made for its own things, or by what somebody noted of where it was
 * bought. A wrong chain is worse than a product that is missing, so whatever speaks for two of them,
 * or for another shop, speaks for none.
 *
 * Each brand was looked at on 2026-12-23 in the 60,465 rows of the export for Poland: with whose barcodes
 * it goes, for a brand of a chain is made by many makers and that of a maker by one; which shops
 * people noted with it; and whether the chain lists it, on its site or at Glovo. Left out for that are
 * Dolina Dobra (all by one maker), Eatyx, Szlachecki and Dobrusia, which Biedronka sells and others may
 * as well, Castello, which is flour at Lidl and blue cheese everywhere else, and Targ Rybny, a brand
 * of a maker that Dino has, unless it is "Targ Rybny Lidla".
 */
import { normaliseText } from '@baseline/shared'
import type { ShopSite } from './facts'

/** As the chain writes them, for that is how they are shown. The longer name of a part of a brand stands on its own, as it does on the site. */
const BRANDS: Record<ShopSite, readonly string[]> = {
  Biedronka: [
    'Allegro', 'Asia Flavours', 'Bakador', 'Bakador Selection', 'Bakallino', 'Bakello', 'Be Power', 'Bonitki', "Cafe d'Or", 'Candi', 'Culineo', 'Czas na Grill', 'Dania Express', 'Delikate', 'Diuna', 'Donatello', 'El Toro Rojo', 'Elios',
    'Fizz Up', 'FruVita', 'Go Active', 'Go Vege', 'GoBio', 'GustoBello', 'Jadłowiec', 'Kraina Mięs', 'Kraina Mięs Select', 'Kraina Wędlin', 'Kraina Wędlin Nature', 'Kraina Wędlin Select', 'Madero', 'Magnetic', 'Marinero', 'Marletto', 'Meltie',
    'Miami', 'Mleczna Dolina', 'Moja Kurka', 'Mroźna Kraina', 'Nasza Spiżarnia', 'Nasze Smaki', 'Olej Wyborny', 'Pano', 'Pastani', 'Plony Natury', 'Polaris', 'Rapsodia', 'Remsey', 'Riviva', 'Salato', 'Słodka Kraina', 'Smacznego', 'Sottile Gusto',
    'Swojska Chata', 'Światowid', 'Tolonis', 'Top', 'Top Chips', 'Twój Deser', 'Twoje Słodkie Chwile', 'Vital Fresh', 'Vitanella', 'Wyborny Olej', 'Yeemy'
  ],
  Lidl: [
    'Alesto', 'Alma Latina', 'Ballino', 'Baresa', 'Belbake', 'Bellarom', 'Bluedino', 'Bon Gelati', 'Chef Select', 'Combino', 'Crownfield', 'Cukiernia Lidla', 'Deluxe', 'Duc de Coeur', 'Dulano', 'El Tequito', 'Eridanous', 'Favorina', 'Fin Carré', 'Freeway',
    'Freshona', 'Gelatelli', 'Golden Sun', 'Grafschafter', 'Grill & Fun', 'Harvest Basket', 'Italiamo', 'J.D. Gross', 'Kania', 'Kong Strong', 'Kuchnia Lidla', 'Kuljanka', 'Lord Nelson', 'Maribel', 'McEnnedy', 'Milbona', 'Mister Choc', 'Nautica', 'Nixe',
    'Ocean Sea', 'Piekarnia Lidla', 'Pikok', 'Pikok Pure', 'Pilos', 'Pilos Pure', 'Piratki', 'Primadonna', 'Regionalne Polskie Szlaki', 'Regionalne Szlaki', 'Ryneczek Lidla', 'Rzeźnik', 'Saguaro', 'Select & Go', 'Snack Day', 'Sol & Mar', 'Solevita', 'Sondey',
    'Sweet Corner', 'Targ Rybny Lidla', 'Tastino', 'Tiradell', 'Trattoria Alfredo', 'Vemondo', "Vita D'or", 'Vitasia', 'Złota Nioska'
  ],
  // The site of Dino itself calls them its own, but for Agro-Rydzyna, which makes its meat.
  Dino: ['Agro-Rydzyna', 'Bakaliowy Snack', 'Bakaliowy Targ', 'Big Snack', 'Bistro Smaku', 'Cukiernia Smaku', 'Deliss', 'Fabrico Gusto', 'Fire Up', 'Govita', 'Ice & Fun', 'Krasula', 'Kuchnia Smaku', 'Mroźny Ogród', 'ProUp', 'Rio de Brass', 'Suszone z Natury', 'Warzyw Moc', 'Wędzarnia Smaku']
}

const wordsOf = (text: string): string[] => normaliseText(text.replace(/&(?:amp|quot);/g, ' ')).replace(/['’`´]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []
/** "Gusto Bello" is GustoBello, and "Vita D'or" is Vitador. */
const squeezed = (text: string): string => wordsOf(text).join('')

const NAMED = new Map((Object.keys(BRANDS) as ShopSite[]).flatMap((chain) => BRANDS[chain].map((brand) => [squeezed(brand), { chain, brand }] as const)))

/** Shorter names are also the beginning of others: "Top Fruit". */
const LONG_ENOUGH = 5

interface OwnBrand {
  chain: ShopSite
  brand: string
}

/** The longest brand of a chain that these words begin with. */
function beginning(words: readonly string[], isShortTold: boolean): OwnBrand | null {
  for (let long = words.length; long > 0; long--) {
    const name = words.slice(0, long).join('')
    const own = NAMED.get(name)
    if (own && (name.length >= LONG_ENOUGH || (isShortTold && long === words.length))) return own
  }
  return null
}

/** The brand of a chain that a brand is, or begins with: "Pikok od Krajana", "Pilos Lidl". */
export const ownBrand = (text: string): OwnBrand | null => beginning(wordsOf(text), true)

/** Those that stand anywhere in a text: "Gorzka czekolada Deliss 70%", "Kefir mleczna dolina". */
const brandsWithin = (text: string): OwnBrand[] => wordsOf(text).flatMap((_, at, words) => beginning(words.slice(at), false) ?? [])

/** A name without a brand, wherever it stands in it. */
export function without(name: string, brand: string): string {
  const [words, gone] = [name.split(/\s+/), squeezed(brand)]
  for (let from = 0; from < words.length; from++) {
    for (let to = from + 1; to <= words.length; to++) if (squeezed(words.slice(from, to).join(' ')) === gone) return [...words.slice(0, from), ...words.slice(to)].join(' ')
  }
  return name
}

/** The chain itself, written where the brand belongs. A Baltic drink is called "Dino", and a cheese of Lidl "Bluedino". */
const CHAIN_NAMED: [RegExp, ShopSite][] = [
  [/\b(biedronka|jeronimo martins)\b/, 'Biedronka'],
  [/\blidl/, 'Lidl'],
  [/^dino( polska.*)?$|\bdino$/, 'Dino']
]
export const chainNamed = (text: string): ShopSite | null => CHAIN_NAMED.find(([name]) => name.test(wordsOf(text).join(' ')))?.[1] ?? null

/**
 * Whose number a barcode begins with. Of the 1035 with those of Lidl 818 say a brand of Lidl and of the 61
 * with those of Dino 46 one of Dino. The rest say the chain, one of its brands written wrong, or a smaller one; two say
 * another chain by a slip. Biedronka has no such numbers: its things carry those of whoever makes them. The short ones that
 * begin with 20 say nothing, as every chain may use them.
 */
const CHAIN_BARCODES: [RegExp, ShopSite][] = [
  [/^(4056489|4335619)\d{6}$/, 'Lidl'],
  [/^(590191262|590288449)\d{4}$/, 'Dino']
]

/** Other shops with things of their own. */
const OTHER_SHOP = /\b(aldi|auchan|carrefour|dealz|edeka|intermarche|k (bio|classic|classik|favou?rites|free|purland|take it veggie|to go)|kaufland|lewiatan|netto|polomarket|rewe|rossmann|spar|stokrotka|tesco|zabka)\b/

export interface FoundWhere {
  barcode: string
  name: string
  /** As people typed them, with commas between. */
  brands: string
  stores: string
}

const partsOf = (text: string): string[] => text.split(',').map((part) => part.trim()).filter(Boolean)

/**
 * The chain that has a product, and its brand where that is one of the chain. null where nothing tells,
 * or two things tell differently. What is noted of the shop alone counts only where no other shop is named.
 */
export function chainOf({ barcode, name, brands, stores }: FoundWhere): { chain: ShopSite, brand: string | null } | null {
  // Where nobody noted a brand, the name may begin with it: "Pastani Makaron".
  const [made, sold] = [partsOf(brands || name), partsOf(stores)]
  if (made.some((brand) => OTHER_SHOP.test(wordsOf(brand).join(' ')))) return null
  const own = made.flatMap((brand) => ownBrand(brand) ?? [])
  const told = new Set([...own.map(({ chain }) => chain), ...made.flatMap((brand) => chainNamed(brand) ?? []), ...CHAIN_BARCODES.flatMap(([number, chain]) => (number.test(barcode) ? [chain] : []))])
  const there = new Set(sold.map(chainNamed))
  // A shop nobody has heard of among the brands of a chain means that one of the two is a slip, and so does a brand of another chain in the name.
  const [chain = there.size === 1 ? [...there][0] : null, other] = told
  const within = brandsWithin(`${brands}, ${name}`)
  if (!chain || other || (sold.length > 0 && !there.has(chain)) || within.some(({ chain: its }) => its !== chain)) return null
  return { chain, brand: (own[0] ?? within[0])?.brand ?? null }
}
