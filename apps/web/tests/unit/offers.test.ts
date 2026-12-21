import { describe, expect, it } from 'vitest'
import { fitted } from '../../app/utils/leaflet-pages'
import { formatPrice } from '../../app/utils/numbers'
import { capitalised, datesOf, leafletDates, saysEnough, shownAmount, storedAmount } from '../../app/utils/offers'

describe('amounts', () => {
  it('are said in the larger unit from one kilogram or litre up', () => {
    expect(shownAmount(1500, 'g')).toEqual({ count: 1.5, unit: 'kg' })
    expect(shownAmount(500, 'g')).toEqual({ count: 500, unit: 'g' })
    expect(shownAmount(1000, 'ml')).toEqual({ count: 1, unit: 'l' })
    expect(shownAmount(1200, 'piece')).toEqual({ count: 1200, unit: 'piece' })
  })

  it('come back as they were kept', () => {
    for (const [amount, unit] of [[1500, 'g'], [330, 'ml'], [2000, 'ml'], [10, 'piece']] as const) {
      const shown = shownAmount(amount, unit)
      expect(storedAmount(shown.count, shown.unit)).toEqual({ amount, unit })
    }
    expect(storedAmount(0.45, 'kg')).toEqual({ amount: 450, unit: 'g' })
  })
})

describe('the days of a leaflet', () => {
  const draft = (validFrom: string | null, validTo: string | null) => ({ validFrom, validTo })

  it('are those most of its offers have', () => {
    expect(leafletDates([draft('2026-12-21', '2026-12-24'), draft('2026-12-21', '2026-12-24'), draft('2026-12-22', '2026-12-23'), draft(null, null)])).toEqual({ from: '2026-12-21', to: '2026-12-24' })
  })

  it('take what there is when no offer has both, and stay empty without any', () => {
    expect(leafletDates([draft(null, '2026-12-24')])).toEqual({ from: '', to: '2026-12-24' })
    expect(leafletDates([draft(null, null)])).toEqual({ from: '', to: '' })
    expect(leafletDates([])).toEqual({ from: '', to: '' })
  })

  it('hold for an offer without its own', () => {
    const leaflet = { from: '2026-12-21', to: '2026-12-24' }
    expect(datesOf(draft(null, null), leaflet)).toEqual({ validFrom: '2026-12-21', validTo: '2026-12-24' })
    expect(datesOf(draft('2026-12-23', null), leaflet)).toEqual({ validFrom: '2026-12-23', validTo: '2026-12-24' })
    expect(datesOf(draft('2026-12-28', null), leaflet)).toBeNull()
    expect(datesOf(draft(null, null), { from: '2026-12-21', to: '' })).toBeNull()
  })
})

describe('small things', () => {
  it('an offer needs a price or a condition', () => {
    expect(saysEnough({ priceGr: 499, condition: null })).toBe(true)
    expect(saysEnough({ priceGr: null, condition: '2 + 1 gratis' })).toBe(true)
    expect(saysEnough({ priceGr: null, condition: null })).toBe(false)
  })

  it('writes a price the way a shelf does, always with grosze', () => {
    expect(formatPrice(499).replace(/\s/g, ' ')).toBe('4,99 zł')
    expect(formatPrice(1000).replace(/\s/g, ' ')).toBe('10,00 zł')
  })

  it('begins a name with a capital', () => {
    expect(capitalised('żółty ser')).toBe('Żółty ser')
    expect(capitalised('')).toBe('')
  })

  it('fits a page into a square without stretching it, and never enlarges a photo', () => {
    expect(fitted(595, 842, 2000)).toMatchObject({ width: 1413, height: 2000 })
    expect(fitted(3000, 4000, 2000, 1)).toMatchObject({ width: 1500, height: 2000, scale: 0.5 })
    expect(fitted(600, 800, 2000, 1)).toMatchObject({ width: 600, height: 800, scale: 1 })
  })
})
