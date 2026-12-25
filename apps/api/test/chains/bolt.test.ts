/** What the app of Bolt is told of a Bolt Market, in the shape it had on 2026-12-25. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { boltMarket } from '../../src/products/chains/bolt'
import { factsOf, listedBy } from '../setup/online-shops'

const API = 'https://deliveryuser.live.boltsvc.net/deliveryClient/public'
const ASKING = 'delivery_lat=52.2297&delivery_lng=21.0122&deviceId=grocery-list&deviceType=web&device_name=grocery-list&device_os_version=1.0&language=pl-PL&version=1.0'
const MENU = `${API}/getMenuCategories?provider_id=41744&${ASKING}`
const shelfAt = (id: number) => `${API}/getMenuDishes?provider_id=41744&category_id=${id}&${ASKING}`

type Told = { id: number, [more: string]: unknown }
const answer = (...items: Told[]) => JSON.stringify({ code: 0, message: 'OK', data: { items: Object.fromEntries(items.map((one) => [one.id, one])) } })
const shelf = (id: number, name: string, parent = 1): Told => ({ id, type: 'category', parent_id: parent, name: { locale: 'pl-PL', value: name } })
const dish = (id: number, name: string, parent: number, value = 7.49, more: Record<string, unknown> = {}): Told => ({
  id,
  type: 'dish',
  parent_id: parent,
  product_id: `15300${id}`,
  name: { locale: 'pl-PL', value: name },
  price: { value, currency: 'pln' },
  images: { menu_item_list_v1: { aspect_ratio_map: { original: { '1x': '', '3x': `https://images.bolt.eu/store/${id}.png` } } } },
  selling_unit: 'piece',
  ...more
})
const menu = (...shelves: Told[]) => answer({ id: 1, type: 'menu', parent_id: null }, ...shelves)

describe('Bolt Market', () => {
  it('is read shelf by shelf, those that say for whom something is after the others', async () => {
    const cheese = dish(21, 'Ser Gouda w Plastrach Testowy 150g', 11)
    const { tiles, asked } = await listedBy(boltMarket, {
      [MENU]: menu(shelf(30, '🥗 Wege'), shelf(10, '🧀 Sery'), shelf(40, '🧴 Drogeria')),
      [shelfAt(10)]: answer(shelf(10, '🧀 Sery'), shelf(11, 'Sery w plastrach', 10), cheese),
      [shelfAt(30)]: answer(shelf(30, '🥗 Wege'), { ...cheese, id: 22, parent_id: 30 }, dish(23, 'Tofu 180g', 30, 6.99, { price: { value: 6.99, original_value: 8.99 }, images: null }))
    })
    expect(asked).toEqual([MENU, shelfAt(10), shelfAt(30)])
    expect(tiles).toMatchObject([
      { id: '1530021', name: 'Ser Gouda w Plastrach Testowy 150g', url: 'https://food.bolt.eu/pl-pl/325-warsaw/p/41744/', photo: 'https://images.bolt.eu/store/21.png', path: ['Sery', 'Sery w plastrach'], priceGr: 749, shop: 'Warszawa, Śródmieście', listedBy: 'bolt' },
      { id: '1530023', photo: null, path: ['Wege'], priceGr: 699, regularPriceGr: 899 }
    ])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 150, unit: 'g', priceGr: 749, category: 'dairy_eggs' })
  })

  it('has food for small children next to nappies, and sells things cheaper on their last day', async () => {
    const { tiles, asked } = await listedBy(boltMarket, {
      [MENU]: menu(shelf(5, '♻️ Uratuj nas!'), shelf(50, '👶 Dziecko')),
      [shelfAt(50)]: answer(shelf(51, 'Jedzenie i przekąski', 50), shelf(52, 'Pieluchy', 50), dish(61, 'Deserek Jabłko 100g', 51), dish(62, 'Pieluchy 40 szt.', 52))
    })
    expect(asked).toEqual([MENU, shelfAt(50)])
    expect(tiles).toMatchObject([{ name: 'Deserek Jabłko 100g', forChildren: true }])
  })

  it('is asked again another day when it says that something is wrong', async () => {
    await expect(listedBy(boltMarket, { [MENU]: JSON.stringify({ code: 702, message: 'TOO_MANY_REQUESTS' }) })).rejects.toThrow('TOO_MANY_REQUESTS')
    await expect(listedBy(boltMarket, { [MENU]: menu() })).rejects.toThrow('0 of 1 shops')
  })
})
