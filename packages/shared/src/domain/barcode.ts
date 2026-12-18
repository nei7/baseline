/** Barcodes of products in shops: EAN-13, EAN-8 and the American UPC-A, which is an EAN-13 without its first zero. */

/**
 * A barcode in the one form it is kept and looked up in, 8 or 13 digits, or null when these digits
 * are no barcode. The last digit is worked out from the others, so a misread or mistyped code
 * shows itself here and never leads to somebody else's product.
 */
export function barcodeOf(text: string): string | null {
  let code = text.replace(/[\s-]/g, '')
  if (!/^\d{8,14}$/.test(code) || /^0+$/.test(code)) return null
  if (code.length === 14 && code.startsWith('0')) code = code.slice(1)
  if (code.length === 12) code = `0${code}`
  if (code.length !== 8 && code.length !== 13) return null
  // From the end: every other digit counts three times, and the whole has to be a round number.
  const sum = [...code].reverse().reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0)
  return sum % 10 === 0 ? code : null
}
