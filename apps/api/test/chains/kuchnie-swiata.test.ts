/** The lists and pages of Kuchnie Świata, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { kuchnieSwiata } from '../../src/products/chains/kuchnie-swiata'
import type { ProductFacts } from '../../src/products/facts'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://sklep.kuchnieswiata.com.pl'
const [SAUCES, SOY, FREE, THINGS] = ['Sosy-1', 'Sosy_Sojowe-2', 'Produkty-bezglutenowe-3', 'Akcesoria-4'].map((one) => `/pol_m_KATALOG-PRODUKTOW_${one}.html`) as [string, string, string, string]

// ---- the pages ----------------------------------------------------------------------------------

const shelf = (address: string, name: string, below = '') => `<li class="nav-item"><a href="${address}" class="nav-link">${name}</a>${below && `<ul class="navbar-subsubnav"><li class="nav-header"><a href="#backLink"></a><a href="${address}">${name}</a></li>${below}<li class="nav-item --all"><a href="${address}">+ Pokaż wszystkie</a></li></ul>`}</li>`
const MENU = `<nav id="menu_categories"><ul class="navbar-nav"><li class="nav-item"><a href="/pol_m_NOWOSCI-9.html">NOWOŚCI</a></li><li class="nav-item"><span class="nav-link">KATALOG PRODUKTÓW</span><ul class="navbar-subnav">
  <li class="nav-header"><a href="#backLink"></a><span>KATALOG PRODUKTÓW</span></li>${shelf(FREE, 'Produkty bezglutenowe')}${shelf(SAUCES, 'Sosy', shelf(SOY, 'Sojowe'))}${shelf(THINGS, 'Akcesoria')}</ul></li><li class="nav-item"><a href="/contact.php">KONTAKT</a></li></ul></nav>`

const thing = (id: number, name: string, { price = '12,90', regular = '' } = {}) => `<div class="product col-12" data-product_id="${id}"><a class="product__icon" href="${SITE}/product-pol-${id}.html"><picture><source type="image/webp" srcset="/${id}.webp"></source><source media="(min-width: 421px)" type="image/jpeg" srcset="/hpeciai/${id}.jpg"></source></picture></a>
  <h3><a class="product__name" href="${SITE}/product-pol-${id}.html" title="">${name}</a></h3><strong class="price --main">${price} zł<span class="price_vat"> brutto</span></strong>${regular && `<span class="price --omnibus">Najniższa cena z 30 dni: <del>1,00 zł</del></span><span class="price --max"><span>Cena regularna: </span><del>${regular} zł</del></span>`}</div>`
const list = (things: string[], all?: number) => `${MENU}${all ? `<ul class="s_paging__item pagination" data-total="${all}" data-from="1" data-to="2" data-portions="2">` : ''}<section id="search" class="search products">${things.join('')}</section>`

const EMPTY = { [SITE + SOY]: list([]), [SITE + SAUCES]: list([]), [SITE + FREE]: list([]) }
const listed = (sites: Record<string, string>) => listedBy(kuchnieSwiata, { [`${SITE}/`]: MENU, ...EMPTY, ...sites })

// ---- the lists ----------------------------------------------------------------------------------

describe('the lists of Kuchnie Świata', () => {
  it('are read from the narrow ones to those that say little, and the things for a kitchen never', async () => {
    const { tiles, asked } = await listed({
      [SITE + SOY]: list([thing(1, 'Sos sojowy jasny 250ml Dobre Pole', { price: '9,90', regular: '12,90' }), thing(2, 'Sos sojowy ciemny 1L Dobre Pole')], 3),
      [`${SITE + SOY}?counter=1`]: list([thing(3, 'Sos Hoisin 397g Dobre Pole')], 3),
      [SITE + SAUCES]: list([thing(3, 'Sos Hoisin 397g Dobre Pole'), thing(4, 'Sos rybny 200ml Dobre Pole')]),
      [SITE + FREE]: list([thing(4, 'Sos rybny 200ml Dobre Pole')])
    })
    expect(asked).toEqual([`${SITE}/`, SITE + SOY, `${SITE + SOY}?counter=1`, SITE + SAUCES, SITE + FREE])
    expect(tiles[0]).toEqual({
      id: '1', name: 'Sos sojowy jasny 250ml Dobre Pole', url: `${SITE}/product-pol-1.html`, photo: `${SITE}/hpeciai/1.jpg`, path: ['Sosy', 'Sojowe'], size: '250ml', priceGr: 990, regularPriceGr: 1290
    })
    expect(tiles.map(({ id, path }) => [id, path.at(-1)])).toEqual([['1', 'Sojowe'], ['2', 'Sojowe'], ['3', 'Sojowe'], ['4', 'Sosy']])
  })

  it('have the size of a whole box, and no price of what has to go soon', async () => {
    const { tiles } = await listed({
      [SITE + SAUCES]: list([
        thing(1, '24x Mleczko kokosowe 400ml Dobre Pole', { price: '1 153,60' }),
        thing(2, 'Kawa mielona 250g Dobre Pole TERMIN PRZYDATNOŚCI 15-01-2027'),
        thing(3, 'Kawa ziarnista 250g Dobre Pole TERMIN PRZYDATNOŚCI 15-01-2027', { regular: '39,90' })
      ])
    })
    expect(tiles.map(({ name, size, priceGr, regularPriceGr }) => [name, size, priceGr, regularPriceGr])).toEqual([
      ['Mleczko kokosowe Dobre Pole', '24 x 400ml', 115_360, undefined],
      ['Kawa mielona 250g Dobre Pole', '250g', null, undefined],
      ['Kawa ziarnista 250g Dobre Pole', '250g', 1290, 3990]
    ])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 9600, unit: 'ml' })
  })

  it('are none when a page of them does not come, or when there is nothing on any', async () => {
    await expect(listed({ [SITE + SOY]: list([thing(1, 'Sos sojowy 250ml'), thing(2, 'Sos sojowy 1L')], 3) })).rejects.toThrow('404')
    await expect(listed({ [SITE + SOY]: '<h1>Przerwa techniczna</h1>' })).rejects.toThrow('has nothing on it')
    await expect(listed({})).rejects.toThrow('has nothing on its shelves')
  })
})

// ---- the pages of products ----------------------------------------------------------------------

describe('a page of Kuchnie Świata', () => {
  const FIELDS = { sklad: 'woda, SOJA 20%, sól', 'wartosci-ilosc': '100ml', energia1: '252', energia2: '60', tluszcz: '0,5', tnasycone: '0,1', weglowodany: '5,0', cukry: '1,2', bialko: '9,0', sol: '14,5' }
  const pageOf = (brand: string, fields: object = {}) => `<form id="projector_form"></form>${Object.entries(fields).map(([id, value]) => `<span id='${id}'>${value}</span>`).join('')}
    <script type="application/ld+json">{"@type": "Product", "brand": { "@type": "Brand", "name": "${brand}" }}</script><script>{"sizes":[{"code_extern":"A1","code_producer":"5900000000015"}]}</script>`
  const read = (html: string, name = 'Sos sojowy 250ml Dobre Pole') => kuchnieSwiata.page!.read(html, { name } as ProductFacts)

  it('has the barcode, what is in a thing, and what 100 ml of it has', () => {
    expect(read(pageOf('Dobre Pole S. A.', FIELDS))).toEqual({
      brand: 'Dobre Pole', barcode: '5900000000015', ingredients: 'woda, SOJA 20%, sól',
      per100: expect.objectContaining({ kcal: 60, fatG: 0.5, satFatG: 0.1, carbsG: 5, sugarsG: 1.2, proteinG: 9, saltG: 14.5 })
    })
  })

  it('may have a company for the brand that stands at the end of the name', () => {
    const brandOn = (said: string, name: string) => read(pageOf(said), name)?.brand
    expect(brandOn('Import Sp. z o.o.', 'Krabstiki mrożone 250g Dobre Pole')).toBe('Dobre Pole')
    expect(brandOn('DOBRE STARE POLE', 'Sos Hoisin 397g DSP')).toBe('DOBRE STARE POLE')
    expect(brandOn('', 'Trawa cytrynowa 85g')).toBeNull()
    expect(read('<h1>Nie ma takiej strony</h1>')).toBeNull()
  })
})
