/** The lists and pages of Organic Market, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { organic } from '../../src/products/chains/organic'
import type { ProductFacts } from '../../src/products/facts'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://organic24.pl'

// ---- the pages ----------------------------------------------------------------------------------

const shelf = (slug: string, name: string, ...below: string[]) =>
  `<li class="dropdown"><a href="/category/${slug}" class="category-link">${name}</a><span class="dropdown-toggle"></span>${below.length ? `<ul class="dropdown-menu">${below.join('')}</ul>` : ''}</li>`
const MENU = `<ul class="nav navbar-nav horizontal-categories">
  ${shelf('swieta', 'Świąteczne inspiracje')}
  ${shelf('zywnosc', 'Zdrowa żywność', shelf('sypkie', 'Sypkie'), shelf('napoje', 'Napoje'))}
  ${shelf('dzieci', 'Dla dzieci', shelf('musy', 'Przeciery i musy'), shelf('zabawki', 'Zabawki'))}
  ${shelf('suplementy', 'Suplementy i witaminy', shelf('superfoods', 'Superfoods'), shelf('witaminy', 'Witaminy'))}
</ul><ul class="mobileMenu"></ul>`

const thing = (id: number, name: string, { on = 'sypkie', called = 'Sypkie', price = '<div class="price nowrap">12,99 zł</div>' } = {}) => `<div class="product" data-product-id="${id}" data-sk-pd-item-id="${id}">
  <p class="name"> <a href="/rzecz-${id}.html" class="product_name">${name}</a> </p>
  <img src="/media/products/${id}/images/thumbnail/small_${id}.webp?lm=1" loading="lazy"> <p class="category"><a href="/category/${on}">${called}</a></p> ${price}</div>`
const page = (things: string[], { slug = 'zywnosc', last = 1 } = {}) =>
  `${MENU}<ul class="pagination">${Array.from({ length: last - 1 }, (_, at) => `<li><a href="/category/${slug}/${at + 2}">${at + 2}</a></li>`).join('')}</ul><div class="product-list" data-sk-pd-list-id="category_${slug}">${things.join('')}</div>`

const listed = (sites: Record<string, string>) => listedBy(organic, { [`${SITE}/`]: MENU, ...sites })
const onShelf = async (...things: string[]) => (await listed({ [`${SITE}/category/zywnosc`]: page(things) })).tiles

// ---- the lists ----------------------------------------------------------------------------------

describe('the lists of Organic Market', () => {
  it('are read to the end, those with things of every kind last', async () => {
    const { tiles, asked } = await listed({
      [`${SITE}/category/zywnosc`]: page([thing(1, '*DOBRE POLE Kasza jaglana (500g) - BIO (f)', { price: '<div class="price nowrap">9,99 zł</div><div class="price old_price">12,99 zł</div>' })], { last: 2 }),
      [`${SITE}/category/zywnosc/2`]: page([thing(2, 'Jabłka ekologiczne (ok.250 g) - BIO', { on: 'promocja', called: 'Promocja' })], { last: 2 }),
      [`${SITE}/category/swieta`]: page([thing(2, 'Jabłka ekologiczne (ok.250 g) - BIO', { on: 'promocja', called: 'Promocja' })])
    })
    expect(asked).toEqual(['', 'category/zywnosc', 'category/zywnosc/2', 'category/dzieci', 'category/swieta'].map((address) => `${SITE}/${address}`))
    expect(tiles).toEqual([
      {
        id: '1', name: 'DOBRE POLE Kasza jaglana BIO', brand: 'DOBRE POLE', url: `${SITE}/rzecz-1.html`, photo: `${SITE}/media/products/1/images/thumbnail/big_1.webp?lm=1`,
        path: ['Zdrowa żywność', 'Sypkie'], size: '500g', priceGr: 999, regularPriceGr: 1299
      },
      expect.objectContaining({ id: '2', name: 'Jabłka ekologiczne BIO', brand: null, path: ['Zdrowa żywność', 'Promocja'], size: '250 g' })
    ])
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Kasza jaglana BIO', brand: 'Dobre Pole', amount: 500, unit: 'g' })
  })

  it('have the brand in capitals in front, and the size of a whole box', async () => {
    const tiles = await onShelf(
      thing(1, '12x DOBRE POLE Napój owsiany (1l) - BIO (zbiorcze)'),
      thing(2, '12x DOBRE POLE Sok z cytryn (12x250ml) - BIO (zbiorcze)'),
      thing(3, '8x DOBRE POLE Spody do pizzy (2 x 150g) (zbiorcze)'),
      thing(4, 'DOBRA ŁĄKA SHOT imbir (100 ml)'),
      thing(5, 'DOBRE POLE (LEKKIE) Ciastka maślane 120g'),
      thing(6, 'DOBRE POLE Tuńczyk w oliwie (120 g/ 85 g) (dostępność: wt-pt)')
    )
    expect(tiles.map(({ name, brand, size }) => [name, brand, size])).toEqual([
      ['DOBRE POLE Napój owsiany BIO', 'DOBRE POLE', '12 x 1l'],
      ['DOBRE POLE Sok z cytryn BIO', 'DOBRE POLE', '12x250ml'],
      ['DOBRE POLE Spody do pizzy', 'DOBRE POLE', null],
      ['DOBRA ŁĄKA SHOT imbir', 'DOBRA ŁĄKA', '100 ml'],
      ['DOBRE POLE LEKKIE Ciastka maślane 120g', 'DOBRE POLE', '120g'],
      ['DOBRE POLE Tuńczyk w oliwie', 'DOBRE POLE', '120 g/ 85 g']
    ])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 12_000, unit: 'ml' })
  })

  it('leave out what is no food, and say what is for small children', async () => {
    const { tiles } = await listed({
      [`${SITE}/category/zywnosc`]: page([
        thing(1, 'DOBRE POLE Siemię lniane (500 g)', { on: 'superfoods', called: 'Superfoods' }),
        thing(2, 'DOBRE POLE Cynk (60 g)', { on: 'witaminy', called: 'Witaminy' }),
        thing(3, 'DOBRE POLE Herbata z jeżówki suplement diety (50 g)')
      ]),
      [`${SITE}/category/dzieci`]: page([
        thing(4, 'DOBRE POLE Klocki', { on: 'zabawki', called: 'Zabawki' }),
        thing(5, 'DOBRE POLE Drewniany samochodzik - FSC', { on: 'nowe', called: 'Nowe' }),
        thing(6, 'DOBRE POLE Mus jabłkowy (100 g)', { on: 'musy', called: 'Przeciery i musy' }),
        thing(1, 'DOBRE POLE Siemię lniane (500 g)', { on: 'superfoods', called: 'Superfoods' })
      ], { slug: 'dzieci' })
    })
    expect(tiles.map(({ id, forChildren }) => [id, forChildren])).toEqual([['1', true], ['3', undefined], ['6', true]])
  })

  it('are none when a page of them does not come, or has nothing', async () => {
    const first = { [`${SITE}/category/zywnosc`]: page([thing(1, 'DOBRE POLE Kasza (500g)')], { last: 2 }) }
    await expect(listed(first)).rejects.toThrow('404')
    await expect(listed({ ...first, [`${SITE}/category/zywnosc/2`]: page([], { last: 2 }) })).rejects.toThrow('has nothing on it')
    await expect(listed({ [`${SITE}/category/zywnosc`]: '<h1>Przerwa techniczna</h1>' })).rejects.toThrow('has nothing on it')
    await expect(listed({})).rejects.toThrow('has no food')
  })
})

// ---- the pages of products ----------------------------------------------------------------------

describe('a page of Organic Market', () => {
  const read = (html: string, name: string) => organic.page!.read(html, { name } as ProductFacts)
  const pageOf = (maker: string, description: string) => `<div id="productCard"><a href="/manufacturer/12" class="producer_name">${maker}</a> <span class="product_code">5900000000015</span>
    <div class="tab" id="product-tab-description-long">${description}</div><p id="producer-infromation">Dane: ul. Polna 1</p>`

  it('has the barcode, and what somebody has typed about it', () => {
    const typed = '<p>OPIS: Kasza</p><p>Składniki: kasza JAGLANA*, sól morska</p><p>*certyfikowany składnik ekologiczny</p><p>Wartości odżywcze w 100 g:</p><p>Wartość energetyczna: 1500 kJ/355 kcal<br>Tłuszcz: 3,5 g<br>Węglowodany: 70 g<br>w tym cukry: 1 g<br>Białko: 10 g<br>Sól: 0,1 g</p>'
    expect(read(pageOf('BIO DOBRE POLE (kasze)', typed), 'Bio Dobre Pole Kasza jaglana')).toEqual({
      brand: 'BIO DOBRE POLE',
      barcode: '5900000000015',
      ingredients: 'kasza JAGLANA*, sól morska. *certyfikowany składnik ekologiczny',
      per100: expect.objectContaining({ kcal: 355, fatG: 3.5, carbsG: 70, sugarsG: 1, proteinG: 10, saltG: 0.1 })
    })
  })

  it('names a maker that is no brand where the name does not say so', () => {
    expect(read(pageOf('WARZYWA I OWOCE BIO', ''), 'Jabłka ekologiczne BIO')).toMatchObject({ brand: null, ingredients: null, per100: null })
    expect(read('<h1>Nie ma takiej strony</h1>', 'Jabłka')).toBeNull()
  })
})
