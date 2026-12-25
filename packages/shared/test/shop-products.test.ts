import { describe, expect, it } from 'vitest'
import { type ListedProduct, type OfferAbout, type ProductLike, kindOf, listName, sameSize, shelf, withoutDoubles } from '../src'

const product = (name: string, extra: Partial<ProductLike> = {}): ProductLike => ({ chain: 'Biedronka', name, brand: null, url: `https://shop.test/${name}`, foodId: null, amount: null, unit: null, loose: false, ...extra })
const offer = (name: string, extra: Partial<OfferAbout> = {}): OfferAbout => ({ chain: 'Biedronka', name, leafletUrl: null, matched: null, amount: null, unit: null, ...extra })

const named = (products: ProductLike[], offers: OfferAbout[]) => shelf(products, offers).map((on) => [on.offer?.name ?? null, on.product?.name ?? null])

describe('shelf', () => {
  it('puts an offer and the product it is about together, and leaves the others as they are', () => {
    const products = [product('Masło ekstra 200 g', { brand: 'Mlekovita' }), product('Chleb żytni'), product('Banan')]
    const offers = [offer('Masło Mlekovita ekstra'), offer('Pomarańcze')]
    expect(named(products, offers)).toEqual([
      ['Masło Mlekovita ekstra', 'Masło ekstra 200 g'],
      ['Pomarańcze', null],
      [null, 'Chleb żytni'],
      [null, 'Banan']
    ])
  })

  it('goes by the page an offer was read from, then by the food somebody said it is', () => {
    const milk = product('Mleko UHT 3,2%', { foodId: 'milk', amount: 1000, unit: 'ml' })
    const cocoa = product('Kakao', { url: 'https://shop.test/cocoa' })
    expect(named([milk, cocoa], [offer('Cokolwiek innego', { leafletUrl: 'https://shop.test/cocoa' })])).toEqual([['Cokolwiek innego', 'Kakao'], [null, 'Mleko UHT 3,2%']])
    // Saved by the person it has no address of its own any more, but it is still about that product.
    expect(named([milk, cocoa], [offer('Cokolwiek innego', { productUrl: 'https://shop.test/cocoa' })])).toEqual([['Cokolwiek innego', 'Kakao'], [null, 'Mleko UHT 3,2%']])
    // Unless they have made it an offer of another shop.
    expect(named([milk, cocoa], [offer('Cokolwiek innego', { productUrl: 'https://shop.test/cocoa', chain: 'Lidl' })])).toEqual([['Cokolwiek innego', null], [null, 'Mleko UHT 3,2%'], [null, 'Kakao']])
    expect(named([milk, cocoa], [offer('Napój mleczny', { matched: { foodId: 'milk' } })])).toEqual([['Napój mleczny', 'Mleko UHT 3,2%'], [null, 'Kakao']])
    // The food is right, the pack is not: it is not this product that is cheaper.
    expect(named([milk], [offer('Napój mleczny', { matched: { foodId: 'milk' }, amount: 500, unit: 'ml' })])).toEqual([['Napój mleczny', null], [null, 'Mleko UHT 3,2%']])
  })

  it('knows an offer of one shop of a chain for one of the chain', () => {
    const butter = product('Masło ekstra', { chain: 'Carrefour', foodId: 'butter' })
    for (const more of [{}, { name: 'Cokolwiek', leafletUrl: butter.url }, { name: 'Cokolwiek', matched: { foodId: 'butter' } }]) {
      expect(shelf([butter], [offer('Masło ekstra', { chain: 'Carrefour Express', ...more })])).toMatchObject([{ product: butter }])
    }
    const seen = [offer('Ser gouda', { chain: 'Carrefour Express' }), offer('Ser gouda', { chain: 'Carrefour' })]
    expect(shelf([], seen).map(({ more }) => more.length)).toEqual([1])
  })

  it('does not mix shops, sizes or things that only sound alike', () => {
    const cola = product('Cola', { amount: 330, unit: 'ml' })
    expect(named([cola], [offer('Cola', { chain: 'Lidl' })])).toEqual([['Cola', null], [null, 'Cola']])
    expect(named([cola], [offer('Cola', { amount: 1000, unit: 'ml' })])).toEqual([['Cola', null], [null, 'Cola']])
    expect(named([cola], [offer('Cola Zero', { amount: 330, unit: 'ml' })])).toEqual([['Cola Zero', null], [null, 'Cola']])
  })

  it('takes of two sizes the one on offer, and shows a product with two offers once, with both', () => {
    const small = product('Cola', { url: 'small', amount: 330, unit: 'ml' })
    const large = product('Cola', { url: 'large', amount: 1000, unit: 'ml' })
    const found = shelf([small, large], [offer('Cola', { amount: 1000, unit: 'ml' }), offer('cola', { amount: 1000, unit: 'ml' })])
    expect(found.map((on) => [on.product?.url, on.offer?.name ?? null, on.more.map(({ name }) => name)])).toEqual([['large', 'Cola', ['cola']], ['small', null, []]])
  })

  it('puts together offers without a product only of one chain, with the same words and size, the first in front', () => {
    type Priced = OfferAbout & { priceGr: number }
    const carp = (priceGr: number, extra: Partial<OfferAbout> = {}): Priced => ({ ...offer('Płat z karpia Marinero', { amount: 1000, unit: 'g' }), priceGr, ...extra })
    const offers = [carp(249), carp(179, { name: 'Marinero płat z karpia' }), carp(199, { amount: 500 }), carp(189, { chain: 'Lidl' }), carp(169, { name: 'Płat z łososia Marinero' }), carp(159, { name: 'Płat z karpia Marinero 2 sztuki' })]
    const found = shelf<ProductLike, Priced>([], offers, (a, b) => a.priceGr - b.priceGr)
    expect(found.map((on) => [on.offer?.chain, on.offer?.priceGr, on.more.map(({ priceGr }) => priceGr)])).toEqual([
      ['Biedronka', 179, [249]],
      ['Biedronka', 199, []],
      ['Lidl', 189, []],
      ['Biedronka', 169, []],
      ['Biedronka', 159, []]
    ])
    // Without an order they stand as they came.
    expect(shelf([], offers.slice(0, 2)).map((on) => [on.offer?.name, on.more.map(({ name }) => name)])).toEqual([['Płat z karpia Marinero', ['Marinero płat z karpia']]])
  })

  it('puts the same thing on offer in two weeks on one card', () => {
    type Weekly = OfferAbout & { priceGr: number, validTo: string }
    const yoghurt = (priceGr: number, validTo: string, name = 'Jogurt naturalny Pilos 400 g'): Weekly => ({ ...offer(name, { amount: 400, unit: 'g' }), priceGr, validTo })
    const offers = [yoghurt(299, '2026-12-13'), yoghurt(249, '2026-12-20', 'Pilos jogurty naturalne 400 g')]
    const found = shelf<ProductLike, Weekly>([], offers, (a, b) => b.validTo.localeCompare(a.validTo))
    expect(found.map((on) => [on.offer?.priceGr, on.more.map(({ priceGr }) => priceGr)])).toEqual([[249, [299]]])
  })
})

describe('kindOf', () => {
  const kind = (name: string, extra: Partial<OfferAbout> = {}) => kindOf(offer(name, { amount: 1000, unit: 'g', ...extra }))

  it('does not mind the order of the words or their endings', () => {
    expect(kind('Marinero płaty z karpia')).toBe(kind('Płat z karpia Marinero'))
    expect(kind('Jogurty naturalne Pilos')).toBe(kind('Pilos jogurt naturalny'))
  })

  it('tells apart other numbers in the name, another size and another chain', () => {
    const carp = kind('Płat z karpia Marinero')
    expect(kind('Płat z karpia Marinero 2 sztuki')).not.toBe(carp)
    expect(kind('Napój Cola 0,5 l')).not.toBe(kind('Napój Cola 1,5 l'))
    expect(kind('Płat z karpia Marinero', { amount: 500 })).not.toBe(carp)
    expect(kind('Płat z karpia Marinero', { amount: 1000, unit: 'ml' })).not.toBe(carp)
    expect(kind('Płat z karpia Marinero', { chain: 'Lidl' })).not.toBe(carp)
  })
})

describe('sameSize', () => {
  it('compares only what is known, and never what is weighed', () => {
    const pack = { amount: 200, unit: 'g' as const, loose: false }
    expect(sameSize({ amount: 200, unit: 'g' }, pack)).toBe(true)
    expect(sameSize({ amount: 200, unit: 'ml' }, pack)).toBe(false)
    expect(sameSize({ amount: 250, unit: 'g' }, pack)).toBe(false)
    expect(sameSize({ amount: null, unit: null }, pack)).toBe(true)
    expect(sameSize({ amount: 1000, unit: 'g' }, { ...pack, loose: true })).toBe(true)
  })
})

describe('withoutDoubles', () => {
  const values = (kcal: number, fiberG: number | null = null) => ({ kcal, proteinG: 3, fatG: 2, carbsG: 4, fiberG, sugarsG: null, satFatG: null, saltG: null })
  const listed = (id: string, name: string, extra: Partial<ListedProduct> = {}): ListedProduct => ({
    ...product(name, { url: `https://shop.test/${id}`, amount: 200, unit: 'g' }), id, barcode: null, priceGr: null, hasPicture: true, per100: null, per100From: null, ingredients: null, ingredientsFrom: null, ...extra
  })
  const label = (ingredients: string) => ({ ingredients, ingredientsFrom: 'label' as const })
  it('of two shops of one chain are once, whatever each asks for them, by the barcode or the very same words and size', () => {
    const [here, there] = [{ shop: 'Warszawa, Bielany', priceGr: 499 }, { shop: 'Warszawa, Ursynów', priceGr: 529 }]
    expect(once([listed('1', 'Ser gouda', { ...here, barcode: '1' }), listed('2', 'Gouda ser żółty', { ...there, barcode: '1' })])).toEqual([['1', '2']])
    expect(once([listed('1', 'Ser gouda', here), listed('2', 'Ser gouda', there)])).toEqual([['1', '2']])
    // In one shop two prices are two things.
    expect(once([listed('1', 'Ser gouda', here), listed('2', 'Ser gouda', { ...there, shop: here.shop })])).toHaveLength(2)
    expect(once([listed('1', 'Ser gouda', { ...here, barcode: '1' }), listed('2', 'Ser gouda', { ...there, barcode: '2' })])).toHaveLength(2)
  })

  /** What is left, with what it stands for. */
  const once = (products: ListedProduct[], samePhoto = false) => withoutDoubles(products, () => samePhoto).map(({ id, sameAs }) => [id, ...sameAs.map((twin) => twin.id)])

  it('leaves of a product listed twice the one that says more, whatever comes first', () => {
    const found = listed('1', 'Kefir Robico 200g', { brand: 'Robico', per100: values(47), per100From: 'same', ...label('mleko, kultury bakterii (2,7 %)') })
    const said = listed('2', 'Kefir 200 g', { brand: 'Robico', per100: values(43), per100From: 'label', ...label('Mleko, kultury bakterii (2.7%).') })
    const bread = listed('3', 'Chleb')
    expect(once([found, bread, said])).toEqual([['3'], ['2', '1']])
    expect(once([said, bread, found])).toEqual([['2', '1'], ['3']])
    // Of two that say as much, it is the same one every time.
    const [one, other] = [listed('4', 'Rzodkiewka', { per100: values(16), per100From: 'table' }), listed('5', 'Rzodkiewka', { per100: values(16), per100From: 'table' })]
    expect([once([one, other]), once([other, one])]).toEqual([[['4', '5']], [['4', '5']]])
    expect(once([{ ...one, hasPicture: false }, other])).toEqual([['5', '4']])
  })

  it('needs a proof: the ingredients, the barcode, the photograph, or that it is the same whoever sells it', () => {
    // Two flavours of one dessert: the shop names them the same, and only their photographs differ.
    const estimate = { per100: values(113), per100From: 'alike' as const }
    const [one, other] = [listed('1', 'Deser z ryżem i sosem', estimate), listed('2', 'Deser z ryżem i sosem', estimate)]
    expect(once([one, other])).toEqual([['1'], ['2']])
    expect(once([one, other], true)).toEqual([['1', '2']])
    const both = (extra: Partial<ListedProduct>) => once([{ ...one, ...extra }, { ...other, ...extra }])
    expect(both(label('mleko, ryż'))).toEqual([['1', '2']])
    expect(both({ barcode: '5900000000015' })).toEqual([['1', '2']])
    expect(both({ per100From: 'table' })).toEqual([['1', '2']])
    // Found by the name, which they have in common anyway.
    expect(both({ per100From: 'same', ingredients: 'mleko, ryż', ingredientsFrom: 'same' })).toEqual([['1'], ['2']])
  })

  it('takes a page of Dino that only shows a product for the product of the same name with a price', () => {
    const dino = (id: string, name: string, extra: Partial<ListedProduct> = {}) => listed(id, name, { chain: 'Dino', ...extra })
    const [shown, sold] = [dino('1', 'Jogurt Łąka 200g'), dino('2', 'Jogurt Łąka 200g', { priceGr: 99, barcode: '5900000000015', hasPicture: false })]
    expect(once([shown, sold])).toEqual([['2', '1']])
    // What is weighed has no size on a page without a price.
    const weighed = dino('3', 'Ananas', { priceGr: 699, amount: 1000, loose: true })
    expect(once([dino('4', 'Ananas', { amount: null, unit: null }), weighed])).toEqual([['3', '4']])
    // Two that are only shown, and what stood for one of them before goes along.
    expect(once([dino('6', 'Kisiel 40g'), dino('5', 'Kisiel 40g')])).toEqual([['5', '6']])
    expect(once([shown, dino('7', 'Jogurt Łąka 200g'), sold], true)).toEqual([['2', '1', '7']])
    // Another size, another word, another barcode, or another shop.
    expect(once([dino('1', 'Jogurt Łąka 400g', { amount: 400 }), sold])).toHaveLength(2)
    expect(once([dino('1', 'Jogurt Łąka bez laktozy 200g'), sold])).toHaveLength(2)
    expect(once([dino('1', 'Jogurt Łąka 200g', { barcode: '5900000000022' }), sold])).toHaveLength(2)
    expect(once([listed('1', 'Jogurt Łąka 200g'), listed('2', 'Jogurt Łąka 200g', { priceGr: 99 })])).toHaveLength(2)
  })

  it('keeps both where they contradict each other, even with one photograph', () => {
    const [one, other] = [listed('1', 'Mus jabłko banan', label('jabłka, banany')), listed('2', 'Mus banan jabłko', label('jabłka, banany'))]
    const apart = (a: Partial<ListedProduct>, b: Partial<ListedProduct>) => once([{ ...one, ...a }, { ...other, ...b }], true).length === 2
    expect(apart({}, {})).toBe(false)
    expect(apart({}, label('banany, jabłka'))).toBe(true)
    expect(apart({ per100: values(53), per100From: 'label' }, { per100: values(82), per100From: 'label' })).toBe(true)
    expect(apart({ barcode: '5900000000015' }, { barcode: '5900000000022' })).toBe(true)
    // Either left out would take a price away.
    expect(apart({ priceGr: 299 }, { priceGr: 349 })).toBe(true)
    expect(apart({ priceGr: 299 }, {})).toBe(true)
    // What only one of them says contradicts nothing.
    expect(apart({ per100: values(53, 1), per100From: 'label' }, { per100: values(53), per100From: 'label', barcode: '5900000000022' })).toBe(false)
    expect(apart({ per100: values(53), per100From: 'label' }, { per100: values(82), per100From: 'same' })).toBe(false)
  })

  it('tells apart by every word and number, by the size and by the chain', () => {
    const apart = (a: string, b: string, extra: Partial<ListedProduct> = {}) => once([listed('1', a, label('mleko')), listed('2', b, { ...label('mleko'), ...extra })], true).length === 2
    expect(apart('Śmietanka 30 % 200 ml', '200ml Śmietanka 30%')).toBe(false)
    expect(apart('Jaja wolny wybieg M', 'Jaja wolny wybieg L')).toBe(true)
    expect(apart('Śmietanka 30%', 'Śmietanka UHT 30%')).toBe(true)
    expect(apart('Pomidory krojone', 'BIO Pomidory krojone')).toBe(true)
    expect(apart('Mleko dla dzieci 4', 'Mleko dla dzieci 5')).toBe(true)
    expect(apart('Camembert', 'Camembert', { amount: 170 })).toBe(true)
    expect(apart('Camembert', 'Camembert', { unit: 'ml' })).toBe(true)
    expect(apart('Camembert', 'Camembert', { chain: 'Lidl' })).toBe(true)
    // Bread rolls of a shop that does not say how much they weigh.
    expect(once([listed('1', 'Bułka', { ...label('mąka'), amount: null }), listed('2', 'Bułka', { ...label('mąka'), amount: null })], true)).toEqual([['1'], ['2']])
  })

  it('leaves an offer about the one left out with the one that stays, whatever the offer calls it', () => {
    const [kept, other] = [listed('1', 'Kefir 200 g', { brand: 'Robico', ...label('mleko') }), listed('2', 'Kefir Robico 200 g', { brand: 'Robico', foodId: 'kefir', ...label('mleko') })]
    const products = withoutDoubles([other, kept], () => false)
    expect(products).toMatchObject([{ id: '1', sameAs: [{ id: '2', name: 'Kefir Robico 200 g', brand: 'Robico', url: other.url, foodId: 'kefir' }] }])
    const about = [offer('Napój mleczny', { productUrl: other.url }), offer('Coś z mleka', { matched: { foodId: 'kefir' }, amount: 200, unit: 'g' }), offer('Kefir Robico', { amount: 200, unit: 'g' })]
    expect(shelf(products, about).map((on) => [on.product?.id, 1 + on.more.length])).toEqual([['1', 3]])
  })
})

describe('listName', () => {
  it('puts the brand in brackets', () => {
    expect(listName({ name: 'Masło ekstra', brand: 'Pilos' })).toBe('Masło ekstra (Pilos)')
    expect(listName({ name: 'Banan', brand: null })).toBe('Banan')
    // The list takes 120 characters.
    expect(listName({ name: 'a'.repeat(118), brand: 'Pilos' })).toBe('a'.repeat(118))
    expect(listName({ name: 'a'.repeat(130), brand: null })).toHaveLength(120)
  })
})
