import { describe, expect, it } from 'vitest'
import { type OfferInput, OfferInputSchema, OffersInputSchema, isOfferFor, isValidOn, kitchenName, namesakeFinder, newId, offerFinder, proteinPerZloty, unitPrice } from '../src'

describe('isOfferFor', () => {
  const pairs = (rows: [string, string][]) => rows.map(([wanted, offered]) => [wanted, offered, isOfferFor(kitchenName(wanted), offered)])
  const all = (rows: [string, string][], answer: boolean) => expect(pairs(rows)).toEqual(rows.map(([wanted, offered]) => [wanted, offered, answer]))

  it('finds the same thing in another case, number or order of detail', () => {
    all([
      ['Marchew, surowa', 'marchew'],
      ['Marchew', 'marchewka'],
      ['Jajko kurze całe, surowe', 'jajka z wolnego wybiegu'],
      ['jajka', 'Jaja klasa M'],
      ['Ogórek ze skórką, surowy', 'ogórki'],
      ['Pierś z kurczaka bez skóry, surowa', 'pierś z kurczaka'],
      ['Pierś z kurczaka bez skóry, surowa', 'filet z piersi kurczaka'],
      ['Pomidorki koktajlowe, surowe', 'pomidory koktajlowe'],
      ['Ziemniaki mączyste bez skórki, surowe', 'ziemniaki'],
      ['Pomidory krojone z puszki', 'pomidory krojone z puszki'],
      ['Fasola biała drobna (navy) z puszki, odsączona', 'fasola biała z puszki'],
      ['Mleko 2% tłuszczu', 'mleko UHT 3,2%'],
      ['Olej rzepakowy', 'olej rzepakowy'],
      ['Cukinia zielona ze skórką, surowa', 'cukinie'],
      ['papier do pieczenia', 'papier do pieczenia'],
      ['maka pszenna', 'mąka pszenna typ 500'],
      ['Kukurydza z puszki, odsączona', 'kukurydza konserwowa'],
      ['Kasza gryczana palona, sucha', 'kasza gryczana prażona']
    ], true)
  })

  it('takes any kind for a word that names a family, but not the family for one kind', () => {
    all([['ser', 'ser gouda'], ['orzechy', 'orzechy włoskie'], ['Sól kuchenna jodowana', 'sól']], true)
    all([['Ser feta', 'ser'], ['Sok z cytryny', 'sok'], ['Mąka pszenna uniwersalna', 'mąka']], false)
  })

  it('does not take one thing for another that sounds alike', () => {
    all([
      ['Masło niesolone', 'masło orzechowe'],
      ['Masło orzechowe gładkie', 'masło'],
      ['mleko', 'mleko kokosowe'],
      ['Mleko kokosowe z puszki', 'mleko'],
      ['ser', 'serek wiejski'],
      ['Serek wiejski pełnotłusty', 'ser'],
      ['Pomidor, surowy', 'pomidory z puszki'],
      ['Ogórek', 'ogórki kiszone'],
      ['Papryka czerwona, surowa', 'papryka słodka mielona'],
      ['Śmietana kwaśna', 'śmietanka 30%'],
      ['Czekolada gorzka', 'czekolada mleczna'],
      ['Pierś z kurczaka', 'kurczak'],
      ['Jajko', 'makaron jajeczny'],
      ['Ryż biały', 'ryż brązowy'],
      ['mak', 'mąka'],
      ['papier do pieczenia', 'papier toaletowy'],
      ['Natka pietruszki', 'pietruszka'],
      ['Mleko 2% tłuszczu', 'mleko zagęszczone niesłodzone'],
      ['Mleko 2% tłuszczu', 'mleko modyfikowane'],
      ['Jajko kurze całe, surowe', 'jajko czekoladowe']
    ], false)
  })

  it('finds nothing in a name without a word', () => {
    expect(isOfferFor('', 'marchew')).toBe(false)
    expect(isOfferFor('marchew', '2 x 1')).toBe(false)
  })
})

describe('namesakeFinder', () => {
  const things = ['Kraina Wędlin Kiełbasa podwawelska kg', 'Banan', 'Mleko UHT 3,2% 1 l', 'Mleko UHT 1,5% 1 l', 'Mąka pszenna typ 500 1 kg', 'Mąka pszenna typ 650 1 kg', 'Baton', 'baton'].map((name) => ({ name }))
  const find = namesakeFinder(things, ({ name }) => name)
  const named = (name: string) => find(name).map((thing) => thing.name)

  it('finds what has just the same words, in any order and without those about the pack', () => {
    expect(named('Banany na wagę')).toEqual(['Banan'])
    expect(named('Kiełbasa Podwawelska Kraina Wędlin')).toEqual(['Kraina Wędlin Kiełbasa podwawelska kg'])
    expect(named('Baton')).toEqual(['Baton', 'baton'])
  })

  it('finds nothing with a word more, a word less, another share of fat or another type of flour', () => {
    expect(named('Kiełbasa śląska Kraina Wędlin')).toEqual([])
    expect(named('Kiełbasa podwawelska')).toEqual([])
    expect(named('mleko uht 3.2%')).toEqual(['Mleko UHT 3,2% 1 l'])
    expect(named('Mleko UHT')).toEqual([])
    expect(named('Mąka Typ 650 pszenna, 1000 g')).toEqual(['Mąka pszenna typ 650 1 kg'])
    expect(named('Mąka pszenna typ 450')).toEqual([])
    expect(named('10 szt.')).toEqual([])
  })
})

describe('prices', () => {
  it('are worked out for a kilogram, a litre and a piece', () => {
    expect(unitPrice({ priceGr: 499, amount: 500, unit: 'g' })).toEqual({ gr: 998, per: 'kg' })
    expect(unitPrice({ priceGr: 299, amount: 1500, unit: 'ml' })).toEqual({ gr: 199, per: 'l' })
    expect(unitPrice({ priceGr: 1099, amount: 10, unit: 'piece' })).toEqual({ gr: 110, per: 'piece' })
  })

  it('are not guessed when something is missing', () => {
    expect(unitPrice({ priceGr: null, amount: 500, unit: 'g' })).toBeNull()
    expect(unitPrice({ priceGr: 499, amount: null, unit: null })).toBeNull()
  })
})

const offer = (product: string, extra: Partial<OfferInput> = {}): OfferInput => ({ chain: 'Sklep', name: product, product, category: null, amount: null, unit: null, priceGr: 500, regularPriceGr: null, condition: null, validFrom: '2026-12-21', validTo: '2026-12-24', ...extra })

describe('offerFinder', () => {
  it('lists what fits a name, the cheapest per kilogram first and what cannot be compared last', () => {
    const offers = [
      offer('masło', { name: 'bez ceny', priceGr: null, condition: '2 + 1 gratis' }),
      offer('masło', { name: 'bez wagi', priceGr: 300 }),
      offer('masło', { name: 'małe', priceGr: 400, amount: 100, unit: 'g' }),
      offer('masło', { name: 'duże', priceGr: 600, amount: 200, unit: 'g' }),
      offer('masło orzechowe', { priceGr: 1, amount: 1000, unit: 'g' }),
      offer('mleko')
    ]
    const find = offerFinder(offers)
    expect(find('Masło niesolone').map(({ name }) => name)).toEqual(['duże', 'małe', 'bez wagi', 'bez ceny'])
    expect(find('chleb')).toEqual([])
  })
})

describe('an offer', () => {
  it('holds on its first and its last day', () => {
    const on = (date: string) => isValidOn(offer('masło'), date)
    expect([on('2026-12-20'), on('2026-12-21'), on('2026-12-24'), on('2026-12-25')]).toEqual([false, true, true, false])
  })

  it('needs a price or a condition, a unit with an amount, and days in order', () => {
    const fits = (extra: Partial<OfferInput>) => OfferInputSchema.safeParse(offer('masło', extra)).success
    expect(fits({})).toBe(true)
    expect(fits({ priceGr: null, condition: '1 + 1' })).toBe(true)
    expect(fits({ priceGr: null })).toBe(false)
    expect(fits({ amount: 200 })).toBe(false)
    expect(fits({ priceGr: 4.99 })).toBe(false)
    expect(fits({ validFrom: '2026-12-25' })).toBe(false)
  })

  it('is sent once in a batch', () => {
    const id = newId()
    expect(OffersInputSchema.safeParse({ items: [{ id, offer: offer('a') }, { id, offer: offer('b') }] }).success).toBe(false)
    expect(OffersInputSchema.safeParse({ items: [] }).success).toBe(false)
  })
})

describe('proteinPerZloty', () => {
  it('counts the grams of protein a złoty buys', () => {
    // 250 g of cottage cheese with 11 g of protein in 100 g, for 3,49 zł: 27,5 g for 3,49 zł.
    expect(proteinPerZloty({ priceGr: 349, amount: 250, unit: 'g' }, 11)).toBeCloseTo(7.88, 2)
    // A litre of milk with 3,2 g in 100 ml, for 2,99 zł.
    expect(proteinPerZloty({ priceGr: 299, amount: 1000, unit: 'ml' }, 3.2)).toBeCloseTo(10.7, 1)
  })

  it('says nothing without a price or an amount by weight or volume', () => {
    expect(proteinPerZloty({ priceGr: null, amount: 250, unit: 'g' }, 11)).toBeNull()
    expect(proteinPerZloty({ priceGr: 349, amount: null, unit: null }, 11)).toBeNull()
    expect(proteinPerZloty({ priceGr: 349, amount: 1, unit: 'piece' }, 11)).toBeNull()
  })
})
