/** A small list of made-up shops in place of data/shops-pl.json, for the API tests and the end-to-end server. */
import type { ShopFile } from '../../src/shops/catalog'

/** The corner of Projektowa and Długa, where most of them are. */
export const CORNER = { lat: 51.25, lon: 22.57 }

export const SHOPS: ShopFile = {
  meta: { source: 'OpenStreetMap', attribution: '© OpenStreetMap contributors', license: 'ODbL-1.0', url: 'https://www.openstreetmap.org/copyright', asOf: '2026-12-20' },
  shops: [
    ['node/1', 'Lidl', 0, 's', 'Projektowa 1', 'Lublin', '20-209', 51.2503, 22.5702, 'Mo-Sa 06:00-22:00; Su off'],
    ['way/2', 'Biedronka', 0, 's', 'Długa 12a', 'Lublin', '20-346', 51.2521, 22.5731, 'Mo-Sa 06:00-23:00; Su[-1] 08:00-21:00'],
    ['node/3', 'Żabka Długa', 'Żabka', 'c', 'Długa 3', 'Lublin', '20-346', 51.2512, 22.5689, null],
    ['node/4', 'U Zosi', 0, 'c', null, null, null, 51.2499, 22.5711, null],
    ['node/5', 'Lidl', 0, 's', 'Rynek 4', 'Nowa Wieś', '05-806', 52.17, 20.79, null],
    ['node/6', 'Sklep wiejski', 0, 'c', '17', 'Nowa Wieś', '62-300', 52.33, 17.58, null],
    ['node/7', 'Dino', 0, 's', 'Lubelska 8', 'Świdnik', '21-040', 51.2197, 22.6961, 'Mo-Sa 06:00-22:30']
  ]
}
