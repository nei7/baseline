/**
 * Lisek, a shop of Warsaw that brings things within minutes. The page of a shelf carries all that stands on it, with
 * barcodes, so a week costs some 30 questions. What a thing is made of is on its own page, and that is read by the same
 * reader as when a single barcode is asked about (../lisek.ts). On 2026-12-25 there were 4952 foods, 6 of 10 of them
 * sold out: they stay, as tomorrow it is others. Its offers have no last day. Whose a thing is it says only in the name:
 * the titles, in capitals, are "KITKAT", but "KOTLET" and "PRYMAT PIEPRZ" as well.
 */
import { unlessGone } from '../../http/asking'
import { jsonAt } from '../../leaflets/sources'
import { readLisekPage } from '../lisek'
import { carriedIn } from '../maker-pages'
import type { ListedShop, Tile } from '../tiles'

const SITE = 'https://lisek.app'

// ---- the shelves --------------------------------------------------------------------------------

/**
 * Whole shelves of food, in the order they are read. A product is put down with the first it is found on, and what it is
 * says more than what it is without. All food of the others, as "Nowości" and "Bez Glutenu", stands on one of these too.
 */
const FOOD = ['Nabiał i sery', 'Mięso, ryby i wędliny', 'Owoce i warzywa', 'Piekarnia', 'Produkty sypkie', 'Spiżarnia', 'Przyprawy', 'Oleje, Sosy i dressingi', 'Deser zrób to sam', 'Śniadaniowe klasyki', 'Dania gotowe', 'Mrożonki', 'Lody', 'Słodycze', 'Przekąski i bakalie', 'Kawa i herbata', 'Napoje', 'Energetyki', 'Woda', 'Kuchnie Świata', 'Wege i Vegan', 'Bez Laktozy', 'Prosty skład', 'Bez Cukru']
/** Food on shelves of other things. */
const SOBER = new Set(['Piwo i cydr > Bezalkoholowe', 'Wino > Bezalkoholowe'])
const FOR_CHILDREN = new Set(['Mama i Dziecko > Deserki dla niemowląt', 'Mama i Dziecko > Kaszki i kleiki', 'Mama i Dziecko > Mleko modyfikowane', 'Mama i Dziecko > Musy i napoje', 'Mama i Dziecko > Zupki i obiadki'])
const PARTS = new Set([...SOBER, ...FOR_CHILDREN, 'Dla Sportowców > Batony i słodycze', 'Dla Sportowców > Produkty wysokobiałkowe', 'Promocje > Dla pichcących', 'Święta w Lisku > Gotuj z Liskiem'])
/** What stands here is no food, whatever other shelf it stands on. */
const NO_FOOD = new Set(['Dla Sportowców > Suplementy', 'Mrożonki > Lód w kostkach'])

interface Shelf {
  id: number
  name: string
  subCategories: { name: string }[]
}

const shelfOf = (...names: string[]): string => names.map((name) => name.trim()).join(' > ')
const hasFood = ({ name, subCategories }: Shelf): boolean => FOOD.includes(name.trim()) || subCategories.some((part) => PARTS.has(shelfOf(name, part.name)))
const turnOf = ({ name }: Shelf): number => (FOOD.includes(name.trim()) ? FOOD.indexOf(name.trim()) : FOOD.length)

/** What the site has asked its own server to make this page, as "categories", with the answer. */
function answerIn(html: string, what: string): unknown {
  const carried = carriedIn(html)
  const answers = [...carried.matchAll(/"queries":(?=\[)/g)].flatMap(({ index, 0: { length } }) => jsonAt(carried, index + length) as { queryKey: unknown[], state: { data?: unknown } }[])
  return answers.find(({ queryKey }) => queryKey[0] === what)?.state.data ?? null
}

/** As the shop makes its addresses: "Mięso, ryby i wędliny" is "mieso-ryby-i-wedliny". */
const inAddress = (name: string): string => name.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// ---- what stands on them ------------------------------------------------------------------------

interface Listed {
  /** The barcode, or a number of the shop's own. */
  ean: string
  headline: string
  /** "400g" */
  packInfo: string | null
  /** In złoty. */
  price: number
  priceBeforePromo: number
  imagePath: string
  /** The shelf it stands on here. */
  mainCategoryName: string
  subCategoryName: string
  subCategoryId: number
  isAlcohol: boolean
  /** Several things together. */
  isBundle: boolean
}

/** What is sold off before its last day stands on the shelf a second time, as "5900000000015_CLONE_SoonToBeWaste", and so does a banana that is not ripe yet. */
const COPY = /_CLONE_\w+$/

const WITHOUT_ALCOHOL = /0(?:[,.]0)?\s?%|bezalkohol/i
const NOT_EATEN = /suplement|collagen naticol|health labs care|tabletk|hydrotabs|mata bambusowa|pałeczki do/i

function isFood({ headline, isAlcohol, isBundle }: Listed, main: string, shelf: string): boolean {
  if (isBundle || (!FOOD.includes(main) && !PARTS.has(shelf)) || NOT_EATEN.test(headline)) return false
  return !isAlcohol || SOBER.has(shelf) || WITHOUT_ALCOHOL.test(headline)
}

const PHOTOS = 'https://res.cloudinary.com/lisek-app/image/upload/f_auto,q_auto,w_400/Products/'

/** @param id of the shelf */
function tileOf({ ean, headline, packInfo, price, priceBeforePromo, imagePath, subCategoryName, subCategoryId }: Listed, id: number, path: string[]): Tile {
  return {
    id: ean,
    name: headline,
    // There is a short address too, but it only sends to this one, and that is a question more.
    url: [SITE, 'sklep', inAddress(path[0]!), id, inAddress(subCategoryName), subCategoryId, inAddress(headline), ean].join('/'),
    photo: imagePath === '' ? null : imagePath.startsWith('http') ? imagePath : PHOTOS + encodeURIComponent(imagePath),
    path,
    size: packInfo,
    priceGr: Math.round(price * 100),
    ...(priceBeforePromo > price && { regularPriceGr: Math.round(priceBeforePromo * 100) }),
    barcode: ean,
    ...(FOR_CHILDREN.has(shelfOf(...path)) && { forChildren: true })
  }
}

export const lisek: ListedShop = {
  chain: 'Lisek',
  hosts: ['lisek.app'],
  photos: ['res.cloudinary.com'],
  async list(ask, tell) {
    const shelves = answerIn(await ask(`${SITE}/`), 'categories') as Shelf[] | null
    if (shelves === null) throw new Error('Lisek has no menu')
    const noFood = new Set<string>()
    const own = new Map<string, Tile>()
    const copies = new Map<string, Tile>()
    for (const { id, name } of shelves.filter(hasFood).toSorted((a, b) => turnOf(a) - turnOf(b))) {
      const html = await ask(`${SITE}/sklep/${inAddress(name)}/${id}`).catch(unlessGone)
      if (html === '') continue
      const shelf = answerIn(html, 'category') as { products: Listed[] } | null
      if (shelf === null) throw new Error(`${name.trim()} has no products at Lisek`)
      for (const listed of shelf.products) {
        const product = { ...listed, ean: listed.ean.replace(COPY, '') }
        const found = product.ean === listed.ean ? own : copies
        const path = [product.mainCategoryName.trim(), product.subCategoryName.trim()]
        if (NO_FOOD.has(shelfOf(...path))) noFood.add(product.ean)
        else if (!found.has(product.ean) && isFood(product, path[0]!, shelfOf(...path))) found.set(product.ean, tileOf(product, id, path))
      }
      tell(`${shelf.products.length} on ${name.trim()}`)
    }
    // A copy counts only where the product itself is not listed: its own page is there even then.
    const tiles = new Map([...copies, ...own])
    for (const id of noFood) tiles.delete(id)
    if (tiles.size === 0) throw new Error('Lisek lists no food')
    return tiles.values()
  },
  page: {
    of: ({ url }) => url,
    read(html, { id }) {
      const said = readLisekPage(html, id)
      return said && { ingredients: said.ingredients, per100: said.per100 }
    }
  }
}
