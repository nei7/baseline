/**
 * A photograph of a product whose shop has none: one of the same product in Open Food Facts, where
 * people take them. It is found by the barcode or, where the shop gives none or nobody took one, by
 * all the words of the name and of the brand, of the same size where both say it, and only where one
 * product there goes by that name.
 *
 * Looked at on 2026-12-22 next to the photographs of the shops: by the barcode all 24 were of that
 * food and by the name all 76, now and then in an older pack or in that of another maker or country.
 * Where several go by one name, 2 of 21 were of another kind: UHT milk for fresh, and ketchup of
 * other tomatoes. Without a brand raspberries became a syrup, and by the ingredients alone cola
 * became cherry cola, so those say nothing here. The app is told whose photograph it is.
 */
import { small } from '../leaflets/picture'
import { askForPicture, keepProductPicture } from '../nutrition/open-food-facts'
import { pictureAddress, productUnder, sameProducts } from '../nutrition/product-catalog'
import type { ShopProduct } from './facts'

type Named = Pick<ShopProduct, 'name' | 'brand' | 'amount' | 'unit' | 'barcode'>

function byBarcode({ barcode }: Named): string | null {
  const picture = barcode === null ? null : productUnder(barcode)?.[12]
  return barcode !== null && picture ? pictureAddress(barcode, picture, 400) : null
}
function byName({ name, brand, amount, unit }: Named): string | null {
  const [same, ...others] = brand === null ? [] : sameProducts({ name, brand, amount, unit })
  return same?.[12] && others.length === 0 ? pictureAddress(same[0], same[12], 400) : null
}

/** The address of one as far as the copy of Open Food Facts here says, so that nobody is asked for it. */
export const photoElsewhere = (product: Named): string | null => byBarcode(product) ?? byName(product)

const addressOf = async (product: ShopProduct): Promise<string | null> => byBarcode(product) ?? (product.barcode === null ? null : await askForPicture(product.barcode)) ?? byName(product)

/** The address, and the small WebP that is kept. null where there is none to be had. */
export async function pictureElsewhere(product: ShopProduct): Promise<{ address: string, webp: Buffer } | null> {
  const address = await addressOf(product)
  const picture = address === null ? null : await keepProductPicture(address)
  return address !== null && picture ? { address, webp: await small(Buffer.from(picture)) } : null
}
