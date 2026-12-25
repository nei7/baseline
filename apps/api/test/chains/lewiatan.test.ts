/** The own site of Lewiatan, in the shape it had on 2026-12-25. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { bothOfLewiatan, lewiatanOwn } from '../../src/products/chains/lewiatan'
import type { Tile } from '../../src/products/tiles'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://lewiatan.pl'
const link = (address: string, name: string, title = '') => `<li> <a href="/produkty/${address}" class=""${title && ` title="${title}" `}> ${name} </a></li>`
const MENU = `<aside><nav class="nav-side nav-side--products"><ul>${link('Dobre%20Pole%21', 'Dobre Pole!')}${link('marka/13', 'Ład')}
  ${link('chemia-gospodarcza', 'Chemia gospodarcza', 'Chemia gospodarcza')}${link('nabial', 'Nabiał', 'Nabiał')}${link('inne', 'Dodatkowo w&nbsp;ofercie', 'Dodatkowo w ofercie')}</ul></nav></aside>`

const thing = (id: number, name: string, size: string) => `<div class="product-list-item "><div class="product-list-item-image" data-image="/sites/default/files/${id}.jpg?itok=a"></div><h3 class="product-list-item-title"> ${name} <span class="product-list-item-param"> ${size} </span></h3>
  <a href="/produkty/nabial/rzecz-${id}" class="button"> <span>Zobacz</span> </a><a data-basket-add="${name}" data-basket-id="${id}"> Dodaj do listy zakupów </a></div>`
const list = (things: string[], more = '') => `${MENU}<div class="product-list">${things.join('')}</div>${more}`
const at = (shelf: string, page = 0) => `${SITE}/produkty/${shelf}?items_per_page=72&page=${page}`

const listed = (sites: Record<string, string>) => listedBy({ chain: 'Lewiatan', hosts: ['lewiatan.pl'], photos: [], list: lewiatanOwn }, { [`${SITE}/produkty`]: MENU, ...sites })

describe('the own site of Lewiatan', () => {
  it('has things of its brands, without a price', async () => {
    const { tiles, asked } = await listed({
      [at('nabial')]: list([thing(1, 'Mleko UHT 3,2% Dobre Pole!', '1 l'), thing(2, 'Masło ekstra 82%', '200 g')], '<a href="?items_per_page=72&amp;page=1">2</a>'),
      [at('nabial', 1)]: list([thing(3, 'Kefir WIOSKA', '400 g')]),
      [at('inne')]: list([thing(4, 'Klej Super Glue', '2 g'), thing(5, 'Wafelki składane Lewiatan', '20 szt.')])
    })
    expect(asked).toEqual([`${SITE}/produkty`, at('nabial'), at('nabial', 1), at('inne')])
    expect(tiles[0]).toEqual({
      id: 'lewiatan-1', name: 'Mleko UHT 3,2% Dobre Pole!', brand: 'Dobre Pole!', url: `${SITE}/produkty/nabial/rzecz-1`, photo: `${SITE}/sites/default/files/1.jpg?itok=a`, path: ['Nabiał'], size: '1 l'
    })
    // "Wafelki składane" has the letters of "Ład" in it, and a word in capitals may be the brand of somebody else.
    expect(tiles.map(({ id, brand }) => [id, brand])).toEqual([['lewiatan-1', 'Dobre Pole!'], ['lewiatan-2', 'Lewiatan'], ['lewiatan-3', null], ['lewiatan-5', 'Lewiatan']])
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Mleko UHT 3,2%', brand: 'Dobre Pole!', amount: 1000, unit: 'ml', priceGr: null })
  })

  it('is one with what Wolt calls Lewiatan, whatever its brand', () => {
    const tile = (id: string, name: string, size: string, brand: string | null = 'Lewiatan'): Tile => ({ id, name, size, brand, url: '', path: ['Spiżarnia'] })
    const own = [tile('lewiatan-1', 'Kwasek cytrynowy Ale Dobre!', '20 g', 'Ale Dobre!'), tile('lewiatan-2', 'Ice tea brzoskwinia', '1,5 l'), tile('lewiatan-3', 'Czosnek granulowany', '20 g'), tile('lewiatan-4', 'Makaron rurka Ale Dobre!', '400 g', 'Ale Dobre!')]
    const delivered = [tile('a1', 'Lewiatan Kwasek Cytrynowy Ale Dobre, 20 g', '20 g'), tile('a2', 'Lewiatan Napój Ice Tea Brzoskwinia 1.5 l', '1.5 l'), tile('a3', 'Lewiatan czosnek granulowany 15 g', '15 g'), tile('a4', 'Lubella Makaron rurka 400 g', '400 g', 'Lubella')]
    // Another size is another thing, and so is what somebody else makes.
    expect(bothOfLewiatan(delivered, own).map(({ id }) => id)).toEqual(['a1', 'a2', 'a3', 'a4', 'lewiatan-3', 'lewiatan-4'])
  })

  it('ends the reading when a page of it does not come, or has no food', async () => {
    await expect(listed({ [at('nabial')]: list([thing(1, 'Kefir', '400 g')], '<a href="?items_per_page=72&amp;page=1">2</a>') })).rejects.toThrow('404')
    await expect(listed({ [at('nabial')]: '<h1>Przerwa techniczna</h1>' })).rejects.toThrow('has nothing on it')
    await expect(listed({})).rejects.toThrow('has no food')
  })
})
