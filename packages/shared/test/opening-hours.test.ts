import { describe, expect, it } from 'vitest'
import { readOpeningHours } from '../src'

const days = (from: number, to = from) => ({ from, to })

describe('readOpeningHours', () => {
  it('reads what most shops have', () => {
    expect(readOpeningHours('Mo-Sa 06:00-21:00; Su 09:00-21:00')).toEqual([{ days: days(1, 6), spans: [['06:00', '21:00']] }, { days: days(7), spans: [['09:00', '21:00']] }])
    expect(readOpeningHours('Mo-Fr 08:00-12:00,13:00-17:00; Sa 08:00 - 13:00; Su,PH off')).toEqual([
      { days: days(1, 5), spans: [['08:00', '12:00'], ['13:00', '17:00']] },
      { days: days(6), spans: [['08:00', '13:00']] },
      { days: days(7), spans: [] },
      { days: 'holidays', spans: [] }
    ])
    expect(readOpeningHours('24/7')).toEqual([{ days: days(1, 7), spans: [['00:00', '24:00']] }])
    expect(readOpeningHours('06:00-23:00')).toEqual([{ days: days(1, 7), spans: [['06:00', '23:00']] }])
  })

  it('takes a later rule for an exception', () => {
    expect(readOpeningHours('Mo-Su 06:00-22:00; We 10:00-22:00')).toEqual([{ days: days(1, 2), spans: [['06:00', '22:00']] }, { days: days(3), spans: [['10:00', '22:00']] }, { days: days(4, 7), spans: [['06:00', '22:00']] }])
  })

  it('says nothing rather than something wrong', () => {
    for (const text of ['', 'Su[-1] 10:00-18:00', 'Mo-Fr 08:00+', 'Dec 24 06:00-14:00', 'sunrise-sunset', 'Fr-Mo 08:00-16:00', 'Mo-Fr 08:00-16:00 "po umówieniu"', 'Mo-Fr 25:00-26:00']) expect(readOpeningHours(text), text).toBeNull()
  })
})
