/**
 * Kaufland and Circle K at Glovo, which delivers from their shops. How a page of a shop there is made is told in ../glovo.ts,
 * by which Biedronka is read. The page of a part shows only its first group of things, up to some forty. The search shows
 * a hundred things for a word, but on 25 December 2026 it answered no more than twenty times a minute. Both chains have given
 * Glovo their own numbers, so a thing is the same in every town. A thing in a part has its barcode as well, and sometimes
 * a list of what is in it. For what only the search shows there is not even a shelf.
 *
 * As the search stops at a hundred, a word may find in one town what it does not find in another. Of the 8319 foods seen in
 * eight shops of Kaufland, Rzeszów had 75 in 100, with Katowice it was 86 and with Wrocław 89, each by its parts and 110 words.
 * With 125 words more in Wrocław, and with Kraków, it was 97. So these four are asked by the 180 words that find the most,
 * which is 994 questions. At least 95 in 100 come up that way: 166 of the questions had never been asked, so what they add is
 * not counted. For Circle K the names of its own groups are enough, 77 questions for some 440 foods of a shop in Warsaw.
 */
import { normaliseText } from '@baseline/shared'
import { type Carried, codesOf, shownOn } from '../glovo'
import { sizeIn } from '../kinds'
import { again, patience } from '../patience'
import { type Ask, type ListedShop, type Tile, makersBarcode } from '../tiles'
import { inShops } from './delivered'

const SITE = 'https://glovoapp.com/pl/pl'
const PICTURES = 'https://glovo.dhmedia.io/image'

type Shown = NonNullable<ReturnType<typeof shownOn>>

// ---- the parts ----------------------------------------------------------------------------------

const NO_FOOD = /^(?:drogeria|dla zwierzat|kwiaty|artykuly przemyslowe|opakowania|dom)/
/** Next to food for small children. */
const NO_FOOD_THERE = /^(?:artykuly dla niemowlat|pieluchy|zabawki|kultura)/
const FOR_CHILDREN = /^dziecko/
/** What is new or without meat stands elsewhere too, where one sees what it is. */
const OF_ALL_KINDS = /^(?:nowosci|jedz dobrze|wege)/

interface Part {
  /** "artykuly-spozywcze-sc.50866366/bakalie-c.50866661" */
  link: string
  path: string[]
}

function partsOf({ body = [] }: Shown): Part[] {
  const parts = body.flatMap(({ data: { title: wide = '', elements = [] } }) =>
    elements.flatMap((tile): Part[] => {
      const said = JSON.stringify(tile)
      const link = /link=([a-z0-9-]+-sc\.\d+\/[a-z0-9-]+-c\.\d+)"/.exec(said)?.[1]
      const { title = '' } = tile.data
      // Some ask a person first whether they are of age. Nobody here can say so for them.
      const isOpen = tile.type === 'COLLECTION_TILE' && !said.includes('"type":"POPUP"')
      return link && isOpen && !NO_FOOD.test(normaliseText(wide)) && !NO_FOOD_THERE.test(normaliseText(title)) ? [{ link, path: [wide, title] }] : []
    })
  )
  const isOfAllKinds = ({ path: [wide = ''] }: Part) => OF_ALL_KINDS.test(normaliseText(wide))
  return parts.toSorted((a, b) => Number(isOfAllKinds(a)) - Number(isOfAllKinds(b)))
}

// ---- the things ---------------------------------------------------------------------------------

/** What is only named on the page and stands elsewhere on it comes as "$6a" or "$undefined". */
const saidIn = (text: string | undefined): string => (text === undefined || text.startsWith('$') ? '' : text.replace(/\s+/g, ' ').trim())

/** "mąka, cukier, jaja. Alergeny: gluten, jaja", "Składniki: mąka, cukier. Przechowywać w suchym miejscu." Most descriptions praise the thing. */
function listedIn(description: string): string | null {
  const [before = '', allergens] = description.split(/Alergeny\s*:/i)
  const [, headed] = /(?:^|[.!*;] ?)sk[łl]ad(?:niki)?(?: produktu)? ?: ?(.*)$/iu.exec(before) ?? []
  const list = headed ?? (allergens === undefined ? '' : before)
  return list.replace(/[ .;,]*(?<!\p{L})(?:UWAGA|Najlepiej spożyć|Przechowywać|Po otwarciu)(?!\p{L}).*$/u, '').replace(/[\s.]+$/, '') || null
}

const inGrosze = (zloty: number): number => Math.round(zloty * 100)

/** What it costs, and without the offer it is on. Of some offers only the lowest price before them is said, in words: what such a thing costs otherwise nobody knows. */
function costOf({ price = 0, promotion }: Carried['data'], description: string): Pick<Tile, 'priceGr' | 'regularPriceGr'> {
  if (promotion?.price && promotion.price < price) return { priceGr: inGrosze(promotion.price), regularPriceGr: inGrosze(price) }
  const before = /najni[żz]sza cena\D*(\d+(?:[.,]\d+)?)/i.exec(description)?.[1]
  return { priceGr: before !== undefined && price < Number(before.replace(',', '.')) ? null : inGrosze(price) }
}

/** "Jabłko Grójeckie kg" */
const BY_KILOGRAM = /(?<=\p{L}) kg$/u

interface Shop {
  town: string
  slug: string
  /** Where the prices are of one shop. */
  place?: string
}

function tileOf(element: Carried, path: string[], address: string, place: string | undefined): Tile | null {
  const { type, data } = element
  const said = saidIn(data.name)
  if (!/^PRODUCT_(?:TILE|ROW)$/.test(type) || !data.externalId || said === '') return null
  const description = saidIn(data.description)
  const name = said.replace(BY_KILOGRAM, '')
  return {
    id: data.externalId,
    name,
    size: sizeIn(name),
    byWeight: name !== said,
    // No thing has a page of its own. The search for its whole name shows it among the first.
    url: `${address}?search=${encodeURIComponent(said)}`,
    photo: data.imageId?.startsWith('dh:') ? `${PICTURES}/${data.imageId.slice(3)}` : null,
    path,
    ...costOf(data, description),
    barcode: codesOf(element).find((code) => makersBarcode(code) !== null) ?? null,
    ingredients: listedIn(description),
    ...(FOR_CHILDREN.test(normaliseText(path[0] ?? '')) && { forChildren: true }),
    ...(place && { shop: place }),
    listedBy: 'glovo'
  }
}

/** @param path the part it is; the search has none, and what stands above its things is no shelf. */
const tilesOn = ({ body = [] }: Shown, path: string[], address: string, place?: string): Tile[] =>
  body.flatMap(({ data: { title, elements = [] } }) =>
    elements.flatMap((element) => tileOf(element, path.length > 0 && title ? [...path, title] : path, address, place) ?? [])
  )

const isTurnedAway = ({ body = [] }: Shown): boolean => body.some(({ data: { elements = [] } }) => elements.some(({ type }) => type === 'ERROR'))

/** @param words what to search for; without them the names of the groups that the parts do not show. */
async function tilesIn(ask: Ask, { town, slug, place }: Shop, words?: readonly string[]): Promise<Tile[]> {
  const address = `${SITE}/${town}/stores/${slug}`
  const front = shownOn(await again(ask, address))
  // A shop that is closed today.
  if (!front) return []
  // One page less is one of a thousand, and nothing is gone because of it for three months.
  const attempt = patience(slug)
  const look = (question: string) =>
    attempt(question, async () => {
      const shown = shownOn(await ask(`${address}?${question}`))
      if (!shown || isTurnedAway(shown)) throw new Error('it shows nothing')
      return shown
    })
  const tiles: Tile[] = []
  const groups = new Set<string>()
  for (const { link, path } of partsOf(front)) {
    const shown = await look(`content=${link}`)
    // Where there is no such part any more the front page comes.
    if (!shown || shown.activeElementSlug !== link.split('/').at(-1)) continue
    tiles.push(...tilesOn(shown, path, address, place))
    for (const name of [...path, ...(shown.body ?? []).map(({ data: { title } }) => saidIn(title))]) if (name !== '') groups.add(name)
  }
  for (const word of words ?? groups) {
    const shown = await look(`search=${encodeURIComponent(word)}`)
    if (shown) tiles.push(...tilesOn(shown, [], address, place))
  }
  return tiles
}

const listed = (chain: string, shops: readonly Shop[], words?: readonly string[]): ListedShop => ({
  chain,
  hosts: [new URL(SITE).hostname],
  photos: [new URL(PICTURES).hostname],
  pace: 4,
  list: (ask, tell) => inShops(shops, (shop) => tilesIn(ask, shop, words), tell),
  keptDays: 90
})

/** Those that find the most foods the ones before them have not found, in this order. Many are names of its own groups. */
const WORDS_FOR_KAUFLAND = `
  Konserwy i pasty warzywne | makaron ryżowy | BoboVita | earl | mielony | Budynie i kisiele | Przyprawy i dodatki kulinarne | Dżemy, miody, kremy
  roleski | fasola | Nestlé | Zupy i dania instant | pomidorami | wafel | Dodatki | Hipp | oliwa | cukierki | Barilla | orzeszki | Tarczyński | asia
  Soki, nektary i syropy | Mąka' | Mrożone owoce | herbatka | czekolada gorzka | Desery w proszku | napój gazowany | chipsy
  Jogurty owocowe i smakowe | kasza gryczana | pieczarkami | płatki owsiane | gumy | Małe lody | mleko modyfikowane | woda mineralna | herbatniki
  zioła | praliny | Żywność dla dzieci | Margaryna | kawa | parmezan | Knorr | krakersy | ketchup | Kuchnie świata | izotoniczny | galaretka | pasztet
  sałata | Śmietanki | filety | kluski śląskie | zielony | baton | jablkowy | Dania mięsne, drobiowe | musztarda | Ocet | Sery topione | Makaron
  Napoje energetyczne | buraki | chleb | pomarancza | ogórek | kukurydziane | słonecznik | syrop | Cukier | kotanyi | ciasto | Pizza | ziolowa | K-Bio
  sos sojowy | Graal | serek | klc | choco | jaj | bulion | smak | ziemniaczane | herbata owocowa | Napoje kawowe i mleczne | naturalne
  napój migdałowy | Mieszanki | nadzieniem | Owoce w syropie | papryka | ryż | salsa | Wędzonki inne | bułka | karmel | kozacki | Kubuś | lemoniada
  mieta | Owoce morza | Zupy mrożone | cebulka | ice tea | Musli | pierniki | curry | Lavazza | markizy | sok pomarańczowy | gołąbki
  Jogurty i napoje probiotyczne | proteinowe | sushi | Bakalie | camembert | Śledzie | stad | Tymbark | Wedel | żelki | Hortex | Popcorn | bazylia
  ciecierzyca | dżem | gnocchi | pomysl | Wegańskie | chili | kapusta | karkówka | kawa mielona | lizak | Lody | melvit | suszone | czarna | Salami
  bifix | chrzan | Kamis | makarony | Napoje roślinne. | szprotki | żurawina | barszcz | Batony zbożowe | bez | Błyskawiczne | delecta | guma
  Inne dania gotowe | makreli | Maślanka | mieszko | Pozostałe sosy | Słodycze | sok | Ukraińska | vitamin | favourites | flaki | kiełbasa | Majonez
  naleśniki | orzechami | tuńczyk | vifon | active | Azjatycka | croissant | czekolada mleczna | galeo | Kaczka | kanapka
`

export const kauflandAtGlovo = listed(
  'Kaufland',
  [
    { town: 'rzeszow', slug: 'kaufland-rze' },
    { town: 'katowice', slug: 'kaufland-ktw' },
    { town: 'wroclaw', slug: 'kaufland-wro' },
    { town: 'krakow', slug: 'kaufland-kra' }
  ],
  WORDS_FOR_KAUFLAND.split(/[|\n]/).map((word) => word.trim()).filter(Boolean)
)
export const circleK = listed('Circle K', [{ town: 'warszawa', slug: 'circle-k-waw', place: 'Warszawa' }])
