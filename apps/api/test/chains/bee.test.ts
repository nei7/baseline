/** The pages of Bee.pl, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { bee } from '../../src/products/chains/bee'
import type { Tile } from '../../src/products/tiles'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://www.bee.pl'

const link = (address: string, name: string) => `<a class="menu-cat-card-trigger" id="mcct" href="${address}" data-parent-name="${name}" title="${name}"> <img src="https://cf-bee.statiki.pl/images/cat/icon.png" alt="${name}"> <span class="menu-cat-card-trigger-text">${name}</span> </a>`
const FOOD = '/9000-produkty-spozywcze-i-delikatesy'
const CHILDREN = '/11517-zdrowe-jedzenie-dla-dzieci'
const home = (...links: string[]) => `<html><body><nav>${links.join('')}</nav></body></html>`
const HOME = home(link(FOOD, 'Produkty spożywcze i Delikatesy'), link('/9292-suplementy-diety', 'Suplementy diety'), link('/11654-produkty-do-domu', 'Dom'))

const product = (id: string, name: string, more: { list?: string, category?: string, price?: string, model?: string, brand?: string } = {}) => {
  const { list = 'cat_9000', category = 'Produkty spożywcze i Delikatesy / Bakalie i suszone owoce / Rodzynki', price = '36.99', model = '5900000000015', brand = 'Testowa &amp; Synowie' } = more
  return `<div class="li ajax_block_product col-xs-12"><div class="product-image-container"> <a class="product_img_link m_pl_new-box ecommerce-datalayer image" href="/rodzynki-1-kg_p${id}.html" title="${name}" data-id="${id}" data-name="${name}" data-category="${category}" data-price="${price}" data-list="${list}" data-model="${model}" data-position="1" data-brand="${brand}"> <img src="https://cf-bee.statiki.pl/images/medium/8C5/${id}.webp" width="210" height="210" srcset="https://cf-bee.statiki.pl/images/medium/8C5/${id}.webp 1x" /> </a></div><h3><a class="ecommerce-datalayer name " href="/rodzynki-1-kg_p${id}.html" data-id="${id}" data-name="${name}" data-list="${list}">${name}</a></h3> <span class="p-our-price">36,99 zł</span></div>`
}
const page = (shelf: string, last: number, ...products: string[]) => `<html><body>${products.join('')}<ul class="pagination">${Array.from({ length: last }, (_, at) => `<li><a href="${shelf}/page-${at + 1}">${at + 1}</a></li>`).join('')}</ul></body></html>`
const listed = (...products: string[]) => listedBy(bee, { [`${SITE}/`]: HOME, [SITE + FOOD]: page(FOOD, 0, ...products) })

describe('the shelves of Bee.pl', () => {
  it('are those of food in its menu, 28 products a page', async () => {
    const { tiles, asked } = await listedBy(bee, {
      [`${SITE}/`]: home(link(FOOD, 'Produkty spożywcze i Delikatesy'), link(CHILDREN, 'Żywienie dziecka'), link('/11247-mama-i-dziecko', 'Mama i dziecko')),
      // A row of other products stands on the page as well.
      [SITE + FOOD]: page(FOOD, 2, product('1', 'Rodzynki 1 kg'), product('9', 'Szampon', { list: 'cat_12133' })),
      [`${SITE}${FOOD}/page-2`]: page(FOOD, 2, product('2', 'Migdały 1 kg')),
      [SITE + CHILDREN]: page(CHILDREN, 0, product('3', 'Kaszka jaglana 200 g', { list: 'cat_11247_11517', category: 'Mama i dziecko / Żywienie dziecka / Kaszki i kleiki' }))
    })
    expect(asked).toEqual(['/', FOOD, `${FOOD}/page-2`, CHILDREN].map((address) => SITE + address))
    expect(tiles.map(({ id, forChildren }) => [id, forChildren])).toEqual([['1', undefined], ['2', undefined], ['3', true]])
  })

  it('are not taken by halves', async () => {
    const read = (sites: Record<string, string>) => listedBy(bee, { [`${SITE}/`]: HOME, [SITE + FOOD]: page(FOOD, 2, product('1', 'Rodzynki 1 kg')), [`${SITE}${FOOD}/page-2`]: page(FOOD, 2, product('2', 'Migdały 1 kg')), ...sites })
    expect((await read({})).tiles).toHaveLength(2)
    await expect(read({ [`${SITE}/`]: '<html>Zaraz wracamy</html>' })).rejects.toThrow('Bee.pl lists no food')
    await expect(read({ [`${SITE}${FOOD}/page-2`]: page(FOOD, 2) })).rejects.toThrow('has no products on page 2')
    await expect(listedBy(bee, { [`${SITE}/`]: HOME, [SITE + FOOD]: page(FOOD, 2, product('1', 'Rodzynki 1 kg')) })).rejects.toThrow('404')
    // A shelf that is gone while the others are there.
    const { tiles } = await listedBy(bee, { [`${SITE}/`]: home(link(CHILDREN, 'Żywienie dziecka'), link(FOOD, 'Produkty spożywcze i Delikatesy')), [SITE + FOOD]: page(FOOD, 0, product('1', 'Rodzynki 1 kg')) })
    expect(tiles).toHaveLength(1)
  })
})

describe('what stands on them', () => {
  it('has a brand, a barcode, a path and the price of today', async () => {
    const { tiles: [tile] } = await listed(product('5320', 'Testowa &amp; Synowie Rodzynki sułtanki 1 kg Bio'))
    expect(tile).toEqual({
      id: '5320',
      name: 'Testowa & Synowie Rodzynki sułtanki Bio 1 kg',
      brand: 'Testowa & Synowie',
      url: `${SITE}/rodzynki-1-kg_p5320.html`,
      photo: 'https://cf-bee.statiki.pl/images/large/8C5/5320.webp',
      path: ['Produkty spożywcze i Delikatesy', 'Bakalie i suszone owoce', 'Rodzynki'],
      priceGr: 3699,
      barcode: '5900000000015'
    })
    expect(factsOf(tile)).toMatchObject({ name: 'Rodzynki sułtanki Bio 1 kg', brand: 'Testowa & Synowie', amount: 1000, unit: 'g', priceGr: 3699, barcode: '5900000000015' })
  })

  it('has a size also as a case of several', async () => {
    const { tiles } = await listed(product('1', 'Napój owsiany Zestaw 6 x 1 l Bio'), product('2', 'Ciastka 12 x 30 g'), product('3', 'Bio Batony 1,5 kg'))
    expect(tiles.map((tile) => [tile.name, factsOf(tile)?.amount, factsOf(tile)?.unit])).toEqual([['Napój owsiany Zestaw Bio 6 x 1 l', 6000, 'ml'], ['Ciastka 12 x 30 g', 360, 'g'], ['Bio Batony 1,5 kg', 1500, 'g']])
  })

  it('is left out when it is a supplement, but not when it is only in capsules', async () => {
    const { tiles } = await listed(product('1', 'Ashwagandha suplement diety 60 kaps.'), product('2', 'Magnez 250 g', { category: 'Suplementy diety / Minerały' }), product('3', 'Kawa w kapsułkach 10 x 5 g'))
    expect(tiles.map(({ id }) => id)).toEqual(['3'])
  })
})

describe('the page of a product of Bee.pl', () => {
  const tab = (id: string, name: string, html: string) => `<h2 class="accordion-heading "> <a id="${id}_trigger" href="#${id}" > <span>${name}</span> </a> </h2> <div class="accordion-content rte" id="${id}"> ${html} </div>`
  const productPage = (ingredients: string, values: string) => `<html><body><h1 class="pinfo-products-name"><span class="products-title-prefix">Testowa</span> <span>Rodzynki</span></h1>${tab('tab_opis', 'Opis', '<p>Składniki: tajemnica.</p>')}${tab('tab_skladniki', 'Składniki - Rodzynki 1 kg', ingredients)}${tab('tab_wartosci_odzywcze', 'Wartości odżywcze', values)}${tab('tab_ostrzezenia', 'Ostrzeżenia', '<p>Może zawierać orzechy.</p>')}</body></html>`
  const read = (html: string) => bee.page!.read(html, factsOf({ id: '5320', name: 'Rodzynki 1 kg', url: `${SITE}/rodzynki-1-kg_p5320.html`, path: [] } satisfies Tile)!)
  const LIST = '<p> rodzynki <strong>sułtanki</strong> (99,5 %), olej słonecznikowy</p>'
  const row = (text: string) => `<li> ${text}</li>`
  const ROWS = [row('tłuszcz 0,5'), row('w tym kwasy tłuszczowe nasycone 0,1'), row('węglowodany 75'), row('w tym cukry 70'), row('błonnik 4'), row('białko 3'), row('sól 0,1')].join('')

  it('has the list and the values under their headings', () => {
    expect(read(productPage(LIST, `<p> W 100 g:</p> <ul>${row('wartość energetyczna 1361 kJ / 325 kcal')}${ROWS}</ul>`))).toEqual({ ingredients: 'rodzynki sułtanki (99,5 %), olej słonecznikowy', per100: { kcal: 325, proteinG: 3, fatG: 0.5, satFatG: 0.1, carbsG: 75, sugarsG: 70, fiberG: 4, saltG: 0.1 } })
  })

  it('has the first letter of a list apart from the rest of its word now and then', () => {
    expect(read(productPage('<p>\r\n R<span data-containter="modal"><span class="wartosc">odzynki sułtanki, olej <strong>SOJOWY</strong></span></span></p>', ''))).toEqual({ ingredients: 'Rodzynki sułtanki, olej SOJOWY', per100: null })
  })

  it('has both units of the energy behind both numbers, and words that are not quite right', () => {
    const values = '<p>W 100 g/ml: Wartość energetyczna 325/1361 Kcal/Kj, Tłuszcz 0,5 g, w tym kwasy tłuszczowe nasycone 0,1 g, Weglowodany 75 g, w tym cukry 70 g, Białko 3 g, Sól 0,1 g, Błonnik 4 g</p>'
    expect(read(productPage(LIST, values))?.per100).toMatchObject({ kcal: 325, carbsG: 75, sugarsG: 70 })
  })

  it('has values without a word of how much they are of, but not those of a portion', () => {
    const table = `<ul>${row('Wartość energetyczna 1361 kJ / 325 kcal')}${ROWS}</ul>`
    expect(read(productPage(LIST, table))?.per100).toMatchObject({ kcal: 325 })
    expect(read(productPage(LIST, `<p>W porcji 30 g:</p>${table}`))?.per100).toBeNull()
  })
})
