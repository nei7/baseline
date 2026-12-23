/**
 * The makers whose pages say what their products are made of, by the decision of the owner of this app. The
 * shops often do not say it: on 2026-12-22 no list was known of 901 of the 2139 things on the page "Produkty".
 * Each site was looked at on that day. Those that refuse programs by their answers, or ask for a login or a key, are
 * left out. What a robots.txt says does not decide since 2026-12-23, by the decision of the owner, as the data are for
 * their own use only; the makers left out for that alone before were not looked at again, but for the two named below.
 * The addresses that fit here are all there is, wherever a page links to, and no site is asked faster than its
 * robots.txt asks for. A maker is added here and nowhere else.
 *
 * Left out as well: www.hochland.pl calls each of its cheeses by its kind only, www.przysnacki.pl by its flavour, and
 * www.merci.pl has the chocolates of one box one by one. oyakata.com.pl has no lists, and its values are those of the
 * dish with the water in it. e-herbapol.com.pl was added on 2026-12-23.
 */
import type { Hint } from './maker-pages'

export interface Maker {
  /** As people know it: the app names it. */
  name: string
  /** The one host asked. */
  host: string
  /** What the names of its products say it is by. Several ways to write one brand stand together: "kit kat|kitkat". */
  brands: string[]
  /** Where its products are named: maps of the site, or pages with links to them. */
  lists: string[]
  /** The paths of more lists that those lead to: parts of a map, shelves. */
  more?: RegExp
  /** The path of a page of a product. Its first group, where it has one, is the barcode. */
  page: RegExp
  hint?: Hint
  /** So many seconds between two questions, where its robots.txt asks for more than one. */
  pace?: number
  /** All it makes is food for small children. */
  forChildren?: true
}

const MAKERS: readonly Maker[] = [
  // ---- sweets, snacks, drinks and dairy
  { name: 'Mlekovita', host: 'mlekovita.com.pl', brands: ['mlekovita', 'kuchmistrza', 'wypasione', 'twoj kubek', 'favita'], lists: ['https://mlekovita.com.pl/sitemap.xml'], page: /^\/produkt\/[a-z0-9-]+-\d+$/ },
  { name: 'Coca-Cola', host: 'www.coca-cola.com', brands: ['coca cola', 'fanta', 'sprite', 'kinley', 'cappy', 'fuze tea'], lists: ['https://www.coca-cola.com/pl/pl/brands'], page: /^\/pl\/pl\/brands\/[a-z-]+$/, hint: { each: /<h3 class="cmp-title__text"[^>]*>([\s\S]*?)<\/h3>/g } },
  { name: 'Mentos', host: 'www.mentos.pl', brands: ['mentos'], lists: ['https://www.mentos.pl/sitemap.xml'], page: /^\/produkty\/mentos-[^/?]+$/, hint: { ingredients: /\\"ingredients\\":\\"((?!SKŁADNIKI)(?:[^"\\]|\\\\.)*)/, barcode: /\\?"ProductId\\?":\s*\\?"(\d{8,13})/ } },
  { name: 'KitKat', host: 'www.kitkat.pl', brands: ['kit kat'], lists: ['https://www.kitkat.pl/sitemap.xml'], page: /^\/produkty\/(?:kitkat|czekoladowe-tabliczki)-[a-z0-9-]+$/ },
  { name: 'Kinder', host: 'www.kinder.com', brands: ['kinder'], lists: ['https://www.kinder.com/pl/pl/produkty'], page: /^\/pl\/pl\/(?:kinder|lody-kinder)-[a-z0-9-]+$/ },
  { name: 'Sante', host: 'sklep.sante.pl', brands: ['sante', 'go on'], lists: ['https://sklep.sante.pl/kategorie/wszystkie-produkty', 'https://sklep.sante.pl/kategorie/batony'], page: /^\/produkty\/[a-z0-9-]+$/ },
  { name: 'OSHEE', host: 'osheeshop.eu', brands: ['oshee'], lists: ['https://osheeshop.eu/sitemap_index.xml'], more: /\/product-sitemap\d*\.xml$/, page: /^\/oshee-[a-z0-9-]+$/, hint: { barcode: /data-type="product-code">\s*(\d+)/ } },
  // Its values are slips: gouda with more sugars than carbohydrates.
  { name: 'MSM Mońki', host: 'msm-monki.pl', brands: ['msm monki|monki'], lists: ['https://msm-monki.pl/sitemap.xml'], page: /^\/produkty\/[a-z0-9-]+\/$/, hint: { values: /()$/ } },
  { name: 'Nutella', host: 'www.nutella.com', brands: ['nutella'], lists: ['https://www.nutella.com/pl/pl/produkty'], page: /^\/pl\/pl\/produkty\/[a-z-]+\/[a-z0-9-]+$/, hint: { name: /<title>([^<|]*)/ } },
  { name: 'Knoppers', host: 'www.knoppers.pl', brands: ['knoppers'], lists: ['https://www.knoppers.pl/sitemap.xml'], more: /^\/sitemap\.xml\?sitemap=pages/, page: /^\/(?:wafel|baton)\/[a-z-]+$/ },
  { name: 'Lorenz', host: 'lorenz-snacks.pl', brands: ['crunchips', 'lorenz', 'wiejskie ziemniaczki', 'monster munch'], lists: ['https://lorenz-snacks.pl/wszystkie-produkty', 'https://lorenz-snacks.pl/crunchips', 'https://lorenz-snacks.pl/wiejskie-ziemniaczki', 'https://lorenz-snacks.pl/monster-munch'], page: /^(?:\/de)?\/(?:crunchips|wiejskie-ziemniaczki|monster-munch)-[a-z-]+$/ },
  { name: 'Lajkonik', host: 'lajkonik.pl', brands: ['lajkonik'], lists: ['https://lajkonik.pl/product-sitemap.xml'], page: /^\/produkty\/[a-z0-9-]+\/$/ },
  { name: 'Beskidzkie', host: 'www.beskidzkie.com', brands: ['beskidzkie'], lists: ['paluszki', 'paluchy', 'precelki', 'bajgle', 'chrupki', 'orzeszki', 'lakocie', 'misiaki', 'mix', 'popcorn', 'prazynki'].map((shelf) => `https://www.beskidzkie.com/produkty/${shelf}/`), page: /^\/produkty\/[a-z-]+\/[a-z0-9-]+\/$/ },
  { name: 'Rama', host: 'www.rama.com', brands: ['rama'], lists: ['https://www.rama.com/pl-pl/sitemap.xml'], page: /^\/pl-pl\/produkty\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/ },
  { name: 'Piątnica', host: 'piatnica.com.pl', brands: ['piatnica'], lists: ['https://piatnica.com.pl/product-sitemap.xml'], page: /^\/produkt\/[a-z0-9-]+\/$/ },
  { name: 'E. Wedel', host: 'wedel.pl', brands: ['e wedel|wedel', 'ptasie mleczko', 'pawelek'], lists: ['https://wedel.pl/sitemap.xml'], page: /^\/nasze-produkty\/(?!skladniki)[a-z-]+(?:\/[a-z-]+)?\/[a-z0-9-]+$/, hint: { carried: true } },
  { name: 'Haribo', host: 'www.haribo.com', brands: ['haribo', 'maoam'], lists: ['https://www.haribo.com/sitemap.xml'], more: /pl-pl.*\.xml$/, page: /^\/pl-pl\/produkty\/(?:haribo|maoam)\/[^/]+$/ },
  { name: 'Colian', host: 'islodycze.pl', brands: ['grzeski', 'goplana', 'jutrzenka', 'solidarnosc', 'familijne', 'jezyki', 'sliwka naleczowska', 'hellena', 'akuku'], lists: ['polskie-slodycze/wafelki-grzeski', 'polskie-slodycze/wafle-familijne', 'polskie-slodycze/jezyki', 'polskie-slodycze/czekolady', 'polskie-slodycze/zelki-i-galaretki', 'polskie-slodycze/cukierki-i-landrynki', 'polskie-slodycze/batony', 'polskie-slodycze/herbatniki', 'polskie-slodycze/praliny-i-bomboniery', 'polskie-slodycze/draze-i-bakalie-w-czekoladzie', 'slodkie-okazje/boze-narodzenie', 'na-wage', 'napoje'].map((shelf) => `https://islodycze.pl/${shelf}`), page: /^\/[a-z0-9]+(?:-[a-z0-9]+)+$/ },
  { name: 'Wawel', host: 'www.slodkiwawel.pl', brands: ['wawel'], lists: ['https://www.slodkiwawel.pl/pl_store_catalog_products_1_sitemap.xml'], page: /^\/produkt\/[^/]+,\d+$/ },
  { name: 'Toffifee', host: 'www.toffifee.pl', brands: ['toffifee'], lists: ['https://www.toffifee.pl/pl/start'], page: /^\/pl\/o-toffifee$/, hint: { name: /<title>O (Toffifee)/ } },
  { name: 'Żywiec Zdrój', host: 'www.zywiec-zdroj.pl', brands: ['zywiec zdroj'], lists: ['https://www.zywiec-zdroj.pl/produkty'], page: /^\/produkty\/zywiec-zdroj-[a-z-]+$/ },
  // The values of its teas are those of the infusion, though most pages say "w 100 ml" only. A box of several teas has a list for each of them.
  { name: 'Herbapol', host: 'e-herbapol.com.pl', brands: ['herbapol', 'big active', 'herbaciany ogrod', 'zielnik polski', 'ziola mnicha', 'owocowa spizarnia'], lists: ['https://e-herbapol.com.pl/product-sitemap.xml'], page: /^\/produkt\/(?:cukierki|herbaty|koncentraty-napojow|napoje|napoje-herbaciane|produkty-dzemowe|syropy-suplementy)\/(?:(?!oferta-specjalna|pompka)[a-z0-9_-]+\/)+$/, hint: { values: /class="row product type-product[^"]* product_cat-herbaty(?![\w-])()/ } },
  // ---- the rest
  { name: 'BezMięsny', host: 'bezmiesnymiesny.pl', brands: ['bezmiesn[yae]'], lists: ['https://bezmiesnymiesny.pl/console/integration/execute/name/GoogleSitemap/list/products/locale/pl_PL/page/1'], page: /^\/(?:pl\/p\/[^/]+\/\d+|bezmiesn[^/]+|boczek-roslinny)$/ },
  { name: 'Lisner', host: 'www.lisner.pl', brands: ['lisner', 'voila'], lists: ['https://www.lisner.pl/produkty'], page: /^\/produkty\/(?:ryby|salatki|pasty|dania-gotowe|smak-sezonu)\/[^/]+$/, hint: { name: /<h1 class="blue">([\s\S]*?<\/h2>)/, ingredients: /class="item-content active">([\s\S]*?)<\/div>/ } },
  { name: 'Kamis', host: 'www.kamis.pl', brands: ['kamis'], lists: ['https://www.kamis.pl/sitemap.xml'], page: /^\/produkty\/[^/?]+\/[^/?]+\/[^/?]+$/, hint: { barcode: /class="upc-code"[\s\S]{0,200}?(\d{13})/ } },
  { name: 'Pudliszki', host: 'www.kraftheinz.com', brands: ['pudliszki'], lists: ['https://www.kraftheinz.com/sitemap-products.xml'], page: /^\/pl-PL\/pudliszki\/produkty\/0(\d{13})-[^/]+$/, hint: { ingredients: /"ingredients":"((?:[^"\\]|\\.)*)"/, barcode: /()$/ } },
  { name: 'Winiary', host: 'www.winiary.pl', brands: ['winiary'], lists: Array.from({ length: 10 }, (_, page) => `https://www.winiary.pl/sitemap.xml?page=${page + 1}`), page: /^\/produkty\/[^/]+\/?$/ },
  { name: 'Urbanek', host: 'urbanek.pl', brands: ['bracia urbanek|urbanek'], lists: ['https://urbanek.pl/sitemap.xml'], more: /^\/sitemap_products_\d+\.xml/, page: /^\/products\/[^/]+$/, hint: { barcode: /"sku":"(\d{13})"/ } },
  { name: 'HiPP', host: 'hipp.pl', brands: ['hipp'], lists: ['https://hipp.pl/sitemap.xml'], page: /^\/(?:zywienie-0-1|dzieci-1)\/produkty\/[^/]+$/, forChildren: true },
  { name: 'BoboVita', host: 'www.bobovita.pl', brands: ['bobovita'], lists: ['https://www.bobovita.pl/sitemap.xml'], page: /^\/produkty\/[^/]+\/[^/]+$/, hint: { barcode: /documents\/(\d{13})_/ }, pace: 10, forChildren: true },
  { name: 'Cykoria', host: 'www.cykoria.pl', brands: ['cykoria'], lists: ['https://www.cykoria.pl/sitemap.xml'], page: /^\/\d+,[^/]+$/ },
  { name: 'Dr. Oetker', host: 'www.oetker.pl', brands: ['dr oetker', 'guseppe', 'ristorante', 'feliciana'], lists: ['https://www.oetker.pl/products/sitemap.xml'], page: /^\/produkty\/p\/[^/]+$/ },
  { name: 'Aviko', host: 'aviko.pl', brands: ['aviko'], lists: ['', '?page=2', '?page=3', '?page=4'].map((page) => `https://aviko.pl/produkty/mrozone-og3c3-i.html${page}`), page: /^\/produkty\/.+-one\.html$/ },
  { name: 'Seko', host: 'sekosa.pl', brands: ['seko'], lists: ['ryby,32', 'salatki,34', 'pasty,33', 'konserwy-rybne,35', 'dania-gotowe,36'].map((shelf) => `https://sekosa.pl/${shelf},pl`), page: /^\/[^/,]+,\d+,pl$/, hint: { size: /class="weight activeWeight">([^<]*)/ } },
  { name: 'WaldiBen', host: 'waldiben.pl', brands: ['waldiben'], lists: ['https://waldiben.pl/wp-sitemap-posts-product-1.xml'], page: /^\/produkt\/[^/]+\/$/ },
  { name: 'Rolnik', host: 'rolnik.pl', brands: ['rolnik'], lists: ['https://rolnik.pl/rolnik_product-sitemap.xml'], page: /^\/produkty\/(?!produkt-testowy)[^/]+\/$/ },
  { name: 'Graal', host: 'www.graal.pl', brands: ['graal'], lists: ['https://www.graal.pl/s/products/sitemap.xml'], page: /^\/nasze-produkty\/[^/]+$/ },
  { name: 'Dan Cake', host: 'dancake.pl', brands: ['dan cake'], lists: ['https://dancake.pl/produkty-sitemap.xml'], page: /^\/produkty\/[^/]+\/$/ },
  { name: 'Oskroba', host: 'www.oskroba.pl', brands: ['oskroba'], lists: ['https://www.oskroba.pl/produkty/ciasta-ciasteczka'], page: /^\/produkty\/ciasta-ciasteczka$/, hint: { each: /id="productHolder_\d+"(?:(?!id="productHolder)[\s\S])*?<div class="product_name">([^<]*)/g, ingredients: /id="popover_\d+" class="hide">([\s\S]*?)<\/div>/, size: /<div class="product_description">([^<]*)/ } },
  // Smak is its brand as well, but in the shops that word mostly says what a dessert tastes of.
  { name: 'Prymat', host: 'sklep.prymat.pl', brands: ['prymat', 'kucharek'], lists: ['https://sklep.prymat.pl/sitemap.xml'], page: /^\/[^/]+-\d+(?:-\d+)?-?(?:g|kg)(?:-[^/]+)?\.html$/ },
  { name: 'JBB Bałdyga', host: 'jbb.pl', brands: ['jbb', 'baldyga'], lists: ['https://jbb.pl/product-sitemap.xml'], page: /^\/produkty\/[^/]+\/$/ },
  { name: 'Roleski', host: 'roleski.pl', brands: ['roleski'], lists: ['https://roleski.pl/catalog-sitemap.xml'], page: /^\/product\/[^/]+\/$/ },
  { name: 'Frosta', host: 'www.frosta.pl', brands: ['frosta'], lists: ['https://www.frosta.pl/frosta_product-sitemap.xml'], page: /^\/produkty\/[^/]+\/[^/]+\/$/, hint: { ingredients: /Wszystkie składniki<\/h2>\s*(<ul[\s\S]*?<\/ul>)/ } },
  { name: 'Sonko', host: 'sonko.pl', brands: ['sonko'], lists: ['https://sonko.pl/products-sitemap.xml'], page: /^\/produkty\/[^/%]+\/[^/]+\/$/, pace: 10 },
  { name: 'Suempol', host: 'suempol.pl', brands: ['suempol'], lists: ['https://suempol.pl/wp-sitemap-posts-produkt-1.xml'], page: /^\/produkty\/[^/]+\/$/ },
  { name: 'Jamar', host: 'jamar.pl', brands: ['jamar'], lists: ['https://jamar.pl/produkt-sitemap1.xml'], page: /^\/produkt\/[^/]+\/$/ },
  { name: 'Krakowski Kredens', host: 'krakowskikredens.pl', brands: ['krakowski kredens'], lists: ['https://krakowskikredens.pl/sitemap.xml'], more: /^\/sitemap_products_\d+\.xml/, page: /^\/products\/[^/]+$/, hint: { ingredients: /class="ingredients-copy[^>]*>([\s\S]*?)<\/div>/ } },
  { name: 'Schulstad', host: 'schulstad.pl', brands: ['schulstad'], lists: ['https://schulstad.pl/wbs_product-sitemap.xml'], page: /^\/produkt\/[^/]+\/$/ },
  { name: 'Mosso', host: 'mosso.pl', brands: ['mosso'], lists: ['https://mosso.pl/produkty/'], page: /^\/produkt\/[^/]+\/$/, hint: { name: /<title>([^<|]*?)(?: [-–|][^<]*)?<\/title>/ } }
]

let list = MAKERS
/** Tests have makers of their own. null: the real ones again. */
export function replaceMakers(makers: readonly Maker[] | null): void {
  list = makers ?? MAKERS
}

export const makers = (): readonly Maker[] => list
