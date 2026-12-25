/** The online shop of Intermarché, in the shape it had on 2026-12-25. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { intermarche } from '../../src/products/chains/intermarche'
import type { ProductFacts } from '../../src/products/facts'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://zakupy.intermarche.pl'
const MEDIA = `${SITE}/media/catalog/product/cache`
const [ON_A_SHELF, ON_ITS_PAGE] = ['f9e9f9ce1aca9ea659f99b39ea31316f', '5fd38e3da7a576d3547d574f789a1680']
const SLUGS = ['14-lubon', '71-swarzedz'] as const
type Slug = (typeof SLUGS)[number]

// ---- shelves ------------------------------------------------------------------------------------

/** The site writes everything but letters and digits as a number. */
const encoded = (value: unknown): string => JSON.stringify(value).replace(/[^\w.,-]/gu, (letter) => (letter === '"' ? '&quot;' : `&#x${letter.codePointAt(0)!.toString(16).toUpperCase()};`))
const noteOf = (id: string, name: string, path: readonly string[], more: object = {}) => encoded({ item_id: id, item_name: name, ...more, item_category: path[0], item_category2: path[1], item_category3: path[2], item_category4: path[3], item_list_id: '5' })

interface Shown { slug?: Slug, path?: string[], brand?: string, pack?: string, unit?: string, price?: string, old?: string, each?: string, photo?: string }
const tile = (id: string, name: string, { slug = '14-lubon', path = ['Nabiał', 'Sery'], brand = 'Serowar', pack = '', unit = '1', price = '3.49', old, each = '27.920000"></div> <div>/kg', photo = `${MEDIA}/${ON_A_SHELF}/a/b/${id}.png` }: Shown = {}) => `<form method="post" class="form product_addtocart_form"
  data-ga4-item="${noteOf(id, name, path, { brand, package: pack, unit })}" >
  <button @click="openModal" type="button">lista</button>
  <a href="${SITE}/${slug}/rzecz-${id}.html"
     class="product photo product-item-photo block mx-auto " tabindex="-1">
    <img class="object-contain w-full product-image-photo" @update-gallery.window="$el.src = $event.detail"
      src="${photo}" loading="lazy" width="240" height="165" />
  </a>
  <h3 class="line-clamp-1"> <a class="product-item-link text-black-dark" href="${SITE}/${slug}/rzecz-${id}.html" @click="open($el)" > ${name} </a> </h3>
  <span id="product-price-1" data-price-amount="${price}" data-price-type="finalPrice" class="price-wrapper " ></span>
  ${old ? `<span id="old-price-1" data-price-amount="${old}" data-price-type="oldPrice" class="price-wrapper " ></span>` : ''}
  <div class="price-per-unit order-2"> <div x-text="hyva.formatPrice(${each}</div> </div>
</form>`

const SHELVES = ['nabial', 'nabial/sery', 'napoje-i-alkohole', 'napoje-i-alkohole/alkohole', 'napoje-i-alkohole/woda', 'matka-i-dziecko', 'matka-i-dziecko/pieluszki', 'matka-i-dziecko/zywnosc-dla-dzieci', 'chemia-i-kosmetyki', 'spozywcze']
const OF_FOOD = ['nabial', 'napoje-i-alkohole/woda', 'matka-i-dziecko/zywnosc-dla-dzieci', 'spozywcze']
const addressOf = (slug: Slug, shelf: string, page = 1) => `${SITE}/${slug}/${shelf}.html${page === 1 ? '' : `?p=${page}`}`
const page = (slug: Slug, shelf: string, things: readonly string[], pages = 1) => `<html><body><nav>${SHELVES.map((one) => `<a href="${addressOf(slug, one)}">x</a>`).join(' ')}</nav>${things.join('\n')}
${pages > 1 ? `<a href="${addressOf(slug, shelf, 2)}" class="page">2</a> <a href="${addressOf(slug, shelf, pages)}" class="page last">${pages}</a>` : ''}</body></html>`

/** These pages, and nothing on the other shelves of both shops. */
const site = (pages: Parameters<typeof listedBy>[1]) => ({ ...Object.fromEntries(SLUGS.flatMap((slug) => OF_FOOD.map((shelf) => [addressOf(slug, shelf), page(slug, shelf, [])]))), ...pages })
/** The same shelf in both shops, page by page. */
const inBoth = (...pages: string[][]) => site(Object.fromEntries(SLUGS.flatMap((slug) => pages.map((things, at) => [addressOf(slug, 'nabial', at + 1), page(slug, 'nabial', things, pages.length)]))))
const read = async (...things: string[]) => (await listedBy(intermarche, inBoth(things))).tiles

const [CHEESE, YOGHURT, WAFER] = ['5900000000015', '5900000000022', '5900000000039']

describe('the shelves of Intermarché', () => {
  it('are those with food in two shops, and what both have is taken from the first', async () => {
    const { tiles, asked } = await listedBy(intermarche, site({
      [addressOf('14-lubon', 'nabial')]: page('14-lubon', 'nabial', [tile(CHEESE, 'Serowar Ser testowy 125 g', { pack: 'Kubek' })]),
      [addressOf('71-swarzedz', 'nabial')]: page('71-swarzedz', 'nabial', [tile(CHEESE, 'Serowar Ser testowy 125 g', { slug: '71-swarzedz', price: '3.99' }), tile(YOGHURT, 'Serowar Jogurt testowy 150 g', { slug: '71-swarzedz' })])
    }))
    expect(asked).toEqual([...SLUGS.flatMap((slug) => ['spozywcze', ...OF_FOOD].map((shelf) => addressOf(slug, shelf))), `${MEDIA}/${ON_ITS_PAGE}/a/b/${CHEESE}.png`])
    expect(tiles).toEqual([
      { id: CHEESE, name: 'Serowar Ser testowy 125 g', brand: 'Serowar', url: `${SITE}/14-lubon/rzecz-${CHEESE}.html`, photo: `${MEDIA}/${ON_A_SHELF}/a/b/${CHEESE}.png`, path: ['Nabiał', 'Sery'], size: '125 g', byWeight: false, priceGr: 349, regularPriceGr: null, barcode: CHEESE, shop: 'Luboń' },
      expect.objectContaining({ id: YOGHURT, shop: 'Swarzędz' })
    ])
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Ser testowy 125 g', brand: 'Serowar', amount: 125, unit: 'g', priceGr: 349, barcode: CHEESE, shop: 'Luboń' })
  })

  it('are read to their last page', async () => {
    const { tiles } = await listedBy(intermarche, inBoth(...[CHEESE, YOGHURT, WAFER].map((id) => [tile(id, `Rzecz ${id}`)])))
    expect(tiles.map(({ id }) => id)).toEqual([CHEESE, YOGHURT, WAFER])
  })

  it('have the photographs of the pages of products, where these are still called the same', async () => {
    const things = [tile(CHEESE, 'Ser testowy'), tile(YOGHURT, 'Jogurt testowy', { photo: `${SITE}/static/placeholder/small_image.jpg` })]
    const { tiles } = await listedBy(intermarche, { ...inBoth(things), [`${MEDIA}/${ON_ITS_PAGE}/a/b/${CHEESE}.png`]: 'a photograph' })
    expect(tiles.map(({ photo }) => photo)).toEqual([`${MEDIA}/${ON_ITS_PAGE}/a/b/${CHEESE}.png`, null])
  })

  it('have the price of an offer next to the usual one, and no day on which it ends', async () => {
    const [cheese] = await read(tile(CHEESE, 'Ser testowy 125 g', { price: '2.99', old: '3.99' }))
    expect(cheese).toMatchObject({ priceGr: 299, regularPriceGr: 399 })
    expect(factsOf(cheese)).toMatchObject({ priceGr: 399 })
  })

  it('have what is weighed for the price of a kilogram, and not of the 100 g one begins with', async () => {
    const tiles = await read(
      tile('2489750000000', 'Ser testowy, produkt wagowy', { unit: 'kg', pack: 'Produkt wagowy', price: '3.599', old: '4.499', each: '35.990000)"></div> <div>/kg' }),
      tile('2489750000001', 'Ser bez ceny kilograma, produkt wagowy', { unit: 'kg', each: '' })
    )
    expect(tiles.map((one) => [one.name, one.byWeight, one.priceGr, one.regularPriceGr])).toEqual([['Ser testowy', true, 3599, 4499], ['Ser bez ceny kilograma', true, null, null]])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 1000, unit: 'g', loose: true, barcode: null })
  })

  it('say how much of it there is in the name, or beside it', async () => {
    const tiles = await read(tile(CHEESE, 'Herbata testowa 40 g (20 x 2 g)', { pack: 'Torebka 2 g' }), tile(YOGHURT, 'Sok testowy', { pack: 'Butelka 1 l' }), tile(WAFER, 'Limonka, produkt sztukowy'))
    expect(tiles.map((one) => factsOf(one))).toMatchObject([{ amount: 40, unit: 'g' }, { amount: 1000, unit: 'ml' }, { name: 'Limonka', amount: 1, unit: 'piece' }])
  })

  it('have a brand where the site names one, and none where a line or a kind of meat stands there', async () => {
    const tiles = await read(tile(CHEESE, 'Czekolada testowa 100 g', { brand: '_' }), tile(YOGHURT, 'Mięso wołowe Szponder testowy, produkt wagowy', { brand: 'Mięso wołowe', unit: 'kg' }), tile(WAFER, '7Dni Rogalik testowy 60 g', { brand: '7Dni' }))
    expect(tiles.map(({ name, brand }) => [name, brand])).toEqual([['Czekolada testowa 100 g', null], ['Szponder testowy', null], ['7Dni Rogalik testowy 60 g', '7Dni']])
  })

  it('know a barcode of eight digits from a number of the chain itself', async () => {
    const tiles = await read(tile('0000059012344', 'Lizak testowy 12 g'), tile('0000003606025', 'Bułka testowa 60 g'), tile('0000020094676', 'Koper testowy 100 g'))
    expect(tiles.map(({ id, barcode }) => [id, barcode])).toEqual([['0000059012344', '59012344'], ['0000003606025', null], ['0000020094676', null]])
  })

  it('leave out what nobody eats, and mark what is for children', async () => {
    const tiles = await read(
      tile('5900000000046', 'Kreatyna testowa 300 g', { path: ['Napoje i alkohole', 'Napoje', 'Energetyczne i izotoniczne', 'suplementy'] }),
      tile('5900000000053', 'Magnez suplement diety 60 tabletek', { path: ['Spożywcze'] }),
      tile('5900000000060', 'Pałeczki 4 pary', { path: ['Spożywcze', 'Kuchnia azjatycka'] }),
      tile('5900000000077', 'Wino testowe 750 ml', { path: ['Napoje i alkohole', 'Alkohole', 'Wina'] }),
      tile('5900000000084', 'Słodzik testowy 18 g (300 tabletek)', { path: ['Spożywcze', 'Cukier'] }),
      tile('5900000000091', 'Deser testowy 100 g', { path: ['Matka i dziecko', 'Żywność dla dzieci'] }),
      tile('5900000000107', 'Kaszka testowa po 6. miesiącu 200 g', { path: ['Spożywcze', 'Płatki'] })
    )
    expect(tiles.map(({ name, forChildren }) => [name, forChildren])).toEqual([['Słodzik testowy 18 g (300 tabletek)', undefined], ['Deser testowy 100 g', true], ['Kaszka testowa po 6. miesiącu 200 g', true]])
  })

  it.each([
    ['a page before the last is empty', { [addressOf('14-lubon', 'nabial')]: page('14-lubon', 'nabial', [tile(CHEESE, 'Ser testowy')], 3), [addressOf('14-lubon', 'nabial', 2)]: page('14-lubon', 'nabial', [], 3) }, 'nothing on page 2 of nabial'],
    ['a shelf looks like nothing known', { [addressOf('71-swarzedz', 'spozywcze')]: '<html><body>Przerwa techniczna</body></html>' }, 'no food on its shelves'],
    ['a shop has nothing at all', {}, 'no food on its shelves'],
    ['the site refuses', { [addressOf('14-lubon', 'nabial')]: () => new Response('', { status: 403 }) }, '403']
  ])('are not half of what there is: %s', async (_, pages, words) => {
    await expect(listedBy(intermarche, site(pages))).rejects.toThrow(words)
  })
})

// ---- the page of a product ----------------------------------------------------------------------

const part = (id: string, title: string, inside: string) => `<section class="accordion-item" data-itm-js="accordion-item" id="product.${id}"> <button class="accordion-item-header"> <span class="accordion-item-title"> ${title} </span> </button> <div class="accordion-item-content"> <div class="pt-10"> ${inside} </div> </div> </section>`
const said = (title: string, text: string) => `<div class="text-base text-black mb-4 flex flex-col"> <span class="font-normal mb-4">${title}</span> ${text} </div>`
const row = (label: string, value: string) => `<div class="flex justify-between py-0.5"> ${label} <span class="value"> ${value} </span> </div>`

interface Said { path?: string[], ingredients?: string, energy?: string, grams?: [fat: string, saturated: string, carbs: string, sugars: string, fibre: string, protein: string, salt: string], beside?: string, about?: string }
const product = ({ path = ['Spożywcze', 'Słodycze', 'Czekolada'], ingredients = 'Cukier, miazga kakaowa, <strong>mleko</strong> w proszku.', energy = '2200.000 / 528.000', grams = ['30g', '18,5g', '55g', '50g', '3g', '7,2g', '0,3g'], beside = '', about = 'Czekolada na każdą okazję.' }: Said = {}) => `<html><body><form data-ga4-item="${noteOf(WAFER, 'Rzecz testowa 100 g', path)}">
<h1 class="text-lg font-semibold"> Rzecz testowa 100 g </h1></form>
${part('description', 'Opis produktu', said('Opis produktu', about))}
${part('composition', 'Skład', said('Składniki', ingredients) + said('Alergeny', 'mleko'))}
${part('nutritional', 'Wartości odżywcze', `<p class="font-semibold"> Średnia wartość odżywcza dla 100 g </p>${['Wartość energetyczna', 'Tłuszcze', 'w tym kwasy tłuszczowe nasycone', 'Węglowodany', 'w tym cukry', 'Błonnik pokarmowy', 'Białko', 'Sól'].map((label, at) => row(label, at === 0 ? energy : grams[at - 1]!)).join(' ')} ${beside}`)}
${part('manufacturer.information', 'Producent', said('Adres', 'Fabryka Testowa, porcje na zamówienie'))}
<form data-ga4-item="${noteOf(CHEESE, 'Coś podobnego', ['Nabiał'])}"></form></body></html>`
const says = (page: string) => intermarche.page!.read(page, {} as ProductFacts)
const VALUES = { kcal: 528, proteinG: 7.2, fatG: 30, carbsG: 55, sugarsG: 50, satFatG: 18.5, fiberG: 3, saltG: 0.3 }
const WITH_UNITS = '2200 kJ / 528 kcal'

describe('the page of a product of Intermarché', () => {
  it('says what is in it, and the values of 100 g', () => {
    expect(says(product())).toEqual({ ingredients: 'Cukier, miazga kakaowa, mleko w proszku.', per100: VALUES })
  })

  it('says nothing of a value nobody has put in', () => {
    expect(says(product({ grams: ['30g', '-', '55g', '-', '-', '7,2g', '-'] }))?.per100).toEqual({ ...VALUES, sugarsG: null, satFatG: null, fiberG: null, saltG: null })
  })

  it.each([
    ['stands without a word of portions', { energy: WITH_UNITS }, true],
    ['has more to say below', { energy: WITH_UNITS, beside: '<p>Dodatkowe informacje żywieniowe</p>' }, false],
    ['stands on a page that speaks of portions', { energy: WITH_UNITS, about: 'Ilość porcji: 4' }, false],
    ['was typed in by the shop, portions or not', { about: 'Ilość porcji: 4' }, true],
    ['is of a bar and not of 100 g of it', { energy: '700.000 / 168.000', grams: ['9g', '5g', '18g', '16g', '1g', '2g', '0,1g'] }, false],
    ['is of a can and not of 100 ml', { path: ['Napoje i alkohole', 'Napoje', 'Gazowane'], energy: '600.000 / 141.000', grams: ['0g', '0g', '35g', '35g', '-', '0g', '0g'] }, false],
    ['is of 100 ml of a drink', { path: ['Napoje i alkohole', 'Napoje', 'Gazowane'], energy: '180.000 / 42.000', grams: ['0g', '0g', '10,6g', '10,6g', '-', '0g', '0g'] }, true]
  ] satisfies [string, Said, boolean][])('tells whether a table is of 100 g: one that %s', (_, page, isSure) => {
    const { per100, ingredients } = says(product(page))!
    expect([per100 !== null, ingredients !== null]).toEqual([isSure, true])
  })

  it('is asked for where the list has it, and is none when there is no product on it', () => {
    expect(intermarche.page!.of({ url: `${SITE}/14-lubon/rzecz-1.html` } as ProductFacts)).toBe(`${SITE}/14-lubon/rzecz-1.html`)
    expect(says('<html><body><h1>Nie ma takiej strony</h1></body></html>')).toBeNull()
  })
})
