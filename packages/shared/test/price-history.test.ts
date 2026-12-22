import { describe, expect, it } from 'vitest'
import { type PastPrice, type PastPriceSource, priceHistory } from '../src'

let last = 0
const price = (source: PastPriceSource, priceGr: number, from: string, to = from, extra: Partial<PastPrice> = {}): PastPrice => ({ id: String(++last), source, priceGr, amount: 200, unit: 'g', loose: false, from: `2026-${from}`, to: `2026-${to}`, condition: null, ...extra })

const rows = (...prices: PastPrice[]) => priceHistory(prices).rows.map(({ priceGr, from, to, sources }) => `${priceGr} ${from.slice(5)}–${to.slice(5)} ${sources.join('+')}`)

describe('priceHistory', () => {
  it('has the latest price first, and one that was seen again once, with every place it was seen in', () => {
    expect(rows(price('leaflet', 799, '12-01'), price('site', 799, '12-08', '12-15'), price('offer', 499, '12-01', '12-07'), price('leaflet', 799, '12-10'))).toEqual(['799 12-01–12-15 site+leaflet', '499 12-01–12-07 offer'])
  })

  it('does not join a price with the same one from before it changed', () => {
    expect(rows(price('site', 599, '10-01'), price('site', 649, '11-01'), price('site', 599, '12-01'))).toEqual(['599 12-01–12-01 site', '649 11-01–11-01 site', '599 10-01–10-01 site'])
  })

  it('has one row for a price that was there all along, though another one was seen elsewhere meanwhile', () => {
    expect(rows(price('site', 399, '11-01', '12-20'), price('open_prices', 389, '12-10'), price('leaflet', 399, '12-14'))).toEqual(['399 11-01–12-20 site+leaflet', '389 12-10–12-10 open_prices'])
    // It goes on from there, and the other one, when it comes back, is a new one.
    expect(rows(price('site', 399, '11-01', '12-20'), price('open_prices', 389, '12-10'), price('leaflet', 399, '12-23'), price('leaflet', 389, '12-27'))).toEqual(['389 12-27–12-27 leaflet', '399 11-01–12-23 leaflet+site', '389 12-10–12-10 open_prices'])
  })

  it('does not take packs of two sizes for one because they cost the same', () => {
    expect(priceHistory([price('site', 399, '12-01'), price('site', 399, '12-08', '12-08', { amount: 150 })]).rows.map(({ amount, from }) => [amount, from])).toEqual([[150, '2026-12-08'], [200, '2026-12-01']])
  })

  it('joins offers that follow each other, not those with a gap, another condition or another price', () => {
    expect(rows(price('offer', 499, '12-01', '12-07'), price('offer', 499, '12-08', '12-14'))).toEqual(['499 12-01–12-14 offer'])
    expect(rows(price('offer', 499, '12-01', '12-07'), price('offer', 499, '12-09', '12-14')).length).toBe(2)
    expect(rows(price('offer', 499, '12-01', '12-07'), price('offer', 499, '12-08', '12-14', { condition: 'przy zakupie 2' })).length).toBe(2)
    // Two that hold at once: each goes on by itself.
    expect(rows(price('offer', 499, '12-01', '12-07'), price('offer', 449, '12-01', '12-07', { condition: 'z kartą' }), price('offer', 499, '12-08', '12-14'))).toEqual(['499 12-01–12-14 offer', '449 12-01–12-07 offer'])
  })

  it('takes an offer printed on two pages for one, with the condition that leaves out less', () => {
    const conditions = ['z kartą, limit 3 kg', 'z kartą lub aplikacją, limit 3 kg dziennie', null]
    expect(priceHistory(conditions.map((condition) => price('offer', 199, '12-20', '12-23', { condition }))).rows).toMatchObject([{ priceGr: 199, condition: conditions[1], sources: ['offer'] }])
  })

  it('leaves what the person typed in as it is, to be put right', () => {
    const [first, second] = [price('paid', 599, '12-01'), price('paid', 599, '12-02')]
    expect(priceHistory([first, second, price('site', 599, '12-03')]).rows.map(({ id, sources }) => [id, sources])).toEqual([[expect.any(String), ['site']], [second.id, ['paid']], [first.id, ['paid']]])
  })

  it('takes a price without a size for the same one, and the size from where it is known', () => {
    expect(priceHistory([price('leaflet', 599, '12-01', '12-01', { amount: null, unit: null }), price('site', 599, '12-02')]).rows).toMatchObject([{ priceGr: 599, amount: 200, unit: 'g', from: '2026-12-01', to: '2026-12-02' }])
  })

  it('compares what is weighed by the kilogram, whatever weight the price was given for', () => {
    const loose = { loose: true, unit: 'g' as const }
    const { rows: found, measure, lowest } = priceHistory([price('site', 59, '12-01', '12-01', { ...loose, amount: 100 }), price('leaflet', 590, '12-03', '12-03', { ...loose, amount: 1000 }), price('offer', 399, '12-04', '12-10', { ...loose, amount: 1000 })])
    expect(found).toMatchObject([{ priceGr: 399 }, { priceGr: 590, amount: 1000, from: '2026-12-01', to: '2026-12-03' }])
    expect(measure).toBe('kg')
    expect(lowest?.priceGr).toBe(399)
  })

  it('compares packs of one size by what they cost, and those of several by the unit', () => {
    expect(priceHistory([price('site', 799, '12-01'), price('offer', 499, '12-02', '12-08')])).toMatchObject({ measure: 'pack', lowest: { priceGr: 499 } })
    // Twice as much for less than twice the price: the larger pack is the cheaper one.
    const { measure, lowest, chart } = priceHistory([price('paid', 500, '12-01'), price('paid', 900, '12-02', '12-02', { amount: 400 }), price('paid', 300, '12-03', '12-03', { amount: null, unit: null })])
    expect([measure, lowest?.priceGr]).toEqual(['kg', 900])
    expect(chart?.regular).toEqual([{ date: '2026-12-02', value: 22.5 }, { date: '2026-12-01', value: 25 }])
  })

  it('compares by the unit most of the sizes are in', () => {
    const pieces = { amount: 10, unit: 'piece' as const }
    expect(priceHistory([price('paid', 999, '12-01', '12-01', pieces), price('paid', 500, '12-02'), price('paid', 900, '12-03', '12-03', { amount: 400 })]).measure).toBe('kg')
    expect(priceHistory([price('paid', 500, '12-01'), price('paid', 999, '12-02', '12-02', pieces), price('paid', 599, '12-03', '12-03', { ...pieces, amount: 6 })]).measure).toBe('piece')
  })

  it('draws the days of an offer and the days any other price was seen, once there is a change', () => {
    expect(priceHistory([price('leaflet', 799, '12-01'), price('site', 799, '12-15'), price('offer', 499, '12-01', '12-07')]).chart).toEqual({
      regular: [{ date: '2026-12-01', value: 7.99 }, { date: '2026-12-15', value: 7.99 }],
      offers: [{ date: '2026-12-01', until: '2026-12-07', value: 4.99 }]
    })
    // The same price all along says itself, and so do two prices of one day.
    expect(priceHistory([price('site', 799, '12-01', '12-22')])).toMatchObject({ chart: null, lowest: null })
    expect(priceHistory([price('site', 799, '12-01'), price('paid', 749, '12-01')])).toMatchObject({ chart: null, lowest: { priceGr: 749 } })
    expect(priceHistory([])).toEqual({ rows: [], measure: 'pack', lowest: null, chart: null })
  })

  it('names the latest of equally low prices', () => {
    expect(priceHistory([price('offer', 499, '10-01', '10-07'), price('site', 799, '11-01'), price('offer', 499, '12-01', '12-07')]).lowest?.from).toBe('2026-12-01')
  })
})
