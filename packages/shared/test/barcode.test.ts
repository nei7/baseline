import { describe, expect, it } from 'vitest'
import { barcodeOf } from '../src'

describe('a barcode', () => {
  it('is kept as it is when the last digit agrees with the others', () => {
    expect(barcodeOf('5902057001748')).toBe('5902057001748')
    expect(barcodeOf('3017620422003')).toBe('3017620422003')
    expect(barcodeOf('96385074')).toBe('96385074')
  })

  it('has one form, however it is written', () => {
    expect(barcodeOf(' 5 902057-001748 ')).toBe('5902057001748')
    // UPC-A, the same code with the zero, and the same with the zero of a carton.
    expect(barcodeOf('036000291452')).toBe('0036000291452')
    expect(barcodeOf('0036000291452')).toBe('0036000291452')
    expect(barcodeOf('00036000291452')).toBe('0036000291452')
  })

  it('is nothing when a digit is wrong, missing or not a digit', () => {
    for (const text of ['5902057001749', '5920057001748', '590205700174', '', '0000000000000', '00000000', '59020570017481', 'https://example.com', '1234567']) expect(barcodeOf(text), text).toBeNull()
  })
})
