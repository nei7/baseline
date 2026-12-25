/** One chain read in two places: at whoever delivers from its shops, and on its own site. */
import { describe, expect, it } from 'vitest'
import { together } from '../../src/products/chains/together'
import { type Tile, takenFrom } from '../../src/products/tiles'

const tile = (id: string, name: string, more: Partial<Tile> = {}): Tile => ({ id, name, url: `https://sklep.example/${id}`, path: [], ...more })
const delivered = (id: string, name: string, more: Partial<Tile> = {}) => tile(id, name, { listedBy: 'glovo', path: ['Nabiał'], priceGr: 599, ...more })
const week = { offerFrom: '2026-12-28', offerTo: '2026-12-31' }

describe('a chain read in two places', () => {
  it('has a thing of both once, by its barcode or by its words and size, and what only one of them has as well', () => {
    const list = together(
      [delivered('1', 'Ser gouda plastry 150 g', { barcode: '5900000000015' }), delivered('2', 'Mleczna Dolina Jogurt naturalny 400 g'), delivered('3', 'Twaróg 250 g')],
      [
        tile('s1', 'Gouda w plastrach', { barcode: '5900000000015', photo: 'https://sklep.example/1.jpg', ingredients: 'mleko, sól' }),
        tile('s2', 'Jogurt naturalny', { brand: 'Mleczna Dolina', size: '400 g', barcode: '5900000000022' }),
        // As much of it, and as many words, but not the same.
        tile('s3', 'Twaróg', { size: '200 g' }),
        tile('s4', 'Kefir', { size: '400 g' })
      ]
    )
    expect(list.map(({ id }) => id)).toEqual(['1', '2', '3', 's3', 's4'])
    expect(list[0]).toMatchObject({ name: 'Ser gouda plastry 150 g', listedBy: 'glovo', priceGr: 599, photo: 'https://sklep.example/1.jpg', ingredients: 'mleko, sól' })
    expect(list[1]).toMatchObject({ barcode: '5900000000022', brand: 'Mleczna Dolina' })
  })

  it('goes by the numbers of the chain only where both have them', () => {
    const [most, rest] = [[delivered('100', 'Chrupki kukurydziane 150 g')], [tile('100', 'Chrupki (różne rodzaje, 150-120 g)')]]
    expect(together(most, rest)).toHaveLength(2)
    expect(together(most, rest, { sameNumbers: true })).toHaveLength(1)
  })

  it('does not take two makers for one, nor puts in once more what may be any of several', () => {
    const most = [delivered('1', 'Mleko 1 l', { barcode: '5900000000015' }), delivered('2', 'Mleko 1 l', { barcode: '5900000000022' })]
    expect(together(most, [tile('s1', 'Mleko 1 l', { barcode: '5900000000039' })]).map(({ id }) => id)).toEqual(['1', '2', 's1'])
    expect(together(most, [tile('s1', 'Mleko 1 l')])).toEqual(most)
  })

  it('has the offer of its site next to the price of whoever delivers', () => {
    const [one] = together([delivered('100', 'Ser gouda 150 g')], [tile('100', 'Ser gouda', { size: '150 g', priceGr: 399, ...week })], { sameNumbers: true })
    expect(takenFrom(one!, '2026-12-25')).toMatchObject({ facts: { listedBy: 'glovo', priceGr: 599 }, offer: { priceGr: 399, from: '2026-12-28', to: '2026-12-31', onOffer: true } })
    // For more of it, or for no less, it is no offer on this one.
    for (const other of [tile('100', 'Ser gouda', { size: '300 g', priceGr: 399, ...week }), tile('100', 'Ser gouda', { size: '150 g', priceGr: 649, ...week })]) {
      expect(takenFrom(together([delivered('100', 'Ser gouda 150 g')], [other], { sameNumbers: true })[0]!, '2026-12-25')).toMatchObject({ facts: { priceGr: 599 }, offer: null })
    }
  })
})
