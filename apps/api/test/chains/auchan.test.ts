/** The map of the shop of Auchan, in the shape it had on 2026-12-25. What is on it is made up. */
import { describe, expect, it } from 'vitest'
import { auchan } from '../../src/products/chains/auchan'
import type { Ask } from '../../src/products/tiles'

const MAPS = 'https://zakupy.auchan.pl/sitemaps'
const index = (...parts: string[]) => `<?xml version='1.0' encoding='utf-8'?>\n<sitemapindex>${parts.map((part) => `\n\t<sitemap>\n\t\t<loc>${MAPS}/${part}</loc>\n\t</sitemap>`).join('')}\n</sitemapindex>`
const map = (...pages: string[]) => `<urlset>${pages.map((page) => `<url><loc>https://zakupy.auchan.pl/products/${page}</loc><image:image><image:loc>https://zakupy.auchan.pl/images-v3/1/500x500.jpg</image:loc></image:image></url>`).join('')}</urlset>`

async function asked(pages: Record<string, string>) {
  const addresses: string[] = []
  const ask = (async (url: string) => {
    addresses.push(url)
    return pages[url] ?? Promise.reject(new Error(`nobody has ${url}`))
  }) as unknown as Ask
  return { numbers: [...(await auchan.still!(ask))], addresses }
}

describe('the map of the shop of Auchan', () => {
  it('has the numbers of what is there still, in each of its parts, and nothing of its shelves is asked for', async () => {
    const { numbers, addresses } = await asked({
      [`${MAPS}/sitemap_index.xml`]: index('sitemap-categories-part1.xml', 'sitemap-products-part1.xml', 'sitemap-products-part2.xml'),
      [`${MAPS}/sitemap-products-part1.xml`]: map('ser-testowy-serowar-90-g/00000101', 'bio-ogórek-testowy-sztuka/00000102'),
      [`${MAPS}/sitemap-products-part2.xml`]: map('kawa-testowa-250-g/00000103')
    })
    expect(numbers).toEqual(['s00000101', 's00000102', 's00000103'])
    expect(addresses).toEqual(['sitemap_index.xml', 'sitemap-products-part1.xml', 'sitemap-products-part2.xml'].map((part) => `${MAPS}/${part}`))
  })

  it('that is empty says that something has changed, not that all is gone', async () => {
    await expect(asked({ [`${MAPS}/sitemap_index.xml`]: index('sitemap-categories-part1.xml') })).rejects.toThrow('has no products')
  })
})
