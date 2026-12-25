/** Stand-ins for the sites of makers and of the shop Lisek, for the API tests. What they say is made up. */
import type { Maker } from '../../src/products/makers'

export const DAIRY: Maker = { name: 'Mleczarnia Testowa', host: 'mleczarnia.test', brands: ['mleczarnia testowa|mleczarnia testowa sa'], lists: ['https://mleczarnia.test/sitemap.xml'], more: /^\/mapa-\d+\.xml$/, page: /^\/produkty\/[a-z0-9-]+$/ }
export const BABY: Maker = { name: 'Bobas', host: 'bobas.test', brands: ['bobas'], lists: ['https://bobas.test/produkty'], page: /^\/produkty\/[a-z0-9-]+$/, forChildren: true }

export const mapOf = (...urls: string[]) => `<?xml version="1.0"?><urlset>${urls.map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`

export interface MakerSays {
  name: string
  list?: string
  barcode?: string
  /** Of 100 g: energy, fat, carbohydrates, protein. */
  values?: [number, number, number, number]
}

export const makerPage = ({ name, list, barcode, values }: MakerSays) =>
  `<html><head><title>${name}</title></head><body><h1>${name}</h1>${barcode ? `<p>EAN: ${barcode}</p>` : ''}${list ? `<h3>Składniki</h3><p>${list}</p>` : ''}${values ? `<table><tr><th></th><th>w 100 g</th></tr><tr><td>Wartość energetyczna</td><td>${values[0]} kcal</td></tr><tr><td>Tłuszcz</td><td>${values[1]} g</td></tr><tr><td>Węglowodany</td><td>${values[2]} g</td></tr><tr><td>Białko</td><td>${values[3]} g</td></tr></table>` : ''}<h3>Przechowywanie</h3><p>W lodówce</p></body></html>`

const LISEK_VALUES = '<p>na 100g</p><p>Wartość energetyczna (kcal) - 60</p><p>Tłuszcz (g) - 3</p><p>Węglowodany (g) - 5</p><p>Białko (g) - 3.2</p>'

/** A page of Lisek, made of what its scripts carry. The products that go with this one stand first, and a long text apart from its product. */
export function lisekPageWith(barcode: string, { name, list, values = LISEK_VALUES }: { name: string | null, list: string, values?: string }, other = { barcode: '5900000000183', list: 'woda, cukier' }): string {
  const product = (ean: string, headline: string | null, ingredients: string) => `{"ean":${JSON.stringify(ean)},"headline":${JSON.stringify(headline)},"ingredients":${JSON.stringify(ingredients)},"nutrition":${JSON.stringify(values).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e')},"supplier":null}`
  const text = `<p>${list}</p>`
  const carried = `9:[{"products":[${product(other.barcode, 'Co innego', `<p>${other.list}</p>`)}]}]\n4b:T${Buffer.byteLength(text).toString(16)},${text}a:{"data":${product(barcode, name, '$4b')}}`
  // In pieces, wherever they break.
  const [a, b] = [carried.slice(0, 200), carried.slice(200)]
  return `<html><body><h1>${name ?? ''}</h1>${[a, b].map((piece) => `<script>self.__next_f.push([1,${JSON.stringify(piece)}])</script>`).join('')}</body></html>`
}
