/** The site of Netto, in the shape it had on 2026-12-25. What is on it is made up. */
import { describe, expect, it } from 'vitest'
import { netto } from '../../src/products/chains/netto'
import { factsOf, readFrom, refusal } from '../setup/discount-shops'

const SITE = 'https://netto.pl'
const map = (...pages: string[]) => `<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>${SITE}</loc></url>${pages.map((name) => `<url>\n<loc>${SITE}/${name}/</loc>\n</url>`).join('')}</urlset>`
const brandsPage = (...pages: string[]) => `<!DOCTYPE html><html><body>${pages.map((name) => `<a class="block" href="/${name}/" title="${name}"></a>`).join('')}<a href="https://sklep.example/"></a></body></html>`

const photo = (file: string) => `https://media.umbraco.io/salling-group/ab12cd34/${file}`
interface Card {
  /** On the photograph. */
  badge?: string
  name: string
  words?: string
  file?: string
  price?: [zloty: number, grosze: string]
}
const card = ({ badge, name, words, file = 'zdjecie.png', price }: Card, at: number) => `<div class="rounded-2xl" aria-label="product-${at}"><div><div>${badge ? `<span class="px-2">${badge}</span>` : ''}</div><img alt="" src="${photo(file)}?format=webp&amp;width=170&amp;height=170"/></div><div><h4 class="mb-1">${name}</h4>${words === undefined ? '' : `<p class="leading-3">${words}</p>`}</div>${price ? `<div><span>1̶5̶,̶9̶9̶</span><h3>${price[0]}<!-- -->.<span>${price[1]}</span></h3><span>31% TANIEJ</span></div>` : '<div><p>Tylko w <span>Netto</span></p></div>'}</div>`
const group = (heading: string, cards: Card[], days = '01-01-2026<!-- --> <!-- -->do <!-- -->31-12-2026') => `<section><section><h1>${heading}</h1><span><span>Oferty od: </span>${days}</span></section><section>${cards.map(card).join('')}</section></section>`
const page = (title: string, ...groups: string[]) => `<!DOCTYPE html><html><head><meta property="og:title" content="${title}"/></head><body><article><p>Nowa marka</p></article>${groups.join('')}</body></html>`

const read = async (html: string) => (await readFrom(netto, { [`${SITE}/sitemap.xml`]: map('zielony-las'), [`${SITE}/marki-wlasne/`]: brandsPage(), [`${SITE}/zielony-las/`]: html })).tiles
const TOFU = { badge: '200 g', name: 'Tofu testowe', words: '- soja bez GMO\n- wysoka zawartość białka', file: '5900000000015_1.png' }

describe('the site of Netto', () => {
  it('has a page for each of its brands, named by its map or by the page of brands', async () => {
    const { tiles, asked } = await readFrom(netto, {
      [`${SITE}/sitemap.xml`]: map('zielony-las', 'otwarcie-sklepu-testowo', 'przepisy/zupa', 'kariera'),
      [`${SITE}/marki-wlasne/`]: brandsPage('zielony-las', 'stary-mlyn'),
      [`${SITE}/zielony-las/`]: page('Zielony Las', group('Tofu', [TOFU])),
      [`${SITE}/stary-mlyn/`]: page('Stary Młyn', group('Mąki', [{ name: 'MĄKA PSZENNA 500 g' }]))
    })
    // Openings of shops and what lies deeper are not asked for, and that of a page which is gone is no harm.
    expect(asked).toEqual(['sitemap.xml', 'marki-wlasne/', 'zielony-las/', 'kariera/', 'stary-mlyn/'].map((name) => `${SITE}/${name}`))
    expect(tiles).toEqual([
      { id: 'zielony-las-tofu-testowe-200-g', name: 'Tofu testowe', size: '200 g', brand: 'Zielony Las', url: `${SITE}/zielony-las/`, photo: `${photo('5900000000015_1.png')}?width=480&format=webp`, path: ['Tofu'], barcode: '5900000000015' },
      { id: 'stary-mlyn-maka-pszenna-500-g', name: 'Mąka pszenna', size: '500 g', brand: 'Stary Młyn', url: `${SITE}/stary-mlyn/`, photo: `${photo('zdjecie.png')}?width=480&format=webp`, path: ['Mąki'], barcode: null }
    ])
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Tofu testowe', brand: 'Zielony Las', amount: 200, unit: 'g', priceGr: null, barcode: '5900000000015' })
  })

  it('says how much is in a pack on the photograph, in the name or in the lines below', async () => {
    const tiles = await read(page('Zielony Las', group('Różne', [
      { name: 'Smoothie 300 ml', words: '- jabłko, banan' },
      { name: 'Szynka', words: '- 22 g białka na 100 g produktu\n- opakowanie 120 g' },
      { name: 'Jaja', words: 'rozmiar M\nŚwieże / A / 10 sztuk' },
      { badge: '125 g/250 g', name: 'Borówka' },
      { name: 'Bazylia', words: 'w doniczce' }
    ])))
    expect(tiles.map(({ name, size }) => [name, size])).toEqual([['Smoothie', '300 ml'], ['Szynka', '120 g'], ['Jaja rozmiar M', '10 sztuk'], ['Borówka (różne opakowania, 125 g/250 g)', null], ['Bazylia', null]])
    expect(tiles.map((tile) => factsOf(tile)?.amount)).toEqual([300, 120, 10, null, null])
  })

  it('has several things under one name, and one photograph for two', async () => {
    const tiles = await read(page('Zielony Las', group('Smoothie', [{ ...TOFU, name: 'Smoothie', words: '- jabłko, banan' }, { ...TOFU, name: 'Smoothie', words: '- gruszka, jarmuż' }])))
    expect(tiles.map(({ id, name, barcode }) => [id, name, barcode])).toEqual([['zielony-las-smoothie-jablko-banan-200-g', 'Smoothie jabłko, banan', null], ['zielony-las-smoothie-gruszka-jarmuz-200-g', 'Smoothie gruszka, jarmuż', null]])
  })

  it('has offers of a month, of any brand, with their days', async () => {
    const tiles = await read(page('Gazetka Netto', group('HITY MIESIĄCA', [
      { name: 'Ręczniki Testowe', words: '&gt; ręcznik papierowy (1 rolka)', price: [10, '99'] },
      { badge: '6 rolek', name: 'Produkty Testowe', price: [10, '99'] },
      { badge: '1,3 kg', name: 'Miód Testowy', words: '&gt; wielokwiatowy nektarowy\n\n16,15/1 kg', price: [20, '99'] }
    ], '28-11-2026<!-- --> <!-- -->do <!-- -->31-12-2026')))
    expect(tiles).toHaveLength(1)
    expect(tiles[0]).toMatchObject({ name: 'Miód Testowy wielokwiatowy nektarowy', brand: null, path: [], size: '1,3 kg', priceGr: 2099, offerFrom: '2026-11-28', offerTo: '2026-12-31' })
    // The crossed-out price is the lowest of 30 days, and not what the honey costs without the offer.
    expect(tiles[0]).not.toHaveProperty('regularPriceGr')
    expect(factsOf(tiles[0])).toMatchObject({ priceGr: 2099, priceTo: '2026-12-31', amount: 1300 })
  })

  it('leaves out what is no food', async () => {
    const tiles = await read(page('Maluszek', group('Dla dzieci', [{ badge: '60 szt', name: 'Chusteczki nawilżane' }, { badge: '30 szt', name: 'Pieluchy' }, { badge: '100 g', name: 'Mus jabłkowy' }])))
    expect(tiles.map(({ name }) => name)).toEqual(['Mus jabłkowy'])
  })

  const row = (...cells: string[]) => `<tr>${cells.map((text) => `<td${cells.length === 1 ? ' colSpan="2"' : ''}><span>${text}</span></td>`).join('')}</tr>`
  const withBakery = (...rows: string[]) => ({ [`${SITE}/sitemap.xml`]: map('zielony-las', 'prosto-z-pieca'), [`${SITE}/marki-wlasne/`]: brandsPage(), [`${SITE}/zielony-las/`]: page('Zielony Las', group('Tofu', [TOFU])), [`${SITE}/prosto-z-pieca/`]: `<!DOCTYPE html><html><body><table><tbody>${rows.join('')}</tbody></table></body></html>` })

  it('lists all that is baked in the shops', async () => {
    const { tiles } = await readFrom(netto, withBakery(row('🍞 KLASYCZNE'), row('1. Chleb testowy', '500 g'), row('<img src="/chleb.jpeg" alt=""/>'), row('DONUTY I PĄCZKI'), row('2. Pączek testowy', '75 g')))
    expect(tiles.slice(1)).toEqual([
      { id: 'prosto-z-pieca-chleb-testowy-500-g', name: 'Chleb testowy', url: `${SITE}/prosto-z-pieca/`, path: ['Prosto z pieca', 'KLASYCZNE'], size: '500 g' },
      { id: 'prosto-z-pieca-paczek-testowy-75-g', name: 'Pączek testowy', url: `${SITE}/prosto-z-pieca/`, path: ['Prosto z pieca', 'DONUTY I PĄCZKI'], size: '75 g' }
    ])
  })

  it('has been read in vain when a page is refused, the list of what is baked has a gap, or no brand shows anything', async () => {
    await expect(readFrom(netto, { ...withBakery(row('1. Chleb testowy', '500 g')), [`${SITE}/zielony-las/`]: refusal })).rejects.toThrow('403')
    await expect(readFrom(netto, withBakery(row('1. Chleb testowy', '500 g'), row('3. Pączek testowy', '75 g')))).rejects.toThrow('out of step')
    await expect(readFrom(netto, withBakery(row('Wkrótce')))).rejects.toThrow('does not list')
    await expect(read(page('Zielony Las'))).rejects.toThrow('nothing of its brands')
  })
})
