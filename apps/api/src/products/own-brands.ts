/**
 * Which chain has a product of Open Food Facts, where that can be told: by a brand only one of them
 * has, by a barcode that chain has made for its own things, or by what somebody noted of where it was
 * bought. A wrong chain is worse than a product that is missing, so whatever speaks for two of them,
 * or for another shop, speaks for none.
 *
 * Each brand was looked at in the 60,465 rows of the export for Poland, those of Biedronka, Lidl and Dino on
 * 2026-12-23 and those of the others on 2026-12-25: with whose barcodes it goes, for a brand of a chain is made by
 * many makers and that of a maker by one; which shops people noted with it; and whether the chain lists it, on its
 * site, at Glovo or in its online shop, and the others do not. Left out for that are Dolina Dobra (all by one maker),
 * Eatyx, Szlachecki and Dobrusia, which Biedronka sells and others may as well, Castello, which is flour at Lidl and
 * blue cheese everywhere else, and Targ Rybny, a brand of a maker that Dino has, unless it is "Targ Rybny Lidla". Of
 * the others, Choctopus of Żabka and Delisana of Carrefour are by one maker; Perla, Sunny Family, Fisher King and Augusto
 * of Netto, and So Food and Inna Bajka of Żabka, are in the shops of others too; and Fiesta, Salino and Familijne
 * Przysmaki are what a wholesaler has for any small shop.
 */
import { normaliseText } from '@baseline/shared'

/**
 * As the chain writes them, for that is how they are shown, and after a "|" how others do. The longer name of a part of a
 * brand stands on its own, as it does on the site.
 */
const BRANDS: Record<string, readonly string[]> = {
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
  Dino: ['Agro-Rydzyna', 'Bakaliowy Snack', 'Bakaliowy Targ', 'Big Snack', 'Bistro Smaku', 'Cukiernia Smaku', 'Deliss', 'Fabrico Gusto', 'Fire Up', 'Govita', 'Ice & Fun', 'Krasula', 'Kuchnia Smaku', 'Mroźny Ogród', 'ProUp', 'Rio de Brass', 'Suszone z Natury', 'Warzyw Moc', 'Wędzarnia Smaku'],
  Aldi: [
    'Albona', 'All Seasons', 'Almare', 'Alpen Schmaus', 'Asia Green Garden|Asian Green Garden', 'Back Family', 'Barissimo', 'Bellasan', 'Biscotto', 'Choceur', 'Cucina Nobile', 'Daylicious', 'Delikato', 'Dobre Plony', 'Finest Bakery', 'Goldähren', 'Golden Bridge',
    'Golden Power', 'Golden Seafood', 'Gourmet Finest Cuisine', 'Grandessa', 'GutBio', 'Knusperone', 'La Finesse', 'Le Gusto', 'Lyttos', 'Mamia', 'Mein Veggie Tag', 'Meine Käsetheke', 'Mięsne Specjały', 'Milsani', 'Moser Roth', 'Mucci', 'My Vay', 'Nusskati',
    "Pizza 'Ah", "Rio d'Oro", 'Roi de Trèfle', 'Santa Marta', 'Santa Mineralis', 'Seasons Best', 'Sun Snacks', 'Sweet Land', 'Takie Proste', 'Tesoros del Sur', "Trader Joe's", 'Wesoły Kurnik', 'Westminster', 'Wędliniarnia', 'Winter Traum', 'Wonnemeyer'
  ],
  Auchan: ['Auchan', 'Pewni Dobrego'],
  Carrefour: ['Carrefour|Carefour', 'Companino', 'Millo di Pasta', 'Mleczny Przystanek', 'Polska Gościna', 'Produits Blancs', 'Reflets de France', 'Simpl', 'Simplo', 'Targ Świeżości'],
  // Its owner supplies other small shops too, and they have the same brands.
  'Delikatesy Centrum': [
    'Ameli', 'Bakadelio', 'Baśniowa Pasieka', 'Codzienny', 'Dessimo', 'DJ Snack', 'Dobry Wybór', 'Dream Bean', 'Funny Morning', 'Jak Babcię Kocham|JBK', 'Kanka', 'Kuchnia Kachny', 'Kulinarny', 'Łakomcia', 'Magiczna Kraina', 'Mia Trattoria', 'Mleczna Zagroda',
    'Plony Zbóż', 'Sarita', 'Słoneczny Ogród', 'Smakotek', 'Szlachecka Wędzarnia', 'V-Max', 'Zacny', 'Złoty Łan'
  ],
  'E.Leclerc': [
    'Bio Village', 'Comptoir du Grain|Comptor du Grain|Compton du Grain', 'Côté Table', 'Douceur du Verger', 'Frucci', 'Jafaden', 'Kwintesencja Smaku|Kwint Smaku', 'Les Croisés', 'Marque Repère', 'Nat&vie', 'Notre Jardin', "P'tit Déli", "Pom'Lisse",
    'Tablier Blanc', 'Tokapi', 'Wiodąca Marka'
  ],
  Intermarché: ['Chabrior', 'Itinéraire des Saveurs', 'Monique Ranou', 'O la la!', 'Paquito', 'Pâturages', 'Saint Eloi', 'Top Budget', 'Z Mlecznej Drogi'],
  Kaufland: [
    'Benita', 'Crazy Wolf', 'K-Bio', 'K-Classic|K-Classik|K-Classsic|K-Klassik', 'K-Favourites|K-Favorites', 'K-Free', 'K-Gold Edition', 'K-Plant Based', 'K-Purland', 'K-Stąd Takie Dobre|Stąd Takie Dobre', 'K-Stoisko Mięsne', 'K-Take it Veggie|Take it Veggie',
    'K-to go', 'KLC'
  ],
  Lewiatan: ['Ale Dobre!', 'Baila!', 'BakalJe!', 'Cream it', 'Goldbrayner', 'Lamal', 'Minio', 'Pani Kuki', 'Prosto z Mleka', 'Vegelogy|Vegology', 'Wyborne Wędliny'],
  Makro: ['Aro', 'Fine Life', 'Horeca Select', 'Makro Chef', 'Metro Chef', 'Metro Premium', 'Metro Professional', 'Rioba'],
  Netto: [
    'Ariante', 'Bakersfield', 'Bellafonde', 'Bolinero', 'Chef de Pomme', 'Chestfords', 'Choco Bella', 'Corsarro', "Finton's", 'Happy Vege', 'Harvest Best', 'Kingsway', 'La Campagna', 'Løgismose', 'Mamone', 'Mex&Co', 'Miletto', 'Mistrz Rohus', 'Od Kokoszki', 'Ollineo',
    'Pasta Gussta', 'Port Netto', 'Premieur', 'Protein Lab', 'Pycha Micha', 'Rohus', 'Salling', 'Salsaretti', 'Sereno', 'Słodkie Historie', 'Snaxters', 'Stół Sołtysa', 'Twoje Bistro', 'Vespucci', 'Z Zieleniaka'
  ],
  POLOmarket: [
    'Amore Gusto', 'Aqua Rosa', 'Bacalis', 'Choco Charlie', 'Conchador', 'Don Giuliano', 'Felek Wafelek', 'Fiesta Grillesta', 'Giga Watt', 'Go Tove', 'Gumizaury', 'Hatti Tea', 'Master Fish', 'Mleczna Polana', 'Na Szlaku Smaku', 'Pasta la Vista',
    'Philosophie|Philisophie', 'Royal Gusto', 'Rzeźnik Szymon', 'Vit Morning', 'Wypiekarnia i Ciachownia', 'Zaczarowany Ogród'
  ],
  Rossmann: ['Altapharma', 'Babydream', 'Das Exquisite', 'enerBiO', 'Genuss Plus', 'Laudatio', 'Wellmix'],
  Selgros: ['Transgourmet', 'Transgourmet Economy', 'Transgourmet Quality'],
  Spar: ['Spar'],
  Stokrotka: ['Delito', 'Extra Line', 'Farm Milk', 'Gardinia|Gardina|Gardenia', 'Home Drink', 'Home Food', 'Home Relax', 'Mio&Rio', 'Monte Pero', 'Norvil', 'O! Jajo', 'O! Mięso', 'Pormet', 'Rev Up', 'Top Grill', 'Well Done', 'Wide Ocean'],
  Żabka: ['Dobra Karma', 'Foodini', 'Good Mood', 'Haps', 'Maczfit', 'Od Nowa', 'Plant Hunter', 'Słodka Pracownia', 'Szamamm|Szamam', 'Tomcio Paluch', 'Wegger', 'What a Shot', 'Wycisk', 'Z Dobrej Piekarni']
}

/**
 * Brands and chains whose names mean something else as well: "chleb codzienny", "smalec kulinarny", "300 g netto",
 * "Herbatniki Stokrotka". They count only where somebody has typed them as the brand.
 */
const WORDS_TOO: ReadonlySet<string> = new Set([
  'Ameli', 'Biscotto', 'Codzienny', 'Cream it', 'Dobra Karma', 'Dobry Wybór', 'Extra Line', 'Go Tove', 'Good Mood', 'Home Food', 'Kanka', 'Kulinarny', 'Mięsne Specjały', 'Minio', 'Mleczna Polana', 'Mleczna Zagroda', 'Notre Jardin', 'Od Nowa', 'Prosto z Mleka',
  'Protein Lab', 'Rohus', 'Simpl', 'Słodka Pracownia', 'Słoneczny Ogród', 'Sweet Land', 'Takie Proste', 'Well Done', 'Westminster', 'What a Shot', 'Wiodąca Marka', 'Z Zieleniaka', 'Zacny', 'Złoty Łan',
  'Delikatesy Centrum', 'Dino', 'Makro', 'Netto', 'Stokrotka'
])

const wordsOf = (text: string): string[] => normaliseText(text.replace(/&(?:amp|quot);/g, ' ')).replace(/['’`´]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []
/** "Gusto Bello" is GustoBello, and "Vita D'or" is Vitador. */
const squeezed = (text: string): string => wordsOf(text).join('')

interface OwnBrand {
  chain: string
  brand: string
}

const NAMED = new Map<string, OwnBrand>(
  Object.entries(BRANDS).flatMap(([chain, brands]) =>
    brands.flatMap((ways) => {
      const written = ways.split('|')
      return written.map((way) => [squeezed(way), { chain, brand: written[0]! }] as const)
    })
  )
)

/** Shorter names are also the beginning of others: "Top Fruit". */
const LONG_ENOUGH = 5

/** The longest brand of a chain that these words begin with: "Rzeźnik Szymon" is of POLOmarket, and "Rzeźnik" of Lidl. */
function beginning(words: readonly string[], isTyped: boolean): OwnBrand | null {
  for (let long = words.length; long > 0; long--) {
    const name = words.slice(0, long).join('')
    const own = NAMED.get(name)
    if (own && (isTyped ? name.length >= LONG_ENOUGH || long === words.length : name.length >= LONG_ENOUGH && !WORDS_TOO.has(own.brand))) return own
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

/** The chain itself, written where the brand belongs. A Baltic drink is called "Dino", a cheese of Lidl "Bluedino", and Netto Marken-Discount is another company. */
const CHAIN_NAMED: [RegExp, string][] = [
  [/\b(biedronka|jeronimo martins)\b/, 'Biedronka'],
  [/\blidl/, 'Lidl'],
  [/^dino( polska.*)?$|\bdino$/, 'Dino'],
  [/\baldi\b/, 'Aldi'],
  [/\bauchan\b/, 'Auchan'],
  [/\bcarrefour\b(?! fr\b)/, 'Carrefour'],
  [/\bdelikatesy centrum\b|\beurocash\b|^euro ?sklep$|^abc$/, 'Delikatesy Centrum'],
  [/\bleclerc\b/, 'E.Leclerc'],
  [/\bintermarche\b/, 'Intermarché'],
  [/\bkaufland\b/, 'Kaufland'],
  [/\blewiatan\b/, 'Lewiatan'],
  [/^(makro|metro)( cash.*| ag)?$/, 'Makro'],
  [/^netto\b(?! (marken|md)\b)|\bport netto\b/, 'Netto'],
  [/\bpolo ?market\b|\bpolskie supermarkety\b/, 'POLOmarket'],
  [/\brossmann?\b/, 'Rossmann'],
  [/\bselgros\b/, 'Selgros'],
  [/\b(euro|inter)?spar\b/, 'Spar'],
  [/^stokrotka\b/, 'Stokrotka'],
  [/\bzabka\b/, 'Żabka']
]
/** All that a text names: "Carrefour/Kaufland" is two. */
const chainsNamed = (text: string): string[] => {
  const words = wordsOf(text).join(' ')
  return CHAIN_NAMED.flatMap(([name, chain]) => (name.test(words) ? [chain] : []))
}
export const chainNamed = (text: string): string | null => chainsNamed(text)[0] ?? null

/**
 * Whose number a barcode begins with. Of the 1035 with those of Lidl 818 say a brand of Lidl and of the 61
 * with those of Dino 46 one of Dino. The rest say the chain, one of its brands written wrong, or a smaller one; two say
 * another chain by a slip. Biedronka, Selgros and Żabka have no such numbers: their things carry those of whoever makes
 * them. The short ones that begin with 20 say nothing, as every chain may use them, but those with 280 are of Aldi.
 */
const CHAIN_BARCODES: [RegExp, string][] = [
  [/^(4056489|4335619)\d{6}$/, 'Lidl'],
  [/^(590191262|590288449)\d{4}$/, 'Dino'],
  [/^280\d{5}$/, 'Aldi'],
  [/^(?=\d{13}$)(2008080|4047247|4061458|4061459|4061461|4061464|4065002|4065019|4065059|4068261|4068262|4068263|4068706|4088600|4099200)/, 'Aldi'],
  [/^(?=\d{13}$)(3245676|3245677|3245678|3254560|3254565|3596710|3665257|59042151|8435177)/, 'Auchan'],
  [/^(?=\d{13}$)(3245390|3245411|3245412|3245413|3245414|3270190|3560070|3560071|5400101|59057843|8445509)/, 'Carrefour'],
  [/^(?=\d{13}$)(59022417|590823594|590823595|590823597)/, 'Delikatesy Centrum'],
  [/^(?=\d{13}$)(3450970|3450971|3564700|3564706|3564707|3564708|3564709|376011376|590173607|590262709|590262720|590444123|590676464|590762533|590763731|590763732)/, 'E.Leclerc'],
  [/^(?=\d{13}$)(3250390|3250391|3250392|3410280)/, 'Intermarché'],
  [/^(?=\d{13}$)(4047902|4047905|4063367|4067776|4300175|4335896|4337185)/, 'Kaufland'],
  [/^(?=\d{13}$)(590376070|590376071)/, 'Lewiatan'],
  [/^(?=\d{13}$)(4337182|59022412)/, 'Makro'],
  [/^(?=\d{13}$)(5712871|5712872|5712873|5712874|5712875|5712876|5712877|5713507|5901529)/, 'Netto'],
  [/^(?=\d{13}$)5906734/, 'POLOmarket'],
  [/^(?=\d{13}$)(4047196|4068134|4305615)/, 'Rossmann'],
  [/^(?=\d{13}$)8710671/, 'Spar'],
  [/^(?=\d{13}$)(209876|5907468)/, 'Stokrotka']
]

/** Other shops with things of their own. */
const OTHER_SHOP = /\b(albert heijn|asda|billa|carrefour fr|coop|dealz|despar|edeka|globus|hofer|m s food|marks spencer|mercadona|migros|netto (marken|md)|norma|penny|piotr i pawel|real quality|rewe|sainsburys|spolem|tesco)\b/

/** Typed wrong, as somebody who looked at them on 2026-12-25 could tell: a drink of Dobra Kaloria as "Dobra Karma", and a kebab of its maker as "Żabka". */
const SLIPS: ReadonlySet<string> = new Set(['5902768514209', '5903738866601'])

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
export function chainOf({ barcode, name, brands, stores }: FoundWhere): { chain: string, brand: string | null } | null {
  // Where nobody noted a brand, the name may begin with it: "Pastani Makaron".
  const isTyped = brands !== ''
  const [made, sold] = [partsOf(isTyped ? brands : name), partsOf(stores)]
  if (SLIPS.has(barcode) || made.some((brand) => OTHER_SHOP.test(wordsOf(brand).join(' ')))) return null
  const own = made.flatMap((brand) => beginning(wordsOf(brand), isTyped) ?? [])
  const named = made.flatMap(chainsNamed).filter((chain) => isTyped || !WORDS_TOO.has(chain))
  const told = new Set([...own.map(({ chain }) => chain), ...named, ...CHAIN_BARCODES.flatMap(([number, chain]) => (number.test(barcode) ? [chain] : []))])
  const there = new Set(sold.map(chainNamed))
  // A shop nobody has heard of among the brands of a chain means that one of the two is a slip, and so does a brand of another chain in the name.
  const [chain = there.size === 1 ? [...there][0] : null, other] = told
  const within = brandsWithin(`${brands}, ${name}`)
  if (!chain || other || (sold.length > 0 && !there.has(chain)) || within.some(({ chain: its }) => its !== chain)) return null
  // "Auchan, Pewni Dobrego": the chain is a brand there as well, and the other one says more.
  const [brand = null, ...more] = new Set([...own, ...within].map((its) => its.brand))
  return { chain, brand: (brand === chain && more[0]) || brand }
}
