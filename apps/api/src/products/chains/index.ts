/**
 * The shops whose own lists say almost all of a product: its name, its size, mostly its price and a photograph,
 * often the barcode. Each has a file here that reads its site into tiles (tiles.ts), and lists.ts does the rest,
 * for all of them alike. Biedronka, Lidl and Dino are not among them: they are read page by page (sites.ts).
 *
 * One more is the decision of the owner of this app, and what the site answers a program decides whether it can be. Those that
 * refuse are not asked in any other way.
 */
import type { ListedShop } from '../tiles'
import { aldi } from './aldi'
import { bee } from './bee'
import { delio } from './delio'
import { frisco } from './frisco'
import { leclerc } from './leclerc'
import { lisek } from './lisek'
import { netto } from './netto'

export const LISTED_SHOPS: readonly ListedShop[] = [aldi, bee, delio, frisco, leclerc, lisek, netto]
