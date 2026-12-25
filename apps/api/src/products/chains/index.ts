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
import { auchan } from './auchan'
import { bee } from './bee'
import { boltMarket } from './bolt'
import { delio } from './delio'
import { frisco } from './frisco'
import { circleK } from './glovo'
import { intermarche } from './intermarche'
import { kaufland } from './kaufland'
import { leclerc } from './leclerc'
import { lisek } from './lisek'
import { netto } from './netto'
import { polomarket } from './polomarket'
import { carrefour } from './pyszne'
import { spar } from './spar'
import { spolem } from './spolem'
import { stokrotka } from './stokrotka'
import { chataPolska, groszek, lewiatan } from './wolt'
import { zabka } from './zabka'

export const LISTED_SHOPS: readonly ListedShop[] = [aldi, auchan, bee, boltMarket, carrefour, chataPolska, circleK, delio, frisco, groszek, intermarche, kaufland, leclerc, lewiatan, lisek, netto, polomarket, spar, spolem, stokrotka, zabka]
