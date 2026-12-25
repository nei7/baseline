/**
 * The shops whose own lists say almost all of a product: its name, its size, mostly its price and a photograph,
 * often the barcode. Each has a file here that reads its site into tiles (tiles.ts), and lists.ts does the rest,
 * for all of them alike. Biedronka, Lidl and Dino are not among them: they are read page by page (sites.ts).
 *
 * One more is the decision of the owner of this app, and what the site answers a program decides whether it can be. Those that
 * refuse are not asked in any other way. On 25 December 2026 there was nothing to be had from these:
 *
 * - They refuse a program, or want to see a person first: carrefour.pl, makro.pl, spar.pl, emarket.pl, polskiesklepy.pl, spolem.bielsko.pl,
 *   krakowskikredens.pl, the marketplace of kaufland.pl, the shelves of zakupy.auchan.pl, nano.zabka.pl, Uber Eats, and ten of the thirteen
 *   shops of E.Leclerc on the net (Bydgoszcz, Elbląg, Gliwice, Jarosław, Katowice, Lublin, Radom, Rzeszów, Wrocław and Aleje Jerozolimskie
 *   in Warsaw).
 * - Behind a login or a key: all that POLOmarket sells, E.Leclerc in Tychy, the leaflets of Netto.
 * - The shop was down: Delikatesy Centrum. Closed for good, or never open: Selgros, Mila, Piotr i Paweł, Alma, Szopi, Jush, Everli,
 *   Barbora, InPost Fresh.
 * - Only a leaflet: Topaz, Arhelan, Dealz, ABC, Euro Sklep, Prim, Gram, Twój Market, Nasz Sklep, Sezam, Chorten, Mokpol, Frac.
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
import { kuchnieSwiata } from './kuchnie-swiata'
import { leclerc } from './leclerc'
import { lewiatan } from './lewiatan'
import { lisek } from './lisek'
import { netto } from './netto'
import { organic } from './organic'
import { polomarket } from './polomarket'
import { polskiKoszyk } from './polski-koszyk'
import { carrefour } from './pyszne'
import { rossmann } from './rossmann'
import { spar } from './spar'
import { spolem } from './spolem'
import { stokrotka } from './stokrotka'
import { chataPolska, groszek } from './wolt'
import { zabka } from './zabka'

export const LISTED_SHOPS: readonly ListedShop[] = [aldi, auchan, bee, boltMarket, carrefour, chataPolska, circleK, delio, frisco, groszek, intermarche, kaufland, kuchnieSwiata, leclerc, lewiatan, lisek, netto, organic, polomarket, polskiKoszyk, rossmann, spar, spolem, stokrotka, zabka]
