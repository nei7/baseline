/**
 * Whose shelves a shop has. On the map one Carrefour is "Carrefour Express" and another "Carrefour
 * Market", and they sell the things of one chain: its products and prices are kept once, under its
 * own name. Web only for now, like offers.ts: there is no version in Dart yet.
 */
import { normaliseText } from './text'

/** The name of a chain, and how its shops are called, in plain small letters. */
const CHAINS: readonly [chain: string, called: RegExp][] = [
  ['Aldi', /\baldi\b/],
  ['Arhelan', /\barhelan\b/],
  ['Auchan', /\b(?:auchan|atac)\b/],
  ['Biedronka', /\bbiedronka\b/],
  ['Carrefour', /\bcarrefour\b/],
  ['Chata Polska', /\bchata polska\b/],
  ['Dealz', /\bdealz\b/],
  ['Delikatesy Centrum', /\bdelikatesy centrum\b/],
  ['Dino', /^dino\b/],
  ['E.Leclerc', /\bleclerc\b/],
  ['Groszek', /\bgroszek\b/],
  ['Intermarché', /\bintermarche\b/],
  ['Kaufland', /\bkaufland\b/],
  ['Lewiatan', /\blewiatan\b/],
  ['Lidl', /\blidl\b/],
  ['Netto', /^netto\b/],
  ['Odido', /\bodido\b/],
  ['POLOmarket', /\bpolo ?market\b/],
  ['Rossmann', /\brossmann\b/],
  ['Spar', /\b(?:euro|inter)?spar\b/],
  ['Społem', /\bspolem\b/],
  ['Stokrotka', /\bstokrotka\b/],
  ['Topaz', /\btopaz\b/],
  ['Żabka', /\bzabka\b/]
]

/** The chain whose products a shop has; the name of the shop itself where it is of none of these. */
export function chainOfShop(shop: string): string {
  const called = normaliseText(shop)
  return CHAINS.find(([, isCalled]) => isCalled.test(called))?.[0] ?? shop
}
