/** The product behind a barcode. */
import { type BarcodeLookup, barcodeOf } from '@baseline/shared'
import { ApiError } from '../http/errors'
import { askOpenFoodFacts } from './open-food-facts'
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
