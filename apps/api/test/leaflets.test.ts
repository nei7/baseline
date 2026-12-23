/** Leaflets the server loads by itself, from stand-ins for the sites of the chains and for the Claude API. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { type LeafletChain, type Leaflets, type Offer, addDays, newId } from '@baseline/shared'
import { and, eq, isNotNull } from 'drizzle-orm'
import sharp from 'sharp'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { replaceClaude } from '../src/assistant/claude'
import { config } from '../src/config'
import { db } from '../src/db/client'
import { assistantUsage, leafletSettings, offerPictures } from '../src/db/schema'
import { cut, fitted } from '../src/leaflets/picture'
import { forgetPictures, loadDueLeaflets, saveLeafletSettings } from '../src/leaflets/service'
import { sameInPrint, sameOffer } from '../src/leaflets/site'
import { type SiteOffer, dayOfWeek, dinoPlace, dinoProductOn, dinoSize, fetchPage, isDinoFood, leafletsOf, nearest, replaceLeafletSites, siteOffersOf } from '../src/leaflets/sources'
import { pictureAddress, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { replaceGenericFoods } from '../src/offers/products'
import { SEEN_DAYS } from '../src/offers/service'
import { useShopProductsIn, writePicture, writeShopProducts } from '../src/products/file'
import { foods, offers } from '../src/db/schema'
import { type Person, as, createPerson, validProfile } from './helpers'
import { type Block, type Reply, type SentRequest, respond, text } from './setup/claude'
import { DINO, type DinoLeaflet, LIDL_FOOD, PICTURE, dinoList, dinoPage, dinoPageOf, dinoPhoto, dinoProductPage, leafletSites, lidlPage, lidlPart, lidlPhoto, lidlProduct } from './setup/leaflets'
import { PRODUCTS } from './setup/products'
import { shopProduct } from './setup/shop-products'

const TODAY = '2026-12-20'
const NOON = new Date('2026-12-20T11:00:00Z')
const later = (days: number, hours = 0) => new Date(NOON.getTime() + (days * 24 + hours) * 3_600_000)

async function offersOn(site: AsyncIterable<SiteOffer>): Promise<SiteOffer[]> {
  const found: SiteOffer[] = []
  for await (const offer of site) found.push(offer)
  return found
}

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => undefined))
afterEach(() => {
  vi.restoreAllMocks()
  replaceLeafletSites(null)
})

describe('the sites of the chains', () => {
  const listed = (chain: LeafletChain, sites: Record<string, string>) => {
    replaceLeafletSites(leafletSites(sites))
    return leafletsOf(chain, TODAY)
  }

  it('Biedronka: the groceries, with the pictures from its viewer', async () => {
    const url = 'https://www.biedronka.pl/pl/press,id,j49,title,codziennie-niskie-ceny-p-oferta-od-20-12'
    const other = 'https://www.biedronka.pl/pl/press,id,j50,title,swiateczne-wypieki-oferta-od-18-12'
    const image = (name: string) => `https://images.biedronka.cloud/leaflet-prod/${name}.png`
    const viewer = 'd6eadabd-19c9-47b8-a1ba-9146c0029d13'
    const [otherViewer, viewerApi] = ['00000000-0000-4000-8000-000000000050', (id: string) => `https://leaflet-api.prod.biedronka.cloud/api/leaflets/${id}?ctx=web`]
    const pages = (...names: string[]) => JSON.stringify({ images_mobile: names.map((name, page) => ({ page, image: image(name) })) })
    expect(
      await listed('Biedronka', {
        'https://www.biedronka.pl/pl/gazetki': `<a href="${url}#page=1"><a href="${url}"><a href="https://www.biedronka.pl/pl/press,id,j40,title,home-od-5-12"><a href="${other}">`,
        [url]: `<html><head><title>Codziennie niskie ceny P - oferta od 20.12 - Gazetka - Biedronka.pl</title></head><script>window.galleryLeaflet.init("${viewer}");</script>`,
        // Cosmetics are not food, but Magnetic is a chocolate.
        [viewerApi(viewer)]: pages('FOOD_P01', 'GODZINY_OTWARCIA_21', 'FOOD_P02', 'T51C_NONFOOD', 'T52_FOLDER_KOSMETYKI_ONLINE', 'T52_FOLDER_ONLINE_MAGNETIC'),
        [other]: `<script>window.galleryLeaflet.init("${otherViewer}");</script>`,
        [viewerApi(otherViewer)]: pages('WYPIEKI_1')
      })
    ).toEqual([
      { key: 'j49', title: 'Codziennie niskie ceny P - oferta od 20.12', url, validFrom: '2026-12-20', validTo: null, pages: [image('FOOD_P01'), image('FOOD_P02'), image('T52_FOLDER_ONLINE_MAGNETIC')] },
      // Without a title, the words of its address.
      { key: 'j50', title: 'Swiateczne wypieki oferta od 18 12', url: other, validFrom: '2026-12-18', validTo: null, pages: [image('WYPIEKI_1')] }
    ])
  })

  it('Dino: without the pages with alcohol, and without what has ended or ends today', async () => {
    const week = { from: '2026-12-16', to: '2026-12-22' }
    const html = dinoList(
      { id: 383, name: 'Gazetka 51 / 2026', ...week, pages: ['a1', 'alcohol1', 'a2'] },
      { id: 385, name: 'Weekendowe okazje', from: '2026-12-18', to: TODAY, pages: ['w1'] },
      { id: 384, name: 'Wystrzałowo Nowy Rok', ...week, pages: ['f1'] },
      { id: 381, name: 'Katalog', ...week, pages: ['k1'], type: 'alcohol_catalog' }
    )
    expect(await listed('Dino', { [DINO]: html })).toEqual([{ key: '383', title: 'Gazetka 51 / 2026', url: DINO, validFrom: week.from, validTo: week.to, pages: [dinoPage('a1'), dinoPage('a2')] }])
  })

  it('Dino: only the pages whose products it does not name are left for the model', async () => {
    const week = { from: '2026-12-16', to: '2026-12-22' }
    const spots = { food: [{ id: 1, name: 'Majonez dekoracyjny Winiary 0,7l' }], toys: [{ id: 2, name: 'Zabawka pojazd Hot Wheels szt' }] }
    const leaflet = { id: 383, name: 'Gazetka 51 / 2026', ...week, spots }
    expect(await listed('Dino', { [DINO]: dinoList({ ...leaflet, pages: ['food', 'toys', 'cover'] }) })).toMatchObject([{ key: '383', pages: [dinoPage('cover')] }])
    // Everything in it is on the site, which is no reason to say that there are no leaflets.
    expect(await listed('Dino', { [DINO]: dinoList({ ...leaflet, pages: ['food'] }) })).toEqual([])
  })

  it('Dino: the food in its leaflets, each from its own page', async () => {
    const week = { from: '2026-12-16', to: '2026-12-22' }
    const spots = {
      a: [{ id: 1, name: 'Masło' }, { id: 2, name: 'Aromat' }, { id: 3, name: 'Kiełbasa' }, { id: 4, name: 'Zabawka pojazd Hot Wheels szt' }, { id: 5, name: 'Woda' }],
      b: [{ id: 1, name: 'Masło' }, { id: 6, name: 'Ciecz do szyb' }, { id: 7, name: 'Makaron' }],
      alcohol: [{ id: 8, name: 'Likier' }]
    }
    const site = leafletSites({
      [DINO]: dinoList({ id: 383, name: 'Gazetka 51 / 2026', ...week, pages: ['a', 'b', 'alcohol'], spots }, { id: 390, name: 'Gazetka 52 / 2026', from: '2026-12-23', to: '2026-12-29', pages: ['c'], spots: { c: [{ id: 9, name: 'Karp' }] } }),
      [dinoPageOf(1)]: dinoProductPage(1, 'Masło ekstra Łąka 200g', { price: '4.95', oldPrice: '6.79', specialPriceConditions: 'PRZY ZAKUPIE 3 SZTUK', codes: ['2000000000015', '5900000000015'] }),
      [dinoPageOf(2)]: dinoProductPage(2, 'Aromat cytrynowy Emix 15ml mix', { price: '0.64', oldPrice: '1.29', specialPriceConditions: 'PRZY ZAKUPIE 6 SZTUK', xyPromo: '3+3', shelf: ['Artykuły spożywcze', 'Dodatki do ciast'] }),
      [dinoPageOf(3)]: dinoProductPage(3, 'Kiełbasa biała parzona kg BN26', { price: '19.99', unit: 'Kilogramy', shelf: ['Mięso i wędliny', 'Kiełbasy'], codes: ['270604'] }),
      // Nothing says what it costs, and the shelf tells what the name does not.
      [dinoPageOf(5)]: dinoProductPage(5, 'Woda źródlana 1,5l', { price: '' }),
      [dinoPageOf(6)]: dinoProductPage(6, 'Ciecz do szyb 1l', { shelf: ['Chemia', 'Okna'] })
    })
    replaceLeafletSites(site)
    const days = { validFrom: week.from, validTo: week.to }
    const found = await offersOn(siteOffersOf('Dino', TODAY))
    expect(found).toEqual([
      { key: '383:1', url: dinoPageOf(1), photo: dinoPhoto(1), barcode: '5900000000015', draft: { name: 'Masło ekstra Łąka 200g', product: 'masło ekstra łąka', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 495, regularPriceGr: 679, condition: 'przy zakupie 3', ...days } },
      { key: '383:2', url: dinoPageOf(2), photo: dinoPhoto(2), barcode: null, draft: { name: 'Aromat cytrynowy Emix 15ml', product: 'aromat cytrynowy emix', category: 'spices', amount: 15, unit: 'ml', priceGr: 64, regularPriceGr: 129, condition: '3 + 3 gratis', ...days } },
      { key: '383:3', url: dinoPageOf(3), photo: dinoPhoto(3), barcode: null, draft: { name: 'Kiełbasa biała parzona', product: 'kiełbasa biała parzona', category: 'sausages', amount: 1000, unit: 'g', priceGr: 1999, regularPriceGr: null, condition: null, ...days } }
    ])
    // Neither toys and alcohol nor what is to come were asked for. One page was not there.
    expect(site.asked).toEqual([DINO, ...[1, 2, 3, 5, 6, 7].map(dinoPageOf)])

    // What is known needs no page.
    site.asked.length = 0
    expect(await offersOn(siteOffersOf('Dino', TODAY, (key) => key !== '383:3'))).toMatchObject([{ key: '383:3' }])
    expect(site.asked).toEqual([DINO, dinoPageOf(3)])
  })

  it('Netto: the food part in place of the whole, in the days of Poland', async () => {
    const leaflet = (id: string, label: string, tags: string[] = []) => ({ catalog: { id, label, run_from: '2026-12-19T23:00:00+0000', run_till: '2026-12-23T22:59:59+0000', tags }, pages: [{ zoom: `https://image-transformer-api.tjek.com/?u=${id}&s=1` }] })
    const all = [leaflet('a', 'Netto Gazetka T51B 2026'), leaflet('b', 'Netto Gazetka T51B Food 2026'), leaflet('c', 'Netto Gazetka T51B NonFood 2026'), leaflet('d', 'Netto "Gazetka" [1]', ['trade']), leaflet('e', 'Netto oferta', ['restricted'])]
    const data = `1:{"x":"[","leaflets":${JSON.stringify(all)},"more":[]}`
    const html = [data.slice(0, 90), data.slice(90)].map((part) => `<script>self.__next_f.push([1,${JSON.stringify(part)}])</script>`).join('')
    const found = await listed('Netto', { 'https://netto.pl/gazetka-netto/': html })
    expect(found.map(({ key, validFrom, validTo }) => [key, validFrom, validTo])).toEqual([['b', '2026-12-20', '2026-12-23'], ['d', '2026-12-20', '2026-12-23']])
    expect(found[0]!.pages).toEqual(['https://image-transformer-api.tjek.com/?u=b&s=1'])
  })

  it('Stokrotka: the supermarkets, with the days under each name', async () => {
    const at = (name: string) => `https://stokrotka.pl/oferta/gazetki-promocyjne/${name}.html`
    const box = (name: string, days: string) => `<div class="CGP_IMAGE_LIST"><a href="${at(name)}">x</a><p>${days}</p></div>`
    const folder = '/data/domains/1/pl/c_browser_press_online/214/1512/images'
    const pictures = ['0-pustka.jpg', '1-online.jpg', 'm_1-online.jpg', '2-online.jpg'].map((name) => `<img data-src="${folder}/${name}">`).join('')
    expect(
      await listed('Stokrotka', {
        'https://stokrotka.pl/oferta/gazetki-promocyjne/': box('express-1510', 'OD 21-12-2026 DO 28-12-2026') + box('supermarket-1512', 'OD 21-12-2026 DO 28-12-2026') + box('supermarket-1505', 'OD 17-12-2026 DO 19-12-2026'),
        [at('supermarket-1512')]: pictures,
        [at('supermarket-1505')]: pictures
      })
    ).toEqual([{ key: 'supermarket-1512', title: 'Supermarket', url: at('supermarket-1512'), validFrom: '2026-12-21', validTo: '2026-12-28', pages: [`https://stokrotka.pl${folder}/1-online.jpg`, `https://stokrotka.pl${folder}/2-online.jpg`] }])
  })

  it('Aldi: the days from the name of the leaflet, and the large pictures', async () => {
    const tile = (slug: string, title: string) => `{"reference":{"type":"pages","path":"/gazetki/${slug}"},"description":"x","title":"${title}"}`
    const image = 'https://ipaper.ipapercms.dk/aldi-poland/2026/kw52/x_hd65/Image.ashx?PageNumber='
    expect(
      await listed('Aldi', {
        'https://www.aldi.pl/gazetki.html': [tile('2026_cw52_mo_promotion_26k52g01', '21-23.12 Pełna oferta'), tile('2026_cw51_mo_promotion_26k51g01', 'Pełna oferta'), tile('2026_cw52_we_promotion_non-food_26k52g02', 'Tekstylia'), tile('24k32g07', 'Przepisy')].join(','),
        'https://www.aldi.pl/gazetki/2026_cw52_mo_promotion_26k52g01.html': `"${image}1" "${image}2" "${image}1"`
      })
    ).toEqual([{ key: '2026_cw52_mo_promotion_26k52g01', title: 'Pełna oferta', url: 'https://www.aldi.pl/gazetki/2026_cw52_mo_promotion_26k52g01.html', validFrom: '2026-12-21', validTo: '2026-12-23', pages: [`${image}1&ImageType=Zoom`, `${image}2&ImageType=Zoom`] }])
  })

  it('POLOmarket: as many pages as its viewer links to', async () => {
    const url = 'https://gazetki.polomarket.pl/gazetki/oferta-od-16-12-id-143594/'
    const entry = (name: string, link: string, days: string) => `{id:1,name:"${name}",image:"x",imageAlt:b,link:"${link.replaceAll('/', '\\u002F')}",availabilityDateRange:${days},alcohol:a}`
    const found = await listed('POLOmarket', {
      'https://polomarket.pl/gazetka': entry('Gazetka POLOmarket', url, '"16.12 - 22.12"') + entry('Katalog alkoholi', 'https://gazetki.polomarket.pl/gazetki/katalog-alkoholi-24-2026/', 'an'),
      [url]: '<a href="./2/">2</a><a href="./3/">3</a>'
    })
    expect(found).toMatchObject([{ title: 'Gazetka POLOmarket', validFrom: '2026-12-16', validTo: '2026-12-22' }])
    expect(found[0]!.pages).toHaveLength(3)
    expect(found[0]!.pages[2]).toBe(`${url}files/assets/common/page-html5-substrates/page0003_4.jpg`)
  })

  it('Lidl: every leaflet but the catalogues, without the pages that sell nothing or no groceries', async () => {
    const link = (slug: string) => `<a href="https://www.lidl.pl/l/pl/gazetki/${slug}/ar/0?_ab=1" class="flyer"></a>`
    const image = (name: string) => `https://imgproxy.leaflets.schwarz/${name}/rs:fit:1200:1200:1/g:no/x.jpg`
    const page = (name: string, altText: string | null) => ({ image: image(name), zoom: image(`${name}-large`), altText })
    const pages = [
      page('a', 'Promocja na masło ekstra oraz jaja.'),
      page('b', 'Porównanie cen soku w sklepach Lidl i Biedronka.'),
      page('c', 'Oferta promocyjna na piwa w butelkach i puszkach.'),
      page('d', 'Oferta narzędzi warsztatowych, w tym wiertarka Parkside.'),
      page('e', 'Porównanie cenowe i oferta na pierogi Chef Select.'),
      page('f', 'Promocja na kosmetyki Nivea oraz piwo Lech w ofercie wielosztukowej.'),
      page('g', null),
      page('h', 'Promocja na karmę i przysmaki dla kotów oraz żwirek.'),
      page('i', 'Oferta pieluszek i chusteczek nawilżanych dla dzieci.'),
      page('j', 'Promocja na ser gouda oraz karmę dla psów.')
    ]
    const every = [page('k', 'Grafika informująca o niskich cenach każdego dnia.'), page('l', 'Oferta promocyjna na środki do prania tkanin.'), page('m', 'Promocja na mleko, jogurty i masło.')]
    const flyer = (slug: string, leaflet: object) => ({ [`https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=${slug}&region_id=0`]: JSON.stringify({ success: true, flyer: leaflet }) })
    const [slug, cheap] = ['gazetka-21-12-pon-kw52', 'rewolucja-cenowa-oszczedzaj-kazdego-dnia-13122026']
    expect(
      await listed('Lidl', {
        'https://www.lidl.pl/c/nasze-gazetki/s10008614': [slug, slug, 'gazetka-21-12-katalog-kw52', 'katalog-alkoholi-i-win-katalog-od-11-12', cheap, 'katalog-zabawek-kw51'].map(link).join(''),
        ...flyer(slug, { id: '01a289b8', name: 'Gazetka', title: '21.12', offerStartDate: '2026-12-21', offerEndDate: '2026-12-24', pages }),
        ...flyer(cheap, { id: '5c0ffee1', name: 'Rewolucja cenowa!', title: 'Każdego dnia tanio!', offerStartDate: '2026-12-13', offerEndDate: '2027-01-31', pages: every })
      })
    ).toEqual([
      { key: '01a289b8', title: 'Gazetka 21.12', url: `https://www.lidl.pl/l/pl/gazetki/${slug}/ar/0`, validFrom: '2026-12-21', validTo: '2026-12-24', pages: ['a', 'e', 'f', 'g', 'j'].map(image) },
      { key: '5c0ffee1', title: 'Rewolucja cenowa! Każdego dnia tanio!', url: `https://www.lidl.pl/l/pl/gazetki/${cheap}/ar/0`, validFrom: '2026-12-13', validTo: '2027-01-31', pages: [image('m')] }
    ])
  })

  it('Lidl: the food on offer on its site, with the price a person pays', async () => {
    const site = leafletSites({
      [LIDL_FOOD]: lidlPage(
        lidlProduct('1', 'Masło "ekstra" 83%', { brand: 'PILOS', plus: true, highlight: '-60% przy zakupie 2', price: { price: 1.99, oldPrice: 4.99, basePrice: { text: 'Cena przed obniżką/cena poza promocją: 4,99/opak. * cena za 1 opak. przy zakupie 3 opak.' } } }),
        lidlProduct('2', 'Twaróg', { plus: true, highlight: '1 + 1 gratis', price: { price: 9.79, packaging: { text: '1 kg' } } }),
        lidlProduct('3', 'Pomarańcze, XXL, luzem', { category: 'Owoce i warzywa/Owoce', price: { price: 6.99, oldPrice: 8.99, basePrice: { text: 'Najniższa cena z 30 dni przed obniżką: 8,99' }, packaging: { text: '1 kg' } }, storeEndDate: 1797893999 }),
        lidlProduct('4', 'Coca-Cola', { category: 'Napoje/Napoje bezalkoholowe', price: { price: 23.96, packaging: { text: 'Czterosztuk, 4 x 1,5 L' } } }),
        lidlProduct('5', 'Karma', { category: 'Artykuły dla zwierząt/Karma dla kotów' }),
        lidlProduct('6', 'Wino', { category: 'Napoje/Wino' }),
        lidlProduct('7', 'Bez końca', { price: { endDate: undefined } }),
        lidlProduct('8', 'Skończone', { storeStartDate: 1797200000, price: { endDate: '2026-12-19T22:59:59Z' } })
      ),
      // The same one stands on several pages.
      'https://www.lidl.pl/h/owoce-i-warzywa/h10071012': lidlPage(lidlProduct('4', 'Coca-Cola', { category: 'Napoje/Napoje bezalkoholowe', price: { price: 23.96, packaging: { text: 'Czterosztuk, 4 x 1,5 L' } } }))
    })
    replaceLeafletSites(site)
    const days = { validFrom: '2026-12-21', validTo: '2026-12-23' }
    const found = await offersOn(siteOffersOf('Lidl', TODAY))
    expect(found.map(({ draft }) => draft)).toEqual([
      { name: 'PILOS Masło "ekstra" 83%', product: 'masło "ekstra" 83%', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 199, regularPriceGr: 499, condition: 'przy zakupie 3, z aplikacją Lidl Plus', ...days },
      { name: 'Twaróg', product: 'twaróg', category: 'dairy_eggs', amount: 1000, unit: 'g', priceGr: 489, regularPriceGr: 979, condition: '1 + 1 gratis, z aplikacją Lidl Plus', ...days },
      { name: 'Pomarańcze, XXL, luzem', product: 'pomarańcze', category: 'fruits', amount: 1000, unit: 'g', priceGr: 699, regularPriceGr: null, condition: null, ...days, validTo: '2026-12-21' },
      { name: 'Coca-Cola', product: 'coca-cola', category: 'beverages', amount: 6000, unit: 'ml', priceGr: 2396, regularPriceGr: null, condition: null, ...days }
    ])
    expect(found[0]).toMatchObject({ key: '1:2026-12-23', url: 'https://www.lidl.pl/p/x/p1', photo: lidlPhoto('1') })
    // Nothing says that there is more in any of the lists.
    for (const url of site.asked) expect(url).not.toMatch(/[?]/)
    replaceLeafletSites(leafletSites({ [LIDL_FOOD]: '<html>Nowa strona</html>' }))
    await expect(offersOn(siteOffersOf('Lidl', TODAY))).rejects.toThrow('no offers')
  })

  it('Lidl: a longer list part by part, until all of it is read or a part is empty', async () => {
    const [butter, tea, honey] = ['Masło', 'Herbata', 'Miód'].map((title, at) => lidlProduct(String(at + 1), title))
    const second = `${LIDL_FOOD}?offset=2`
    const lists = async (parts: Record<string, string>) => {
      const site = leafletSites(parts)
      replaceLeafletSites(site)
      const found = await offersOn(siteOffersOf('Lidl', TODAY))
      return [found.map(({ draft }) => draft.name), site.asked.filter((url) => url.startsWith(LIDL_FOOD))]
    }
    expect(await lists({ [LIDL_FOOD]: lidlPart(3, butter!, tea!), [second]: lidlPart(3, honey!) })).toEqual([['Masło', 'Herbata', 'Miód'], [LIDL_FOOD, second]])
    // One went off the list in the meantime.
    expect(await lists({ [LIDL_FOOD]: lidlPart(3, butter!, tea!), [second]: '<html>' })).toEqual([['Masło', 'Herbata'], [LIDL_FOOD, second]])
    expect(await lists({ [LIDL_FOOD]: lidlPart(2, butter!, tea!) })).toEqual([['Masło', 'Herbata'], [LIDL_FOOD]])
  })

  describe('Dino: a product', () => {
    const page = (name: string, shelf: [string, string] | null = null, alcohol = false) => dinoProductOn(dinoProductPage(1, name, { shelf, alcohol }))!
    const isFood = (name: string, shelf: [string, string] | null = null, alcohol = false) => isDinoFood(page(name, shelf, alcohol))

    it('is food by the part of the shop, where the page names one', () => {
      expect(isFood('Zawieszka z piernika', ['Artykuły spożywcze', 'Pierniki'])).toBe(true)
      // The shop writes one of its parts with a sign nobody sees.
      expect(isFood('Napój chmielowy 0%', ['Bezalkoholowe\u200B', 'Piwa 0%'])).toBe(true)
      expect(isFood('Miś 35cm', ['Artykuły przemysłowe', 'AGD drewniane'])).toBe(false)
      expect(isFood('Tonik na serce 1l', ['Chemia i kosmetki', 'Farmaceutyki pozostałe'])).toBe(false)
      expect(isFood('Bajka o misiu', ['', 'Książki'])).toBe(false)
      expect(isFood('Bagietka z masłem', ['', 'Bagietki piec'])).toBe(true)
      expect(isFood('Napój 0,5l', ['Wody, Napoje, Soki', 'Napoje'], true)).toBe(false)
    })

    it('is food by its name, where the page names no part', () => {
      const food = ['Płynne białka jaj', 'Karmazyn filet', 'Papier ryżowy 200g', 'Kubki waflowe', 'Kwiat lipy 50g', 'Bukiet warzyw', 'Deska serów 200g', 'Figurka mikołaj 60g', 'Zestaw miodów 4x40g', 'Granat', 'Nasiona chia 200g', 'Napój energetyczny 250ml']
      const other = ['Płyn do szyb 1l', 'Karma dla psa 1kg', 'Papier toalet. 8szt', 'Kubki papierowe 10szt', 'Kwiat storczyk szt', 'Masz. do golenia 5szt', 'Deska drewniana 35cm', 'Zestaw kokard', 'Łyżki wielokrotnego użytku', 'Gra planszowa', 'Nasiona słonecznika dla ptaków 1kg', 'Korektor Gryzmaki 5mm']
      expect(food.filter((name) => !isFood(name))).toEqual([])
      expect(other.filter((name) => isFood(name))).toEqual([])
    })

    it('has a category by its shelf, and by its name where that says nothing', () => {
      const place = (name: string, shelf: [string, string] | null = null) => Object.values(dinoPlace(page(name, shelf)))
      expect(place('Kiełbasa zwyczajna')).toEqual(['sausages', 'meat'])
      expect(place('Szynka wieprzowa z kością')).toEqual(['pork', 'meat'])
      expect(place('Maliny mrożone 500g')).toEqual(['fruits', 'frozen'])
      expect(place('Nektarynka')).toEqual(['fruits', 'produce'])
      expect(place('Bulion wołowy 120g')).toEqual(['soups_sauces', 'seasoning'])
      expect(place('Makaron świderki 500g')).toEqual(['grains', 'dry'])
      expect(place('Cokolwiek 100g')).toEqual([null, 'other'])
      // Nuts lie with dried fruit, and a shelf nobody has seen yet is most likely of sweets.
      expect(place('Orzech laskowy w łupinie', ['Warzywa i owoce', 'Owoce suszone'])).toEqual(['nuts_seeds', 'dry'])
      expect(place('Panier do ryb 300g', ['Artykuły spożywcze', 'Panierki'])).toEqual(['grains', 'dry'])
      expect(place('Pychotka 100g', ['Artykuły spożywcze', 'Nowości'])).toEqual(['sweets', 'sweets'])
      // Shrimps are no fruit, though their shelf is called "fruits of the sea".
      expect(place('Krewetki 700g', ['Lody i mrożonki', 'Owoce morza'])).toEqual(['fish', 'frozen'])
      expect(place('Mieszanka 450g', ['Lody i mrożonki', 'Owoce mrożone'])).toEqual(['fruits', 'frozen'])
    })

    it('is weighed when its name says so, not when it has a size in kilograms', () => {
      expect(['Ryż biały 1,1 kg', 'Pomelo kg', 'Ser gouda luz 1kg'].map((name) => dinoSize(page(name)).loose)).toEqual([false, true, true])
    })

    it('has as many pieces as its name says, unless that is how many go to a pound', () => {
      expect(dinoSize(page('Krewetki bez ogona 40-60szt 778/700g'))).toMatchObject({ amount: 700, unit: 'g' })
      expect(dinoSize(page('Bułki mleczne 6szt'))).toMatchObject({ amount: 6, unit: 'piece' })
    })
  })

  it('are reported when nothing is found on them', async () => {
    await expect(listed('Dino', { [DINO]: '<html>Nowa strona</html>' })).rejects.toThrow('no data')
    replaceLeafletSites(leafletSites({ [DINO]: dinoList({ id: 1, name: 'Gazetka', from: TODAY, to: '2026-12-23', pages: ['a'] }) }))
    await expect(offersOn(siteOffersOf('Dino', TODAY))).rejects.toThrow('no products')
    await expect(listed('Stokrotka', { 'https://stokrotka.pl/oferta/gazetki-promocyjne/': '<html></html>' })).rejects.toThrow('no leaflets')
  })

  it('never send the server anywhere else', async () => {
    const away = 'https://169.254.169.254/latest/meta-data'
    const site = leafletSites({ [dinoPage('a')]: () => new Response(null, { status: 302, headers: { location: away } }), [dinoPage('b')]: '<html>', [dinoPage('c')]: () => new Response(null, { status: 302, headers: { location: dinoPage('d') } }), [dinoPage('d')]: PICTURE, [dinoPage('e')]: () => new Response(null, { status: 301, headers: { location: dinoPage('d').replace('https:', 'http:') } }) })
    replaceLeafletSites(site)
    await expect(fetchPage('Dino', away)).rejects.toThrow('not a host')
    await expect(fetchPage('Dino', 'http://marketdino.pl/')).rejects.toThrow('not a host')
    await expect(fetchPage('Dino', dinoPage('a'))).rejects.toThrow('not a host')
    await expect(fetchPage('Dino', dinoPage('b'))).rejects.toThrow('not a picture')
    expect(await fetchPage('Dino', dinoPage('c'))).toEqual({ type: 'image/png', data: PICTURE.toString('base64'), size: { width: 1, height: 1 } })
    // Nor in the open, where a site sends there and back.
    expect(await fetchPage('Dino', dinoPage('e'))).toMatchObject({ type: 'image/png' })
    expect(site.asked.filter((url) => !url.startsWith('https:'))).toEqual([])
    expect(site.asked).not.toContain(away)
  })

  it('give days without a year, and weeks', () => {
    expect([nearest(TODAY, '2', '1'), nearest('2027-01-02', '28', '12'), nearest(TODAY, '31', '2')]).toEqual(['2027-01-02', '2026-12-28', null])
    expect([dayOfWeek('2026', '52', 'mo'), dayOfWeek('2026', '01', 'th'), dayOfWeek('2027', '01', 'mo')]).toEqual(['2026-12-21', '2026-01-01', '2027-01-04'])
  })
})

/** A white page with one red product on it. */
const RED = { left: 100, top: 200, right: 300, bottom: 400 }
const drawn = (width = 800, height = 1000) =>
  sharp({ create: { width, height, channels: 3, background: 'white' } })
    .composite([{ input: { create: { width: 200, height: 200, channels: 3, background: 'red' } }, left: RED.left, top: RED.top }])
    .png()
    .toBuffer()
const colourAt = async (webp: Buffer, x: number, y: number) => [...(await sharp(webp).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer())].map((value) => Math.round(value / 255))

describe('a picture of an offer', () => {
  it('is the place the model named, with room around it, for it often names too small a place', async () => {
    const page = await fitted(await drawn(), 'image/png')
    expect(page.size).toEqual({ width: 800, height: 1000 })
    const webp = (await cut(page, RED))!
    // A quarter of the side of the place on every side.
    expect(await sharp(webp).metadata()).toMatchObject({ format: 'webp', width: 300, height: 300 })
    expect([await colourAt(webp, 60, 60), await colourAt(webp, 240, 240), await colourAt(webp, 40, 40), await colourAt(webp, 260, 260)]).toEqual([[1, 0, 0], [1, 0, 0], [1, 1, 1], [1, 1, 1]])
  })

  it('is near to square, also at the edge of the page', async () => {
    const page = await fitted(await drawn(), 'image/png')
    // The left side of the red square, 40 × 200: 140 × 300 with the room around it, then made wider.
    const narrow = (await cut(page, { left: 100, top: 200, right: 140, bottom: 400 }))!
    expect(await sharp(narrow).metadata()).toMatchObject({ width: 225, height: 300 })
    expect([await colourAt(narrow, 100, 60), await colourAt(narrow, 80, 60)]).toEqual([[1, 0, 0], [1, 1, 1]])
    // What does not fit on the left goes to the right.
    const atEdge = (await cut(page, { left: 0, top: 200, right: 40, bottom: 400 }))!
    expect(await sharp(atEdge).metadata()).toMatchObject({ width: 225, height: 300 })
    expect(await colourAt(atEdge, 120, 60)).toEqual([1, 0, 0])
  })

  it('is at most 480 pixels large, and never outside the page', async () => {
    const page = await fitted(await drawn(), 'image/png')
    expect(await sharp((await cut(page, { left: -50, top: 100, right: 5000, bottom: 5000 }))!).metadata()).toMatchObject({ width: 384, height: 480 })
    for (const wrong of [{ ...RED, right: 90 }, { ...RED, bottom: 210 }, { left: 900, top: 0, right: 1200, bottom: 300 }, { left: 780, top: 0, right: 1200, bottom: 300 }, { ...RED, left: Number.NaN }]) expect(await cut(page, wrong)).toBeNull()
  })

  it('counts the same pixels as the model, which makes a page that is too large smaller', async () => {
    const { type, size, data } = await fitted(await drawn(1786, 2467), 'image/png')
    expect(type).toBe('image/jpeg')
    expect(Math.ceil(size.width / 28) * Math.ceil(size.height / 28)).toBeLessThanOrEqual(4784)
    expect(size.width / size.height).toBeCloseTo(1786 / 2467, 2)
    expect(size.width).toBeGreaterThan(1550)
    expect(await sharp(Buffer.from(data, 'base64')).metadata()).toMatchObject({ format: 'jpeg', ...size })
    expect((await fitted(await drawn(400, 4000), 'image/png')).size.height).toBeLessThanOrEqual(2576)
  })

  it('is made lighter when it is too heavy for the API, at the same size', async () => {
    const noise = await sharp(Buffer.from(Array.from({ length: 1146 * 1800 * 3 }, (_, at) => (at * 2654435761) % 251)), { raw: { width: 1146, height: 1800, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer()
    expect(noise.length).toBeGreaterThan(3_700_000)
    const { type, size, data } = await fitted(noise, 'image/png')
    expect([type, size]).toEqual(['image/jpeg', { width: 1146, height: 1800 }])
    expect(Buffer.from(data, 'base64').length).toBeLessThan(3_700_000)
  })
})

// ---- rounds -----------------------------------------------------------------------------------

const printed = { name: 'Masło ekstra Łąka', product: 'masło', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 499, regularPriceGr: null, condition: null, validFrom: null, validTo: null }
const answer = (...read: unknown[]): Reply => ({ content: [text(JSON.stringify({ offers: read }))] })

const isMatching = (request: SentRequest) => JSON.stringify(request.system).includes('You match offers')
const chose = (...matches: { offer: number, candidate: string | null }[]): Reply => ({ content: [text(JSON.stringify({ matches }))] })

/** Every page has another one: what is printed twice is one offer. */
const KINDS = ['Łąka', 'Zagroda', 'Dolina', 'Polana', 'Obora']

describe('a round', () => {
  /** Of pages; the questions which product an offer is go to `matchRequests`. */
  let requests: SentRequest[] = []
  let replies: ((request: SentRequest) => Reply | Promise<Reply>) = () => answer(printed)
  let matchRequests: SentRequest[] = []
  let matching: ((request: SentRequest) => Reply) = () => chose()
  let person: Person

  beforeEach(async () => {
    requests = []
    matchRequests = []
    replies = () => answer({ ...printed, name: `Masło ekstra ${KINDS[requests.length - 1]}` })
    matching = () => chose()
    const stand: typeof fetch = async (_, init) => {
      const request = JSON.parse(String(init?.body)) as SentRequest
      if (isMatching(request)) {
        matchRequests.push(request)
        return respond(request, matching(request))
      }
      requests.push(request)
      return respond(request, await replies(request))
    }
    replaceClaude(new Anthropic({ apiKey: 'stand-in', fetch: stand, maxRetries: 0 }))
    // Nothing to choose from, unless a test says otherwise: then the model is asked only for pages.
    replaceProductCatalog({ ...PRODUCTS, products: [] })
    replaceGenericFoods([])
    await db.delete(leafletSettings)
    person = await createPerson()
  })
  afterEach(() => {
    replaceClaude(null)
    replaceProductCatalog(null)
    replaceGenericFoods(null)
  })

  const WEEK: DinoLeaflet = { id: 383, name: 'Gazetka 51', from: '2026-12-16', to: '2026-12-22', pages: ['p1', 'p2'] }
  /** Dino names the products on nearly all of its pages. Here on one more, whose only product is not on the site any more. */
  const serve = (leaflets: DinoLeaflet[], more: Parameters<typeof leafletSites>[0] = {}) => {
    const pages = Object.fromEntries(leaflets.flatMap(({ pages }) => pages.map((page) => [dinoPage(page), PICTURE])))
    const named = leaflets.map((leaflet) => ({ ...leaflet, pages: [...leaflet.pages, 'named'], spots: { named: [{ id: 1, name: 'Masło' }], ...leaflet.spots } }))
    const site = leafletSites({ [DINO]: dinoList(...named), ...pages, ...more })
    replaceLeafletSites(site)
    return site
  }
  const switchOn = (chains: LeafletChain[] = ['Dino'], everyDays = 2, now = NOON) => saveLeafletSettings(person.id, { on: true, everyDays, chains }, now)
  const state = async () => (await db.select().from(leafletSettings).where(eq(leafletSettings.userId, person.id)))[0]!
  const saved = async () => ((await (await as(person).get(`/api/v1/offers?date=${TODAY}`)).json()) as { items: Offer[] }).items
  const run = (now = NOON) => loadDueLeaflets(() => now)

  it('reads what is new, marks it as not checked, and comes back after the chosen days', async () => {
    serve([WEEK])
    expect(await run()).toBe(0)
    await switchOn()
    expect(await run()).toBe(1)
    expect(await saved()).toMatchObject([1, 2].map(() => ({ chain: 'Dino', product: 'masło', validFrom: WEEK.from, validTo: WEEK.to, leafletUrl: DINO })))
    expect(await state()).toMatchObject({ lastAt: NOON, nextAt: later(2), leaseUntil: null, problem: null, unreachable: [] })

    // The model gets the page and the date, and nothing about the person.
    const [image, words] = requests[0]!.messages[0]!.content as Block[]
    expect(image).toMatchObject({ source: { media_type: 'image/png', data: PICTURE.toString('base64') } })
    expect(words).toEqual(text(`Today is ${TODAY}. The page is 1 × 1 pixels. List the offers on this page.`))
    for (const secret of [person.id, person.email, person.name]) expect(JSON.stringify(requests)).not.toContain(secret)

    // Not yet, and then only the page that was added.
    expect(await run(later(1, 23))).toBe(0)
    serve([{ ...WEEK, to: '2026-12-29', pages: ['p1', 'p2', 'p3'] }])
    expect(await run(later(2))).toBe(1)
    expect(requests).toHaveLength(3)
    expect(await saved()).toHaveLength(3)
    expect((await db.select().from(assistantUsage).where(eq(assistantUsage.userId, person.id))).map(({ feature }) => feature)).toEqual(Array(3).fill('leaflets_auto'))
  })

  it('leaves alone what the person changed or removed', async () => {
    serve([WEEK])
    await switchOn()
    await run()
    const [first, second] = await saved()
    const { id, leafletUrl: _, createdAt: __, hasPicture: ___, matched: ____, ...offer } = first!
    expect((await as(person).put('/api/v1/offers', { items: [{ id, offer: { ...offer, priceGr: 599 } }] })).status).toBe(200)
    await as(person).delete(`/api/v1/offers/${second!.id}`)
    expect(await saved()).toMatchObject([{ id, priceGr: 599, leafletUrl: null }])
  })

  it('saves what is printed twice only once, with the picture of any of its pages', async () => {
    const offer = (name: string, more: object = {}) => ({ ...printed, name, box: null, ...more })
    const pages: Record<string, unknown[]> = {
      p1: [offer('Banan na wagę'), offer('Mleko 2%'), offer('Mleko 3,2%'), offer('Kiwi'), offer('Kiwi')],
      p2: [offer('Banany na wagę', { box: RED }), offer('Banan na wagę', { priceGr: 599 })],
      p3: [offer('Banany', { box: RED }), offer('Kiwi', { box: RED })]
    }
    const load = async (names: string[], now = NOON) => {
      const left = [...names]
      serve([{ ...WEEK, to: '2026-12-29', pages: Object.keys(pages).slice(0, Object.keys(pages).indexOf(names.at(-1)!) + 1) }], { [dinoPage('p2')]: await drawn(), [dinoPage('p3')]: await drawn() })
      replies = () => answer(...pages[left.shift()!]!)
      await run(now)
      expect(left).toEqual([])
      return (await saved()).map(({ name, priceGr, hasPicture }) => [name, priceGr, hasPicture]).sort()
    }
    await switchOn()
    const rest = [['Banan na wagę', 499, true], ['Banan na wagę', 599, false]]
    expect(await load(['p1', 'p2'])).toEqual([...rest, ['Kiwi', 499, false], ['Mleko 2%', 499, false], ['Mleko 3,2%', 499, false]])

    // Another page does not bring back what the person removed.
    await as(person).delete(`/api/v1/offers/${(await saved()).find(({ name }) => name === 'Kiwi')!.id}`)
    expect(await load(['p3'], later(2))).toEqual([...rest, ['Mleko 2%', 499, false], ['Mleko 3,2%', 499, false]])
    expect(await db.$count(offerPictures, eq(offerPictures.userId, person.id))).toBe(1)
  })

  it('keeps what an offer looks like, as long as there is an offer', async () => {
    serve([{ ...WEEK, pages: ['p1'] }], { [dinoPage('p1')]: await drawn() })
    replies = () => answer({ ...printed, box: RED }, { ...printed, name: 'Bez zdjęcia', box: null }, { ...printed, name: 'Nie tam', box: { ...RED, right: 0 } }, { ...printed, name: 'Skończona', validTo: '2026-12-18', box: RED })
    await switchOn()
    await run()
    const system = JSON.stringify(requests[0]!.system)
    expect(system).toContain('in pixels from the top left corner')

    const offers = await saved()
    expect(Object.fromEntries(offers.map(({ name, hasPicture }) => [name, hasPicture]))).toEqual({ [printed.name]: true, 'Bez zdjęcia': false, 'Nie tam': false })
    const shown = offers.find(({ hasPicture }) => hasPicture)!
    const look = (id: string) => as(person).get(`/api/v1/offers/${id}/picture`)
    const response = await look(shown.id)
    expect([response.status, response.headers.get('content-type'), response.headers.get('cache-control')]).toEqual([200, 'image/webp', 'private, max-age=604800, immutable'])
    expect(await colourAt(Buffer.from(await response.arrayBuffer()), 110, 110)).toEqual([1, 0, 0])
    expect((await look(offers.find(({ name }) => name === 'Bez zdjęcia')!.id)).status).toBe(404)

    // Corrected by the person it is the same product, and looks the same. It belongs to the shop, so it is not in the copy of their data.
    const { id, leafletUrl: _, createdAt: __, hasPicture: ___, matched: ____, ...offer } = shown
    expect(await (await as(person).put('/api/v1/offers', { items: [{ id, offer: { ...offer, priceGr: 599 } }] })).json()).toMatchObject({ items: [{ id, hasPicture: true, leafletUrl: null }] })
    expect(((await (await as(person).get('/api/v1/me/export')).json()) as { tables: object }).tables).not.toHaveProperty('offer_pictures')

    const left = () => db.$count(offerPictures, eq(offerPictures.userId, person.id))
    await forgetPictures(new Date('2026-12-23T12:00:00Z'))
    expect(await left()).toBe(1)
    await as(person).delete(`/api/v1/offers/${id}`)
    expect((await look(id)).status).toBe(404)
    await forgetPictures(new Date('2026-12-23T12:00:00Z'))
    expect(await left()).toBe(0)
  })

  describe('takes what the site of a chain gives', () => {
    const slug = 'gazetka-21-12-pon-kw52'
    const leafletPage = 'https://imgproxy.leaflets.schwarz/a.jpg'
    const lidl = async (products: object[], more: Parameters<typeof leafletSites>[0] = {}) => {
      const site = leafletSites({
        [LIDL_FOOD]: lidlPage(...products),
        [lidlPhoto('1')]: await drawn(),
        [lidlPhoto('2')]: await drawn(),
        'https://www.lidl.pl/c/nasze-gazetki/s10008614': `<a href="https://www.lidl.pl/l/pl/gazetki/${slug}/ar/0">`,
        [`https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=${slug}&region_id=0`]: JSON.stringify({ flyer: { id: 'f', name: 'Gazetka', title: '21.12', offerStartDate: '2026-12-21', offerEndDate: '2026-12-23', pages: [{ image: leafletPage }] } }),
        [leafletPage]: PICTURE,
        ...more
      })
      replaceLeafletSites(site)
      return site
    }
    const butter = lidlProduct('1', 'Masło ekstra', { brand: 'PILOS' })
    const tea = lidlProduct('2', 'Herbata', { category: 'Kawa, herbata i kakao' })

    it('without the model, with photographs, and not a second time from the leaflet', async () => {
      const site = await lidl([butter, tea])
      replies = () => answer({ ...printed, name: 'Masło ekstra Pilos' }, { ...printed, name: 'Ser gouda', product: 'ser gouda' })
      await switchOn(['Lidl'])
      await run()
      const found = await saved()
      expect(found.map(({ name, hasPicture, leafletUrl }) => [name, hasPicture, leafletUrl]).sort()).toEqual([
        ['Herbata', true, 'https://www.lidl.pl/p/x/p2'],
        ['PILOS Masło ekstra', true, 'https://www.lidl.pl/p/x/p1'],
        ['Ser gouda', false, `https://www.lidl.pl/l/pl/gazetki/${slug}/ar/0`]
      ])
      expect(await state()).toMatchObject({ unreachable: [], problem: null })

      // Next time nothing is saved twice, and what was removed stays away.
      await as(person).delete(`/api/v1/offers/${found.find(({ name }) => name === 'Herbata')!.id}`)
      await run(later(2))
      expect(await saved()).toHaveLength(2)
      expect(site.asked.filter((url) => url === lidlPhoto('1'))).toHaveLength(1)
    })

    it('of Dino, each from its own page, which is not asked for again', async () => {
      const [butter, bread] = ['Masło ekstra 200g', 'Chleb żytni 500g']
      const site = serve([{ ...WEEK, pages: [], spots: { named: [{ id: 1, name: butter }, { id: 2, name: bread }, { id: 3, name: 'Ser' }] } }], {
        [dinoPageOf(1)]: dinoProductPage(1, butter, { price: '4.95', oldPrice: '6.79', specialPriceConditions: 'PRZY ZAKUPIE 3 SZTUK' }),
        [dinoPageOf(2)]: dinoProductPage(2, bread, { shelf: ['Pieczywo', 'Chleby'] }),
        [dinoPhoto(1)]: await drawn(),
        [dinoPhoto(2)]: await drawn()
      })
      await switchOn(['Dino'])
      await run()
      const found = await saved()
      expect(found.map(({ name, priceGr, condition, hasPicture, leafletUrl }) => [name, priceGr, condition, hasPicture, leafletUrl]).sort()).toEqual([
        [bread, 499, null, true, dinoPageOf(2)],
        [butter, 495, 'przy zakupie 3', true, dinoPageOf(1)]
      ])
      // Nothing is left for the model, and nothing is wrong with that.
      expect(requests).toHaveLength(0)
      expect(await state()).toMatchObject({ unreachable: [], problem: null })

      await as(person).delete(`/api/v1/offers/${found.find(({ name }) => name === bread)!.id}`)
      site.asked.length = 0
      await run(later(1, 23.9))
      await run(later(2))
      expect(await saved()).toHaveLength(1)
      // The one that was not there is looked for again.
      expect(site.asked.filter((url) => url.includes('/produkt/'))).toEqual([dinoPageOf(3)])
    })

    it('also when the money has ended', async () => {
      await lidl([butter])
      await db.insert(assistantUsage).values({ messageId: newId(), userId: person.id, feature: 'leaflets_auto', model: 'x', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicroUsd: 100_000_000, createdAt: NOON })
      await switchOn(['Lidl'])
      await run()
      expect(requests).toHaveLength(0)
      expect(await saved()).toMatchObject([{ name: 'PILOS Masło ekstra', hasPicture: true }])
      expect(await state()).toMatchObject({ problem: 'budget' })
    })

    it('and gives its photograph to the offer a leaflet already had', async () => {
      await lidl([])
      replies = () => answer({ ...printed, name: 'Masło ekstra Pilos' })
      await switchOn(['Lidl'])
      await run()
      expect(await saved()).toMatchObject([{ hasPicture: false }])
      // Without its offers the site has changed: the leaflet was read all the same.
      expect(await state()).toMatchObject({ unreachable: ['Lidl'], problem: null })
      await lidl([butter])
      await run(later(2))
      expect(await saved()).toMatchObject([{ name: 'Masło ekstra Pilos', hasPicture: true }])
    })

    it('and the page and the size of its product, when the site has no other product it could be', async () => {
      const read = (name: string, priceGr: number, size = {}) => ({ ...printed, name, priceGr, box: null, ...size })
      serve([{ ...WEEK, pages: ['p1'] }])
      replies = () => answer(read('Agro Rydzyna Kiełbasa Krakowska', 3299), read('Aromat Emix różne rodzaje', 129), read('Ser gouda', 1999), read('Szynka Wykwintna', 3699), read('Sok jabłkowy Tymbark', 275, { amount: 3000, unit: 'ml' }))
      await switchOn(['Dino'], 1)
      await run()
      // The person has checked one of them.
      const ham = (await saved()).find(({ name }) => name === 'Szynka Wykwintna')!
      const { id, leafletUrl: _, createdAt: __, hasPicture: ___, matched: ____, ...checked } = ham
      expect((await as(person).put('/api/v1/offers', { items: [{ id, offer: checked }] })).status).toBe(200)

      const products: [number, string, string][] = [[2, 'Kiełbasa Krakowska', '32.99'], [3, 'Aromat cytrynowy Emix 15ml', '1.29'], [4, 'Aromat waniliowy Emix 15ml', '1.29'], [5, 'Szynka Wykwintna', '36.99'], [6, 'Sok jabłkowy 1l karton Tymbark', '2.75']]
      serve([{ ...WEEK, pages: ['p1'], spots: { named: products.map(([id, name]) => ({ id, name })) } }], {
        ...Object.fromEntries(products.map(([id, name, price]) => [dinoPageOf(id), dinoProductPage(id, name, { price })])),
        ...Object.fromEntries(await Promise.all(products.map(async ([id]) => [dinoPhoto(id), await drawn()])))
      })
      await run(later(1))
      expect(requests).toHaveLength(1)
      expect((await saved()).map(({ name, leafletUrl, hasPicture, amount }) => [name, leafletUrl, hasPicture, amount]).sort()).toEqual([
        // The site has it under one name only: it stands with that product, and looks like it.
        ['Agro Rydzyna Kiełbasa Krakowska', dinoPageOf(2), true, printed.amount],
        // Under two: it may be any of them, and is the only offer for both.
        ['Aromat Emix różne rodzaje', DINO, true, printed.amount],
        ['Ser gouda', DINO, false, printed.amount],
        // Three have to be bought, and the price is that of one.
        ['Sok jabłkowy Tymbark', dinoPageOf(6), true, 1000],
        ['Szynka Wykwintna', null, true, printed.amount]
      ])
    })

    it('and photographs of the products this server keeps, for offers of the same name and size', async () => {
      const folder = mkdtempSync(join(tmpdir(), 'shop-products-'))
      useShopProductsIn(folder)
      try {
        const milk = { chain: 'Biedronka', brand: 'Mleczna Dolina', amount: 1000, unit: 'ml' } as const
        const products = [shopProduct({ ...milk, id: '1', name: 'Mleko bez laktozy 1 l' }), shopProduct({ ...milk, id: '2', name: 'Mleko 1 l' }), shopProduct({ ...milk, id: '3', name: 'Kefir 1 l', picture: null }), shopProduct({ ...milk, id: '4', name: 'Maślanka 1 l', photo: null, picture: pictureAddress('5900000000060', 'front_pl.3', 400) })]
        writeShopProducts({ asOf: '2026-12-20', busyUntil: null, products })
        for (const product of products.filter(({ picture }) => picture !== null)) writePicture(product, await drawn())
        const site = leafletSites({})
        replaceLeafletSites(site)
        const offer = { ...printed, chain: 'Biedronka', amount: 1000, unit: 'ml', validFrom: '2026-12-20', validTo: '2026-12-23' }
        const sizes = { 'Mleko Mleczna Dolina, 1 l': 1000, 'Mleko łaciate': 1000, 'Kefir Mleczna Dolina': 1000, 'Mleko bez laktozy Mleczna Dolina': 500, 'Maślanka Mleczna Dolina': 1000 }
        await as(person).put('/api/v1/offers', { items: Object.entries(sizes).map(([name, amount]) => ({ id: newId(), offer: { ...offer, name, amount } })) })
        await switchOn(['Biedronka'])
        await run()
        expect(Object.fromEntries((await saved()).map(({ name, hasPicture }) => [name, hasPicture]))).toEqual({ 'Mleko Mleczna Dolina, 1 l': true, 'Mleko łaciate': false, 'Kefir Mleczna Dolina': false, 'Mleko bez laktozy Mleczna Dolina': false, 'Maślanka Mleczna Dolina': false })
        // Not the last one, for its photograph is of Open Food Facts, and an offer does not say so. The shop itself is not asked for them.
        expect(site.asked.filter((url) => url.includes('zakupy.biedronka.pl'))).toEqual([])
      } finally {
        useShopProductsIn(null)
        rmSync(folder, { recursive: true, force: true })
      }
    })
  })

  it('keeps of offers that are over only the picture of the newest of each thing, and forgets at once those of offers removed', async () => {
    const week = (validFrom: string, validTo: string, name = printed.name) => ({ ...printed, chain: 'Dino', name, validFrom, validTo })
    const [older, newer, removed] = [newId(), newId(), newId()]
    await as(person).put('/api/v1/offers', { items: [{ id: older, offer: week('2026-12-09', '2026-12-15') }, { id: newer, offer: week('2026-12-16', '2026-12-22') }, { id: removed, offer: week('2026-12-16', '2026-12-30', 'Ser gouda') }] })
    for (const offerId of [older, newer, removed]) await db.insert(offerPictures).values({ offerId, userId: person.id, webp: Buffer.from('picture') })
    const left = async () => (await db.select({ id: offerPictures.offerId }).from(offerPictures).where(eq(offerPictures.userId, person.id))).map(({ id }) => id).sort()

    await as(person).delete(`/api/v1/offers/${removed}`)
    await forgetPictures(new Date('2026-12-16T23:00:00Z'))
    expect(await left()).toEqual([older, newer].sort())
    // Two days after its end, for there is a newer one of the same thing.
    await forgetPictures(new Date('2026-12-17T01:00:00Z'))
    expect(await left()).toEqual([newer])
    // The last one stands among the products, with its picture, as long as a product of a shop is kept.
    await forgetPictures(new Date('2026-12-24T01:00:00Z'))
    expect(await left()).toEqual([newer])
    await forgetPictures(new Date(`${addDays('2026-12-22', SEEN_DAYS)}T12:00:00Z`))
    expect(await left()).toEqual([newer])
    await forgetPictures(new Date(`${addDays('2026-12-22', SEEN_DAYS + 1)}T12:00:00Z`))
    expect(await left()).toEqual([])
  })

  it('takes the days from the page, and leaves out an offer whose end nobody knows', async () => {
    const url = 'https://gazetki.polomarket.pl/gazetki/oferta-od-16-12/'
    const picture = (page: number) => `${url}files/assets/common/page-html5-substrates/page000${page}_4.jpg`
    replaceLeafletSites(leafletSites({ 'https://polomarket.pl/gazetka': `{name:"Gazetka",link:"${url}",availabilityDateRange:an}`, [url]: '<a href="./2/"><a href="./3/">', [picture(1)]: PICTURE, [picture(2)]: PICTURE, [picture(3)]: PICTURE }))
    const pages = [
      answer({ ...printed, name: 'Bez dat' }),
      answer({ ...printed, name: 'Z datami', validFrom: '2026-12-20', validTo: '2026-12-21' }, { ...printed, name: 'Skończona', validTo: '2026-12-18' }, { ...printed, name: 'Bez ceny', priceGr: null, validTo: '2026-12-21' }),
      answer({ ...printed, name: 'Jak reszta' }, { ...printed, name: 'Zły rok', validTo: '2028-12-21' })
    ]
    replies = () => pages.shift()!
    await switchOn(['POLOmarket'])
    await run()
    expect((await saved()).map(({ name, validFrom, validTo }) => [name, validFrom, validTo]).sort()).toEqual([
      ['Jak reszta', '2026-12-16', '2026-12-21'],
      ['Z datami', '2026-12-20', '2026-12-21'],
      ['Zły rok', '2026-12-16', '2026-12-21']
    ])
  })

  it('stops at its share of the budget, and leaves the rest to the person', async () => {
    serve([WEEK])
    await switchOn()
    await db.insert(assistantUsage).values({ messageId: newId(), userId: person.id, feature: 'leaflets_auto', model: 'x', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicroUsd: config.assistant.leafletsBudgetUsd * 1_000_000 - 1, createdAt: NOON })
    await run()
    expect(requests).toHaveLength(1)
    expect(await state()).toMatchObject({ problem: 'budget', nextAt: later(2) })
    expect((await as(person).post('/api/v1/offers/read', { jpeg: `/9j/${'A'.repeat(400)}`, date: TODAY })).status).toBe(200)
    expect(config.assistant.leafletsBudgetUsd).toBe(config.assistant.monthlyBudgetUsd / 2)
  })

  it('asks again in an hour when the model is down, and does not pay twice for a page it could not read', async () => {
    serve([WEEK])
    await switchOn()
    const script: Reply[] = [{ content: [text('{"offers":[{"na')], stop: 'max_tokens' }, { content: [], status: 529 }, answer(printed)]
    replies = () => script.shift()!
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await run()
    expect(await state()).toMatchObject({ problem: 'model', nextAt: later(0, 1) })
    await run(later(0, 1))
    expect(script).toEqual([])
    expect(await state()).toMatchObject({ problem: null, nextAt: later(2, 1) })
    expect(await saved()).toHaveLength(1)
  })

  it('goes on without a chain that does not answer, and says which', async () => {
    const broken = () => new Response(null, { status: 500 })
    serve([{ ...WEEK, pages: ['p1', 'p2', 'p3', 'p4', 'p5'] }], { [dinoPage('p2')]: broken, [dinoPage('p3')]: broken, [dinoPage('p4')]: broken })
    await switchOn(['Netto', 'Dino'])
    await run()
    expect(await state()).toMatchObject({ unreachable: ['Netto', 'Dino'], problem: null })
    expect(await saved()).toHaveLength(1)
  })

  it('skips a page that does not come, and asks for it next time', async () => {
    const site = serve([{ ...WEEK, pages: ['p1', 'p2', 'p3'] }], { [dinoPage('p2')]: () => new Response(null, { status: 500 }) })
    await switchOn()
    await run()
    expect(await state()).toMatchObject({ unreachable: [], problem: null })
    expect(await saved()).toHaveLength(2)
    expect(site.asked.filter((url) => url === dinoPage('p2'))).toHaveLength(1)
  })

  it('gives every leaflet its turn', async () => {
    const { asked } = serve([WEEK, { ...WEEK, id: 390, name: 'Gazetka 52', to: '2026-12-29', pages: ['q1', 'q2'] }])
    await switchOn()
    await run()
    expect(asked.filter((url) => url.includes('/promo_news_pages/'))).toEqual(['p1', 'q1', 'p2', 'q2'].map(dinoPage))
  })

  it('stops when it is switched off, and keeps the new time when the person chose another chain meanwhile', async () => {
    serve([WEEK])
    await switchOn()
    replies = async () => {
      await saveLeafletSettings(person.id, { on: false, everyDays: 2, chains: ['Dino'] }, NOON)
      return answer(printed)
    }
    await run()
    expect(requests).toHaveLength(1)
    expect(await state()).toMatchObject({ on: false, nextAt: null, leaseUntil: null })

    await switchOn()
    replies = async () => {
      await switchOn(['Dino', 'Netto'], 2, later(0, 1))
      return answer(printed)
    }
    await run()
    expect((await state()).nextAt).toEqual(later(0, 1))
  })

  it('belongs to one server at a time, until that one is gone', async () => {
    serve([WEEK])
    await switchOn()
    replies = async () => {
      expect(await run()).toBe(0)
      return answer(printed)
    }
    expect(await run()).toBe(1)
    await db.update(leafletSettings).set({ nextAt: NOON, leaseUntil: later(0, 1) })
    expect(await run()).toBe(0)
    expect(await run(later(0, 1))).toBe(1)
  })

  describe('matches offers with products', () => {
    const CARROT = { id: newId(), name: 'Marchew, surowa' }
    beforeEach(async () => {
      replaceProductCatalog(PRODUCTS)
      await db.insert(foods).values({ id: CARROT.id, source: 'usda_sr', sourceId: CARROT.id, name: 'Carrots, raw', namePl: CARROT.name, category: 'vegetables', kcal: 41, proteinG: 0.93, fatG: 0.24, carbsG: 9.6, fiberG: 2.8, sugarsG: 4.7, satFatG: 0.04, saltG: 0.17, nutrients: {} }).onConflictDoNothing()
      replaceGenericFoods([{ id: CARROT.id, name: CARROT.name, category: 'vegetables' }])
    })
    // The other tests of the run share the catalogue, and count what is in it.
    afterAll(async () => {
      await db.delete(foods).where(eq(foods.id, CARROT.id))
    })
    const productOf = async (name: string) => (await saved()).find((offer) => offer.name === name)?.matched ?? null
    const curd = { ...printed, name: 'Twaróg półtłusty Mleczarnia Testowa', product: 'twaróg', brand: 'Mleczarnia Testowa', pack: '250 g' }
    const carrot = { ...printed, name: 'Marchew luz', product: 'marchew', category: 'vegetables', amount: 1000, brand: null, pack: null }

    it('by the barcode of the chain, or as the model chooses among those found', async () => {
      const butter = 'Masło ekstra Łąka 200g'
      serve([{ ...WEEK, pages: ['p1'], spots: { named: [{ id: 1, name: butter }] } }], { [dinoPageOf(1)]: dinoProductPage(1, butter, { codes: ['5900000000015'] }) })
      // Read from a page as well, it is the same offer.
      replies = () => answer({ ...printed, name: 'Masło ekstra Łąka' }, curd, carrot)
      matching = () => chose({ offer: 1, candidate: 'a' }, { offer: 2, candidate: 'a' }, { offer: 2, candidate: 'b' }, { offer: 9, candidate: 'a' })
      await switchOn()
      await run()
      expect(await state()).toMatchObject({ problem: null })
      expect(await saved()).toHaveLength(3)
      expect(await productOf(butter)).toMatchObject({ by: 'chain', barcode: '5900000000015', name: 'Masło ekstra', hasPicture: true, liquid: false, per100: { kcal: 748, fatG: 82 } })
      expect(await productOf(curd.name)).toMatchObject({ by: 'model', barcode: '5900000000046', foodId: null, name: 'Twaróg półtłusty' })
      expect(await productOf(carrot.name)).toMatchObject({ by: 'model', barcode: null, foodId: CARROT.id, name: CARROT.name, brand: null, hasPicture: false, per100: { kcal: 41 } })

      // One question for the page, only about what the chain did not say, with nothing about the person.
      expect(matchRequests).toHaveLength(1)
      const asked = JSON.stringify(matchRequests[0]!.messages)
      expect(asked).not.toContain('Masło ekstra Łąka')
      expect(asked).toContain('1. \\"Twaróg półtłusty Mleczarnia Testowa\\": twaróg; brand Mleczarnia Testowa; one pack 250 g')
      expect(asked).toContain('Marchew, surowa (bez marki)')
      for (const secret of [person.id, person.email, person.name]) expect(asked).not.toContain(secret)
      expect((await db.select().from(assistantUsage).where(eq(assistantUsage.userId, person.id))).map(({ feature }) => feature)).toEqual(['leaflets_auto', 'leaflets_auto'])
    })

    it('leaves what the person chose, and asks again only about what it has not looked for', async () => {
      serve([{ ...WEEK, pages: ['p1'] }])
      replies = () => answer(curd)
      await switchOn()
      await run()
      expect(await productOf(curd.name)).toBeNull()
      const { id } = (await saved())[0]!

      const choose = (body: object, who = person) => as(who).put(`/api/v1/offers/${id}/product`, body)
      expect(await (await choose({ barcode: '5900000000053', foodId: null })).json()).toMatchObject({ id, matched: { by: 'person', barcode: '5900000000053', name: 'Twaróg chudy' } })
      // A hand-typed one waits for the next round.
      const typed = newId()
      expect((await as(person).put('/api/v1/offers', { items: [{ id: typed, offer: { ...carrot, chain: 'Dino', brand: undefined, pack: undefined, validFrom: TODAY, validTo: '2026-12-22' } }] })).status).toBe(200)
      matching = () => chose({ offer: 1, candidate: 'a' })
      replies = () => answer()
      serve([{ ...WEEK, pages: ['p1', 'p2'] }])
      await run(later(2))
      expect(await productOf(curd.name)).toMatchObject({ by: 'person', barcode: '5900000000053' })
      expect(await productOf(carrot.name)).toMatchObject({ by: 'model', foodId: CARROT.id })
      expect(matchRequests.map((request) => JSON.stringify(request.messages))).toEqual([expect.stringContaining('Twaróg'), expect.stringContaining('Marchew luz')])

      // None of those found; both at once is not an answer; and only of what this server has.
      expect(await (await choose({ barcode: null, foodId: null })).json()).toMatchObject({ matched: null })
      expect((await choose({ barcode: '5900000000053', foodId: CARROT.id })).status).toBe(422)
      expect((await choose({ barcode: '5902057001748', foodId: null })).status).toBe(404)
      expect((await choose({ barcode: '5900000000054', foodId: null })).status).toBe(422)
      expect((await choose({ barcode: null, foodId: CARROT.id })).status).toBe(200)
      expect(await productOf(curd.name)).toMatchObject({ by: 'person', foodId: CARROT.id })
    })

    it('asks again next time when the model did not choose', async () => {
      serve([{ ...WEEK, pages: ['p1'] }])
      replies = () => answer(curd)
      matching = () => ({ content: [text('{"matches":[{"off')], stop: 'max_tokens' })
      await switchOn()
      await run()
      expect(await state()).toMatchObject({ problem: 'model', nextAt: later(0, 1) })
      expect(await productOf(curd.name)).toBeNull()
      expect(await db.$count(offers, and(eq(offers.userId, person.id), isNotNull(offers.productTriedAt)))).toBe(0)

      matching = () => chose({ offer: 1, candidate: null })
      await run(later(0, 1))
      expect(await state()).toMatchObject({ problem: null })
      expect(await productOf(curd.name)).toBeNull()
      expect(await db.$count(offers, and(eq(offers.userId, person.id), isNotNull(offers.productTriedAt)))).toBe(1)
      expect(requests).toHaveLength(1)
      expect(matchRequests).toHaveLength(2)
    })
  })

  it('uses the day of the person', async () => {
    serve([WEEK])
    expect((await as(person).put('/api/v1/me/profile', { ...validProfile, timeZone: 'Pacific/Auckland', dayStartHour: 0 })).status).toBe(200)
    await switchOn()
    await run()
    expect(JSON.stringify(requests[0]!.messages)).toContain('Today is 2026-12-21')
  })
})

describe('the same product under two names', () => {
  const days = { validFrom: '2026-12-21', validTo: '2026-12-23' }
  const butter = { name: 'PILOS Masło ekstra 83%', priceGr: 499, ...days }

  it('is one offer at the same price on a common day', () => {
    expect(sameOffer(butter, { ...butter, name: 'Masło ekstra' })).toBe(true)
    expect(sameOffer(butter, { ...butter, name: 'Masło' })).toBe(false)
    expect(sameOffer({ ...butter, name: 'Kiwi' }, { ...butter, name: 'Kiwi luzem' })).toBe(true)
    expect(sameOffer(butter, { ...butter, name: 'Masło klarowane Pilos' })).toBe(false)
    expect(sameOffer(butter, { ...butter, priceGr: 399 })).toBe(false)
    expect(sameOffer({ ...butter, priceGr: null }, { ...butter, priceGr: null })).toBe(false)
    expect(sameOffer(butter, { ...butter, validFrom: '2026-12-24', validTo: '2026-12-29' })).toBe(false)
  })

  it('is one offer on two pages of a leaflet only with the same words', () => {
    expect(sameInPrint(butter, { ...butter, name: 'Masło ekstra Pilos, 3 x 200 g, 83 %' })).toBe(true)
    expect(sameInPrint(butter, { ...butter, name: 'Masło ekstra 83%' })).toBe(false)
    expect(sameInPrint(butter, { ...butter, name: 'PILOS Masło ekstra 60%' })).toBe(false)
    expect(sameInPrint(butter, { ...butter, priceGr: 399 })).toBe(false)
    expect(sameInPrint({ ...butter, name: '200 g' }, { ...butter, name: '200 g' })).toBe(false)
    const cola = { ...butter, name: 'Coca-Cola 1,75 l' }
    expect(sameInPrint(cola, { ...cola, name: 'Coca-Cola' })).toBe(true)
    expect(sameInPrint(cola, { ...cola, name: 'Coca-Cola, 1.75 l' })).toBe(true)
    expect(sameInPrint(cola, { ...cola, name: 'Coca-Cola 0,85 l' })).toBe(false)
  })
})

describe('the settings', () => {
  const get = async (who: Person) => (await (await as(who).get('/api/v1/leaflets')).json()) as Leaflets
  afterEach(() => replaceClaude(null))

  it('are off until switched on, and need a key and a chain', async () => {
    const person = await createPerson()
    expect(await get(person)).toEqual({ available: false, settings: { on: false, everyDays: 2, chains: [] }, working: false, lastAt: null, nextAt: null, problem: null, unreachable: [], spentUsd: 0, limitUsd: 5, items: [] })
    const dino = { on: true, everyDays: 2, chains: ['Dino'] }
    expect((await as(person).put('/api/v1/leaflets', dino)).status).toBe(503)
    replaceClaude(new Anthropic({ apiKey: 'stand-in' }))
    for (const wrong of [{ ...dino, chains: [] }, { ...dino, chains: ['Kaufland'] }, { ...dino, chains: ['Dino', 'Dino'] }, { ...dino, everyDays: 0 }]) expect((await as(person).put('/api/v1/leaflets', wrong)).status).toBe(422)
    expect((await as(person).put('/api/v1/leaflets', dino)).status).toBe(200)
    expect(await get(person)).toMatchObject({ available: true, settings: dino, working: false })
  })

  it('move the next time when the number of days changes, and only then', async () => {
    const person = await createPerson()
    replaceClaude(new Anthropic({ apiKey: 'stand-in' }))
    await db.insert(leafletSettings).values({ userId: person.id, on: true, everyDays: 2, chains: ['Dino', 'Netto'], lastAt: NOON, nextAt: later(2) })
    const next = async (everyDays: number, chains: LeafletChain[]) => (await saveLeafletSettings(person.id, { on: true, everyDays, chains }, later(1))).nextAt
    expect(await next(2, ['Dino'])).toBe(later(2).toISOString())
    expect(await next(7, ['Dino'])).toBe(later(7).toISOString())
    expect(await next(1, ['Dino'])).toBe(later(1).toISOString())
    expect(await next(1, ['Dino', 'Aldi'])).toBe(later(1).toISOString())
    expect((await saveLeafletSettings(person.id, { on: false, everyDays: 1, chains: [] }, later(1))).nextAt).toBeNull()
  })
})
