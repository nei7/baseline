/**
 * Auchan. What its shops have, with a price, a photograph and mostly a barcode, is read at Pyszne.pl (pyszne.ts). Its own shop on the
 * net, zakupy.auchan.pl, has almost twice as many things to eat. It gives a program the map of its pages and the photographs that the
 * map names, and refuses its shelves (403): nothing else is asked for there.
 *
 * An address on the map has the name, the brand and the size in it: "ser-kremowy-topiony-emmentaler-hochland-90-g". It does not say what is
 * food, and there are brooms and tyres among them, so that was told once, by hand, on 25 December 2026. What Pyszne.pl did not have came in then
 * from a file (scripts/take-shop-lists.ts), without a price, under its number there with an "s" in front, and stays for as long as the map
 * has its page. What is new comes from Pyszne.pl alone.
 */
import type { Ask, ListedShop } from '../tiles'
import { auchan as delivered } from './pyszne'

const SITE = 'zakupy.auchan.pl'
const MAP = `https://${SITE}/sitemaps/sitemap_index.xml`

/** The numbers of all that its own shop has. */
async function still(ask: Ask): Promise<ReadonlySet<string>> {
  const numbers = new Set<string>()
  for (const [, part] of (await ask(MAP)).matchAll(/<loc>\s*(https:\/\/zakupy\.auchan\.pl\/sitemaps\/sitemap-products-[^<\s]+)\s*<\/loc>/g)) {
    for (const [, number] of (await ask(part!)).matchAll(/<loc>[^<]*\/products\/[^<]*\/(\d+)\s*<\/loc>/g)) numbers.add(`s${number}`)
  }
  if (numbers.size === 0) throw new Error(`the map of ${SITE} has no products`)
  return numbers
}

export const auchan: ListedShop = { ...delivered, hosts: [...delivered.hosts, SITE], photos: [...delivered.photos, SITE], still }
