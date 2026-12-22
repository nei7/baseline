/** What a page says of its product to search engines, as schema.org has it. */
export interface LinkedData {
  '@type'?: string | string[]
  name?: string
  brand?: { name?: string } | string
  image?: string | string[]
  gtin?: string | string[]
  gtin8?: string | string[]
  gtin13?: string | string[]
  gtin14?: string | string[]
  /** Its number in the shop. */
  sku?: string
}

/** The product a page tells of. It may stand among other things of the page, in a graph of them. */
export function linkedData(html: string): LinkedData | null {
  for (const [, text] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(text!) as (LinkedData & { '@graph'?: LinkedData[] }) | LinkedData[]
      const product = [data].flat().flatMap((entry) => ('@graph' in entry && Array.isArray(entry['@graph']) ? entry['@graph'] : [entry])).find((entry) => [entry?.['@type']].flat().includes('Product'))
      if (product) return product
    } catch {
      // Another part of the page, written badly.
    }
  }
  return null
}

export const first = <T>(value: T | T[] | undefined): T | undefined => (Array.isArray(value) ? value[0] : value)
export const brandNamed = ({ brand }: LinkedData): string | undefined => (typeof brand === 'string' ? brand : brand?.name)?.trim() || undefined
