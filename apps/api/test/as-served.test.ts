import type { OfferUnit } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { isAsServed } from '../src/nutrition/as-served'
import { workedOut } from '../src/products/known'

/** With so much in 100 g besides water. */
const values = (solid: number) => ({ kcal: solid * 4, proteinG: 0, fatG: 0, satFatG: null, carbsG: solid, sugarsG: null, fiberG: null, saltG: 0 })
const served = (name: string, amount: number | null, unit: OfferUnit | null, ingredients: string | null, solid: number) => isAsServed({ name, amount, unit, ingredients }, values(solid))

describe('the values of what comes out of a packet', () => {
  it('are known by the water in them, where the list says that there is none', () => {
    expect(served('Budyń waniliowy', 40, 'g', 'skrobia ziemniaczana, aromat', 12)).toBe(true)
    expect(served('Budyń waniliowy', 40, 'g', 'skrobia ziemniaczana, aromat', 88)).toBe(false)
    expect(served('Sos pieczeniowy ciemny', 30, 'g', 'Mąka PSZENNA, sól, cebula w proszku', 9)).toBe(true)
    expect(served('Budyń truskawkowy', 40, 'g', 'Bio skrobia kukurydziana, bio suszone truskawki', 18)).toBe(true)
    expect(served('Kakao z mlekiem', 150, 'g', 'mleko odtłuszczone w proszku, kakao', 14)).toBe(true)
    expect(served('Budyń gotowy', 150, 'g', 'mleko, cukier, skrobia', 22)).toBe(false)
    expect(served('Ogórki kiszone', 500, 'g', 'ogórki, woda, sól', 4)).toBe(false)
    expect(served('Sałata lodowa', null, null, null, 3)).toBe(false)
  })

  it('stand on a sachet of soup and on a cup of noodles, whatever is first on the list', () => {
    expect(served('Zupa jarzynowa', 45, 'g', 'warzywa suszone, sól, woda', 6)).toBe(true)
    expect(served('Pikantna wołowina', 70, 'g', 'Smażone kluski (mąka pszenna, woda), przyprawy', 13)).toBe(true)
    expect(served('Zupa jarzynowa', 400, 'g', 'woda, warzywa', 6)).toBe(false)
    expect(served('Zupa jarzynowa', 45, 'g', 'warzywa suszone, sól', 80)).toBe(false)
    expect(served('Kisiel wiśniowy', 30, 'g', null, 14)).toBe(true)
    expect(served('Budyń waniliowy', 125, 'g', null, 22)).toBe(false)
  })

  it('stand on stock that is dissolved, not on stock that is ready', () => {
    expect(served('Bulion warzywny', 60, 'g', 'sól, tłuszcz palmowy, woda', 0.6)).toBe(true)
    expect(served('Rosół drobiowy', 500, 'g', 'woda, kurczak', 3)).toBe(false)
  })

  it('stand on powdered milk for babies, not on that in a bottle', () => {
    expect(served('Mleko następne Test 2', 800, 'g', 'mleko odtłuszczone, laktoza, woda', 13)).toBe(true)
    expect(served('Mleko następne Test 2', 200, 'ml', 'woda, mleko odtłuszczone', 13)).toBe(false)
  })

  it('stand on tea and coffee, not on what is drunk as it is', () => {
    expect(served('Herbata czarna Test', 50, 'g', null, 0.2)).toBe(true)
    expect(served('Kawa ziarnista', 1000, 'g', '100% arabica', 0.3)).toBe(true)
    expect(served('Herbata mrożona', 1500, 'ml', 'herbata, cukier', 4)).toBe(false)
    expect(served('Napój latte', 230, 'g', 'mleko, kawa', 11)).toBe(false)
    expect(served('Deser matcha', 120, 'g', 'Świeże mleko, matcha', 20)).toBe(false)
  })
})

describe('what is known of a product', () => {
  const soup = { name: 'Zupa jarzynowa', brand: null, amount: 45, unit: 'g', category: 'soups_sauces', aisle: 'dry', barcode: null, ingredients: 'skrobia, sól, warzywa suszone' } as const
  const values = (kcal: number, carbsG: number, saltG: number) => ({ kcal, proteinG: 5, fatG: 2, carbsG, fiberG: null, sugarsG: null, satFatG: null, saltG })

  it('is of what is in the packet, whoever says it', () => {
    const [ofPacket, ofDish] = [values(320, 62, 12), values(30, 5.6, 0.9)]
    const known = (label: typeof ofDish | null, elsewhere: typeof ofDish | null) =>
      workedOut({ ...soup, per100: label }, { maker: null, lisek: null, openFoodFacts: null, others: elsewhere ? [{ name: 'Zupa jarzynowa', ingredients: null, per100: elsewhere, page: { name: 'Inny Sklep', url: 'https://inny.example/1' } }] : [] })
    expect(known(ofPacket, null)).toMatchObject({ per100: ofPacket, per100From: 'label' })
    expect(known(ofDish, ofPacket)).toMatchObject({ per100: ofPacket, per100From: 'elsewhere' })
    expect(known(ofDish, ofDish)).toMatchObject({ per100: null, per100From: null })
  })
})
