/** A stand-in for Open Food Facts: answers in its format (API 3.4, seen 2026-12-18), for the API tests and the end-to-end server. */

/** Made up, in the shape of a real page. */
export const KEFIR = {
  product_name: 'kefir',
  product_name_pl: 'Kefir',
  brands: 'Mleczarnia Testowa, Inna',
  serving_quantity: 420,
  serving_quantity_unit: 'g',
  nutriments: { 'energy-kcal_100g': 51, 'energy-kj_100g': 213, 'energy_100g': 213, 'proteins_100g': 3.4, 'fat_100g': 2, 'saturated-fat_100g': 1.2, 'carbohydrates_100g': 4.7, 'sugars_100g': 4.7, 'salt_100g': 0.1 }
}
export const KEFIR_CODE = '5902057001748'

export function openFoodFacts(products: Record<string, unknown>) {
  const requests: { url: string, headers: Headers }[] = []
  const stand: typeof fetch = async (input, init) => {
    const url = String(input)
    requests.push({ url, headers: new Headers(init?.headers) })
    const code = new URL(url).pathname.split('/').at(-1)!
    const product = products[code]
    return product === undefined
      ? Response.json({ code, errors: [{ message: { id: 'product_not_found' } }], result: { id: 'product_not_found' }, status: 'failure', warnings: [] }, { status: 404 })
      : Response.json({ code, errors: [], product, result: { id: 'product_found' }, status: 'success', warnings: [] })
  }
  return { fetch: stand, requests }
}
