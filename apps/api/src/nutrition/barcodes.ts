/** The product behind a barcode. */
import { type BarcodeLookup, barcodeOf } from '@baseline/shared'
import { ApiError } from '../http/errors'
import { askOpenFoodFacts, fetchProductPicture } from './open-food-facts'
import { pictureAddress, productOf } from './product-catalog'
import { getFoodByBarcode } from './service'

/**
 * The person's own product first: it was compared with the label, and needs nobody else. Nothing
 * is saved here. What Open Food Facts says is offered, and becomes a product when the person saves it.
 */
export async function lookUpBarcode(userId: string, digits: string): Promise<BarcodeLookup> {
  const barcode = barcodeOf(digits)
  if (!barcode) throw new ApiError(422, 'validation_error', 'These digits are not a barcode: the check digit is wrong.', [{ path: 'barcode', message: 'The check digit is wrong' }])
  const food = await getFoodByBarcode(userId, barcode)
  if (food) return { barcode, outcome: 'own', food, product: null }
  const answer = await askOpenFoodFacts(barcode)
  return { barcode, outcome: answer.outcome, food: null, product: answer.outcome === 'found' ? answer.product : null }
}

/** Only of a product in the copy this server has, so that nobody can have it ask for anything else. */
export async function pictureOfProduct(barcode: string): Promise<Uint8Array<ArrayBuffer>> {
  const product = productOf(barcode)
  if (!product?.[12]) throw new ApiError(404, 'not_found', 'No product with this barcode, or no picture of it.')
  const picture = await fetchProductPicture(pictureAddress(barcode, product[12], 200))
  if (!picture) throw new ApiError(503, 'unavailable', 'Open Food Facts did not answer.')
  return picture
}
