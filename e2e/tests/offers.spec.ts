/**
 * Shops and their offers: shops found around a typed place and around the person, a leaflet read
 * page by page and checked before it is saved, its offers among the products of the shops, on the
 * shopping list, in recipes and without a connection, a page for each product, meals out of what was
 * picked there, and leaflets the server loads by itself.
 * Runs after nutrition.spec.ts, as the account first-day.spec.ts set up. What the shops sell is in
 * apps/api/test/setup/shop-products.ts, and three hundred things of other chains in apps/api/scripts/e2e-shelf.ts.
 */
import { type Locator, type Page, confirmed, expect, personDay, test } from './fixtures'
import { cards, chainRow, chooseChains, fitsTheScreen, installed, logIn, openCard, title, toProducts, total, written } from './shelf'

const said = (date: string) => `${Number(date.slice(8))}.${date.slice(5, 7)}`

/** The offers on the page of a product. */
const offersOf = (page: Page) => page.getByRole('region', { name: 'Promocje', exact: true }).getByRole('listitem')
const pressed = async (button: Locator) => {
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
}

/** A PDF with empty pages of the given sizes: what is "printed" on them, the stand-in for the model knows. */
function pdf(sizes: [width: number, height: number][]): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${sizes.length} /Kids [${sizes.map((_, index) => `${index + 3} 0 R`).join(' ')}] >>`,
    ...sizes.map(([width, height]) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${sizes.length + 3} 0 R >>`),
    '<< /Length 35 >>\nstream\n0.9 0.6 0.1 rg 40 40 200 120 re f  \nendstream'
  ]
  let text = '%PDF-1.4\n'
  const starts = objects.map((object, index) => {
    const start = text.length
    text += `${index + 1} 0 obj\n${object}\nendobj\n`
    return start
  })
  const table = text.length
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map(start => `${String(start).padStart(10, '0')} 00000 n \n`).join('')}`
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`
  return Buffer.from(text, 'latin1')
}

test.describe.configure({ mode: 'serial' })

test('shops are found around a typed place and around the person', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/nutrition')
  await page.getByRole('link', { name: 'Sklepy', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sklepy' })).toBeVisible()
  const place = page.getByLabel('Miejscowość, ulica albo kod')

  await place.fill('Atlantyda')
  await place.press('Enter')
  await expect(page.getByText('Nie znamy tego miejsca.')).toBeVisible()

  // Two villages share a name: the person says which.
  await place.fill('nowa wies')
  await place.press('Enter')
  await page.getByRole('button', { name: 'Nowa Wieś (05-806)' }).click()
  await expect(page.getByRole('link', { name: 'Lidl' })).toBeVisible()

  await place.fill('Lublin, ul. Długa')
  await place.press('Enter')
  await expect(page.getByText('W pobliżu: Lublin, Długa')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj do Twoich sklepów: Biedronka' }).click()
  const mine = page.getByRole('region', { name: 'Twoje sklepy' })
  await expect(mine.getByText('Długa 12a, Lublin')).toBeVisible()

  // The place of the person goes to the server of the app, and only as exactly as it has to.
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 51.2501234, longitude: 22.5698765 })
  const asked = page.waitForRequest(request => request.url().endsWith('/shops/nearby'))
  await page.getByRole('button', { name: 'Użyj mojej lokalizacji' }).click()
  expect((await asked).postDataJSON()).toEqual({ lat: 51.25, lon: 22.57, radiusM: 2000 })
  await expect(page.getByText('W pobliżu: Twoja okolica')).toBeVisible()
  await expect(page.getByText('pon.–sob. 06:00–22:00 · niedz. zamknięte')).toBeVisible()
  await page.getByRole('tab', { name: 'Osiedlowe (2)' }).click()
  await expect(page.getByRole('link', { name: 'U Zosi' })).toBeVisible()
  await page.getByRole('tab', { name: 'Supermarkety (2)' }).click()
  await page.getByRole('button', { name: 'Dodaj do Twoich sklepów: Lidl' }).click()
  await expect(mine.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Jest w Twoich sklepach: Lidl' })).toBeDisabled()
  await expect(page.getByRole('link', { name: '© autorzy OpenStreetMap, licencja ODbL' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shops.png', fullPage: true })

  await page.reload()
  await expect(mine.getByRole('listitem')).toHaveCount(2)
  await mine.getByRole('button', { name: 'Usuń z Twoich sklepów: Biedronka' }).click()
  await expect(mine.getByRole('listitem')).toHaveCount(1)
})

test('a leaflet is read page by page, checked, and only then saved', async ({ page, request }) => {
  await logIn(page)
  await page.goto('/nutrition/shops')
  await page.getByRole('link', { name: 'Wczytaj gazetkę: Lidl' }).click()
  await expect(page.getByLabel('Sklep', { exact: true })).toHaveValue('Lidl')

  await page.getByLabel('Wybierz plik lub zdjęcia').setInputFiles({ name: 'nie-gazetka.txt', mimeType: 'text/plain', buffer: Buffer.from('to nie jest gazetka') })
  await expect(page.getByText('Nie udało się otworzyć pliku.')).toBeVisible()

  const upright: [number, number] = [595, 842]
  await page.getByLabel('Wybierz plik lub zdjęcia').setInputFiles({ name: 'gazetka.pdf', mimeType: 'application/pdf', buffer: pdf([upright, [842, 595], upright, upright, upright]) })
  const pages = page.getByRole('region', { name: 'Strony gazetki' })
  await expect(pages.getByRole('listitem')).toHaveCount(5)
  await expect(pages.locator('img')).toHaveCount(5)
  // Of a whole leaflet nothing is chosen for the person, and the screen says where a page goes.
  await expect(pages.getByRole('button', { name: 'Odczytaj strony' })).toBeDisabled()
  await expect(pages.getByText('Zaznaczone strony trafią do firmy Anthropic')).toBeVisible()
  await pages.getByRole('button', { name: 'Strona 1', exact: true }).click()
  await pages.getByRole('button', { name: 'Strona 2', exact: true }).click()
  await page.screenshot({ path: 'test-results/screens/leaflet-pages.png', fullPage: true })
  await pages.getByRole('button', { name: 'Odczytaj 2 strony' }).click()

  // One page came through; the other one can be asked for again without paying for the first.
  await expect(pages.getByRole('button', { name: 'Strona 1, 3 promocje' })).toBeDisabled()
  await expect(pages.getByRole('button', { name: 'Strona 2, nieodczytana' })).toBeVisible()
  await pages.getByRole('button', { name: 'Odczytaj 1 stronę' }).click()
  await expect(pages.getByRole('button', { name: 'Strona 2, 1 promocja' })).toBeDisabled()

  const check = page.getByRole('region', { name: 'Sprawdź promocje' })
  await expect(check.getByRole('listitem')).toHaveCount(4)
  await expect(check.getByText('5,99 zł (29,95 zł/kg) · 200 g · z aplikacją')).toBeVisible()
  await check.getByRole('button', { name: 'Zobacz stronę 1' }).click()
  await expect(page.getByRole('dialog').getByRole('img', { name: 'Strona 1' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Zamknij' }).click()

  // What the model could not read is filled in by the person, and nothing is saved without it.
  const save = page.getByRole('button', { name: 'Zapisz 4 promocje' })
  await expect(check.getByText('1 promocja nie ma ceny.')).toBeVisible()
  await expect(save).toBeDisabled()
  await check.getByRole('button', { name: 'Popraw: Papryka czerwona' }).click()
  await page.getByRole('dialog').getByLabel('Cena (zł)').fill('8,99')
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click()
  await expect(check.getByText('8,99 zł/kg')).toBeVisible()

  await save.click()
  await expect(page.getByText('Podaj, od kiedy i do kiedy trwa gazetka.')).toBeVisible()
  await check.getByLabel('Od', { exact: true }).fill(personDay(0))
  await check.getByLabel('Do', { exact: true }).fill(personDay(3))
  await expect(page.getByText('Podaj, od kiedy i do kiedy trwa gazetka.')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/leaflet-check.png', fullPage: true })

  await page.getByRole('link', { name: 'Produkty' }).click()
  await expect(page.getByRole('dialog').getByText('Promocje nie są zapisane')).toBeVisible()
  await page.getByRole('button', { name: 'Zostań' }).click()

  await save.click()
  await expect(page).toHaveURL(/\/nutrition\/products$/)
  await pressed(page.getByRole('button', { name: 'W promocji', exact: true }))
  await expect(cards(page)).toHaveCount(4)
  await expect(cards(page, 'Marchew polska luz')).toContainText('wcześniej 3,99 zł')
  // What has to be done to get it stands on its own, not in the middle of the price.
  await expect(cards(page, 'Masło ekstra 82% Łąka').getByText('Co trzeba zrobić: z aplikacją')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/offers.png', fullPage: true })

  // The decoders for rarer pictures are asked for by name, so they have to be at their address.
  for (const name of ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js']) {
    const decoder = await request.get(`/pdfjs/${name}`)
    expect(decoder.headers()['content-type'], name).toContain('javascript')
  }
})

test('an offer is typed in by hand, changed and removed', async ({ page }) => {
  await logIn(page)
  // The address offers used to have leads to all the products.
  await page.goto('/nutrition/offers')
  await expect(page).toHaveURL(/\/nutrition\/products$/)
  await page.getByRole('button', { name: 'Wpisz promocję' }).click()
  const form = page.getByRole('dialog')
  await form.getByRole('button', { name: 'Zapisz' }).click()
  await expect(form.getByText('Podaj sklep.')).toBeVisible()
  await form.getByLabel('Sklep').fill('Dino')
  await form.getByLabel('Nazwa z gazetki').fill('Kawa Poranna 500 g')
  await form.getByLabel('Co to jest').fill('kawa')
  await form.getByLabel('Cena (zł)').fill('19,9')
  await form.getByLabel('Od', { exact: true }).fill(personDay(1))
  await form.getByLabel('Do', { exact: true }).fill(personDay(5))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  const coffee = cards(page, 'Kawa Poranna 500 g')
  await expect(coffee.getByText('Wkrótce w promocji')).toBeVisible()
  await expect(coffee.getByText(`od ${said(personDay(1))} do ${said(personDay(5))}`)).toBeVisible()

  await coffee.getByRole('button', { name: 'Popraw: Kawa Poranna 500 g' }).click()
  await form.getByLabel('Od', { exact: true }).fill(personDay(0))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  await expect(coffee.getByText('W promocji', { exact: true })).toBeVisible()
  await expect(coffee.getByText('19,90 zł')).toBeVisible()

  // The same thing at another price, on other days, stands on the same card, and can be removed on the page of the thing.
  await page.getByRole('button', { name: 'Wpisz promocję' }).click()
  await form.getByLabel('Sklep').fill('Dino')
  await form.getByLabel('Nazwa z gazetki').fill('Kawa Poranna 500 g')
  await form.getByLabel('Co to jest').fill('kawa')
  await form.getByLabel('Cena (zł)').fill('17,99')
  await form.getByLabel('Od', { exact: true }).fill(personDay(2))
  await form.getByLabel('Do', { exact: true }).fill(personDay(5))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  await expect(coffee).toHaveCount(1)
  await expect(coffee.getByText('19,90 zł')).toBeVisible()
  await expect(coffee.getByText(`Inna promocja: 17,99 zł · od ${said(personDay(2))} do ${said(personDay(5))}`)).toBeVisible()
  await openCard(page, coffee, 'Kawa Poranna 500 g')
  await expect(offersOf(page)).toHaveCount(2)
  await expect(offersOf(page).first()).toContainText('19,90 zł')
  await expect(offersOf(page).first()).toContainText(`Trwa do ${said(personDay(5))}`)
  await expect(offersOf(page).last()).toContainText('17,99 zł')
  await expect(offersOf(page).last()).toContainText(`Będzie od ${said(personDay(2))} do ${said(personDay(5))}`)
  await page.screenshot({ path: 'test-results/screens/offers-more.png', fullPage: true })
  // They have the same name: the days say which one a button is for.
  await page.getByRole('button', { name: `Usuń promocję: Kawa Poranna 500 g, od ${said(personDay(2))} do ${said(personDay(5))}` }).click()
  await expect(offersOf(page)).toHaveCount(1)
  await expect(offersOf(page)).toContainText('19,90 zł')
  await toProducts(page)
  await expect(coffee.getByText('19,90 zł')).toBeVisible()
  await expect(coffee.getByText('Inna promocja', { exact: false })).toHaveCount(0)

  await coffee.getByRole('button', { name: 'Usuń promocję: Kawa Poranna 500 g' }).click()
  await expect(coffee).toHaveCount(0)
  await page.reload()
  await expect(cards(page, 'Marchew polska luz')).toBeVisible()
  await expect(coffee).toHaveCount(0)

  // A thing whose offer is over stays among the products, with what it cost before the offer.
  await page.getByRole('button', { name: 'Wpisz promocję' }).click()
  await form.getByLabel('Sklep').fill('Dino')
  await form.getByLabel('Nazwa z gazetki').fill('Herbata Poranna 100 g')
  await form.getByLabel('Co to jest').fill('herbata')
  await form.getByLabel('Cena (zł)').fill('6,49')
  await form.getByLabel('Wcześniej (zł)').fill('8,99')
  await form.getByLabel('Od', { exact: true }).fill(personDay(-8))
  await form.getByLabel('Do', { exact: true }).fill(personDay(-2))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  const tea = cards(page, 'Herbata Poranna 100 g')
  const isOver = async () => {
    await expect(tea).toContainText(`Ostatnio w promocji: 6,49 zł · od ${said(personDay(-8))} do ${said(personDay(-2))}`)
    await expect(tea).toContainText(`8,99 zł`)
    await expect(tea).toContainText(`cena sprzed promocji, ${said(personDay(-8))}`)
    await expect(tea.getByText('W promocji', { exact: true })).toHaveCount(0)
  }
  await isOver()
  await tea.screenshot({ path: 'test-results/screens/product-ended.png' })
  await pressed(page.getByRole('button', { name: 'W promocji', exact: true }))
  await expect(cards(page, 'Marchew polska luz')).toBeVisible()
  await expect(tea).toHaveCount(0)
  await page.getByRole('button', { name: 'W promocji', exact: true }).click()
  /** The server has said which things were on offer. */
  const reloaded = async () => {
    const ended = page.waitForResponse(response => response.ok() && response.url().includes('/api/v1/offers/ended'))
    await page.reload()
    await ended
  }
  await reloaded()
  await isOver()
  // Removed from the products, it is gone for good.
  await tea.getByRole('button', { name: 'Usuń z produktów: Herbata Poranna 100 g' }).click()
  await expect(tea).toHaveCount(0)
  await reloaded()
  await expect(cards(page, 'Marchew polska luz')).toBeVisible()
  await expect(tea).toHaveCount(0)
})

test('what the shops sell stands next to what they have on offer', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition')
  await page.getByRole('link', { name: 'Produkty', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Produkty' })).toBeVisible()
  // Four offers and 288 things that the shops sell, of which the peppers are one of the four.
  await expect(total(page, '291 produktów')).toBeVisible()
  await expect(cards(page).first()).toContainText('W promocji')
  await expect(cards(page, 'Papryka czerwona')).toHaveCount(1)
  await expect(cards(page, 'Papryka czerwona')).toContainText('8,99 zł/kg')

  // Outside an offer the site of the shop says what a thing costs, or nobody does.
  await expect(cards(page, 'Chleb żytni')).toContainText(/4,99\szł · 9,98\szł\/kg · 500 g/)
  await expect(cards(page, 'Chleb żytni')).toContainText('cena ze strony sieci')
  await expect(cards(page, 'Banan')).toContainText('Bez ceny · na wagę')
  const pasta = cards(page, 'Makaron pełnoziarnisty świderki 500 g')
  await expect(pasta).toContainText('340 kcal, białko 13 g w 100 g')
  await expect(pasta.getByText('Źródło błonnika', { exact: true })).toBeVisible()
  await expect(pasta.getByText('Bez ceny')).toBeVisible()
  await expect.poll(() => pasta.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(300)

  // How good each is for health: counted, or about so much where nobody says what 100 g has.
  await expect(pasta).toContainText(/\d+ na 100 · na co dzień/)
  await expect(cards(page, 'Banan')).toContainText(/\d+ na 100 · na co dzień/)
  await expect(cards(page, 'Chleb żytni')).toContainText(/ok\. \d+ na 100 · /)
  // The page of a product says why, what is in it, and where that is from.
  await openCard(page, pasta, 'Makaron pełnoziarnisty świderki 500 g')
  const why = page.getByRole('region', { name: 'Ocena dla zdrowia' })
  await expect(why).toContainText(/Podnosi ocenę: .*pełne ziarno/)
  await why.getByText('Jak liczymy ocenę').click()
  await expect(why.getByText('Food Compass 2.0', { exact: false }).first()).toBeVisible()
  await expect(why.getByText('Dowody: słabe')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Wartości odżywcze' })).toContainText(/Błonnik\s*9 g/)
  await expect(page.getByRole('region', { name: 'Skład', exact: true })).toContainText(/mąka pełnoziarnista z pszenicy durum 100 %\s*Ze strony sieci\.\s*Skład mógł się zmienić\. Przy alergii sprawdź opakowanie\./)
  // No label has the vitamins: they are worked out from the list, and it is said.
  const vitamins = page.getByRole('region', { name: 'Witaminy i składniki mineralne' })
  await expect(vitamins.getByText(/^W 100 g\. Procent mówi/)).toBeVisible()
  await expect(vitamins.getByRole('listitem').filter({ hasText: 'Magnez' })).toHaveText(/^Magnez\s*\d+(,\d+)? mg\s*\d+%$/)
  await expect(vitamins.getByText('To szacunek ze składu', { exact: false })).toBeVisible()
  // Never on offer: there is nothing to say about offers, or to ask about what they are for.
  for (const name of ['Promocje', 'Co to za produkt']) await expect(page.getByRole('region', { name, exact: true })).toHaveCount(0)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/product-inside.png', fullPage: true })
  await toProducts(page)
  await openCard(page, cards(page, 'Chleb żytni'), 'Chleb żytni')
  await expect(why).toContainText('Składniki, których zwykle nie ma w domowej kuchni: syrop glukozowo-fruktozowy')
  await expect(why).toContainText('To szacunek: sklep nie podaje wartości')
  // Its list is taken apart, in the order of the label, and stays there word for word.
  const list = page.getByRole('region', { name: 'Skład', exact: true })
  await expect(list.getByRole('listitem')).toHaveText([/^Mąka żytnia\s*60%$/, 'Woda', 'Syrop glukozowo-fruktozowy', 'Sól', 'Drożdże'])
  await list.getByText('Skład słowo w słowo').click()
  await expect(list.getByText('mąka żytnia 60 %, woda, syrop glukozowo-fruktozowy, sól, drożdże')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zobacz na stronie sieci' })).toHaveAttribute('href', 'https://www.lidl.pl/p/x/p11000002')
  await page.screenshot({ path: 'test-results/screens/product-estimate.png', fullPage: true })
  await toProducts(page)
  await pressed(page.getByRole('button', { name: 'Ocena od 70' }))
  await expect(cards(page, 'Chleb żytni')).toHaveCount(0)
  await expect(pasta).toBeVisible()
  await page.getByRole('button', { name: 'Ocena od 70' }).click()

  // Most of what is on offer has no list of ingredients: those that have one are a tap away.
  await pressed(page.getByRole('button', { name: 'Ze składem' }))
  await expect(cards(page, 'Chleb żytni')).toBeVisible()
  await expect(cards(page, 'Banan')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ze składem' }).click()

  // The person can say what it costs: the shop and the size of the pack are known already.
  await pasta.getByRole('button', { name: 'Wpisz cenę: Makaron pełnoziarnisty świderki 500 g' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Cena: Makaron pełnoziarnisty świderki 500 g (Kłosek)')).toBeVisible()
  await expect(dialog.getByLabel('Wielkość opakowania')).toHaveValue('500')
  await dialog.getByLabel('Cena (zł)').fill('44,9')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(pasta).toContainText(`Twoja cena z ${said(personDay(0))}`)
  // A slip is put right, not written down next to the first price.
  await pasta.getByRole('button', { name: 'Popraw cenę: Makaron pełnoziarnisty świderki 500 g' }).click()
  await dialog.getByLabel('Cena (zł)').fill('4,49')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(pasta).toContainText(/4,49\szł · 8,98\szł\/kg/)

  await pressed(page.getByRole('button', { name: 'Z ceną' }))
  await expect(cards(page, 'Banan')).toHaveCount(0)
  await page.getByLabel('Kolejność').click()
  await page.getByRole('option', { name: 'Najtańsze' }).click()
  await expect(cards(page).first()).toContainText('Marchew polska luz')
  await page.getByLabel('Dział').click()
  await page.getByRole('option', { name: 'Pieczywo i wypieki' }).click()
  await expect(cards(page)).toHaveCount(1)

  // On the list it is at hand, with what the list costs; the filters are there on the way back.
  await page.getByRole('button', { name: 'Dodaj do listy zakupów: Chleb żytni (Piekarnia)' }).click()
  await expect(page.getByRole('button', { name: 'Jest na liście zakupów: Chleb żytni (Piekarnia)' })).toBeDisabled()
  const bar = page.getByRole('region', { name: 'Lista zakupów' })
  await expect(bar.getByText(/^Do kupienia: \d+ rzecz/)).toBeVisible()
  await expect(bar.getByText(/ok\. [\d,]+\szł/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/products-bar.png' })
  await bar.getByRole('link', { name: 'Lista zakupów' }).click()
  await expect(page.getByText(/^Lidl · 4,99\szł · cena ze strony sieci, /)).toBeVisible()
  await page.getByRole('button', { name: 'Usuń z listy: Chleb żytni (Piekarnia)' }).click()
  await page.getByRole('link', { name: 'Produkty', exact: true }).click()
  await expect(cards(page)).toHaveCount(1)
})

test('what only Open Food Facts knows stands last, and the rest of it is found by words', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  // The price of the shop at Glovo says that it is from there.
  const biscuits = cards(page, 'Herbatniki maślane 200 g')
  await expect(biscuits).toContainText(/5,29\szł/)
  await expect(biscuits).toContainText('cena w Glovo, 20.12')

  // Nobody has seen it in the shop: it says so, stands behind all that is sold there, and can be left out.
  const flakes = cards(page, 'Płatki jaglane 400 g')
  await chooseChains(page, 'Biedronka')
  await expect(total(page, '4 produkty')).toBeVisible()
  await expect(cards(page).last()).toContainText('Płatki jaglane 400 g')
  await expect(flakes).toContainText('Nie wiemy, czy jest jeszcze w sprzedaży. Znamy to z Open Food Facts, ze zdjęcia z marca 2025.')
  await pressed(page.getByRole('button', { name: 'Potwierdzone w sklepie' }))
  await expect(flakes).toHaveCount(0)
  await expect(biscuits).toBeVisible()
  await page.getByRole('button', { name: 'Potwierdzone w sklepie' }).click()

  // Their pages say who has them, and lead there.
  await openCard(page, biscuits, 'Herbatniki maślane 200 g')
  const shops = page.getByRole('region', { name: 'Gdzie kupić' })
  await expect(shops).toContainText('Biedronka sprzedaje to przez Glovo. Nie wiemy, czy dziś leży na półce.')
  await expect(page.getByRole('link', { name: 'Zobacz w Glovo' })).toHaveAttribute('href', 'https://glovoapp.com/pl/pl/warszawa/stores/biedronka-waw')
  await toProducts(page)
  await openCard(page, flakes, 'Płatki jaglane 400 g')
  await expect(shops).toContainText('Według Open Food Facts to produkt sieci Biedronka. Nie wiemy, czy jest jeszcze w sprzedaży. Zdjęcie jest z marca 2025.')
  await expect(page.getByRole('link', { name: 'Zobacz w Open Food Facts' })).toHaveAttribute('href', 'https://pl.openfoodfacts.org/product/5900000000107')
  await fitsTheScreen(page)
  await toProducts(page)
  // One tap takes the chain off again, and it is no longer in the row: the person has no shop of it.
  const biedronka = chainRow(page).getByRole('button', { name: 'Biedronka', exact: true })
  await biedronka.click()
  await expect(biedronka).toHaveCount(0)
  await expect(total(page, '291 produktów')).toBeVisible()

  // What no shop is known to have is under the products, and only for words.
  const others = page.getByRole('region', { name: 'Inne produkty z Open Food Facts' })
  await expect(others).toHaveCount(0)
  await page.getByLabel('Szukaj produktu').fill('twaróg')
  await expect(others.getByRole('listitem')).toHaveCount(2)
  await expect(others).toContainText('Nie wiemy, który sklep je ma ani ile kosztują.')
  const curd = others.getByRole('listitem').filter({ hasText: 'Twaróg chudy' })
  await expect(curd).toContainText(/85 kcal, białko 19 g w 100 g/)
  await curd.getByText('Wartości odżywcze').click()
  await expect(curd.getByRole('row', { name: 'Białko 19 g' })).toBeVisible()
  await expect(curd.getByRole('link', { name: 'Zobacz w Open Food Facts: Twaróg chudy' })).toHaveAttribute('href', 'https://pl.openfoodfacts.org/product/5900000000053')
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/products-others.png', fullPage: true })
  await curd.getByRole('button', { name: 'Dodaj do listy zakupów: Twaróg chudy' }).click()
  await expect(curd.getByRole('button', { name: 'Jest na liście zakupów: Twaróg chudy' })).toBeDisabled()
  // They have no shop: narrowed down to one, there is nothing of them.
  const lidl = chainRow(page).getByRole('button', { name: 'Lidl', exact: true })
  await lidl.click()
  await expect(others).toHaveCount(0)
  await lidl.click()
  await expect(others.getByRole('listitem')).toHaveCount(2)

  // Without a signal the products are there, and the others are not spoken of.
  await context.setOffline(true)
  await page.getByLabel('Szukaj produktu').fill('masło')
  await expect(others).toHaveCount(0)
  await context.setOffline(false)

  await page.goto('/nutrition/shopping')
  await page.getByRole('button', { name: /^Usuń z listy: Twaróg chudy/ }).click()
})

test('a card leads to the page of its product, and its buttons do not', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  const name = 'Jaja z wolnego wybiegu'
  const eggs = cards(page, name)
  // The picture, the words, and the empty place next to the buttons.
  const { width, height } = (await eggs.boundingBox())!
  for (const position of [{ x: 40, y: 40 }, { x: width / 2, y: height / 2 }, { x: width - 15, y: height - 15 }]) {
    await eggs.click({ position })
    await expect(title(page, name)).toBeVisible()
    await page.goBack()
    await expect(title(page, 'Produkty')).toBeVisible()
  }

  // What can be done at once is done on the spot.
  const toMeal = eggs.getByRole('button', { name: `Do posiłku: ${name}` })
  await pressed(toMeal)
  await toMeal.click()
  await expect(toMeal).toHaveAttribute('aria-pressed', 'false')
  const added = confirmed(page, 'PUT', '/api/v1/shopping/items/', name)
  await eggs.getByRole('button', { name: `Dodaj do listy zakupów: ${name}` }).click()
  await added
  await expect(eggs.getByRole('button', { name: `Jest na liście zakupów: ${name}` })).toBeDisabled()
  const dialog = page.getByRole('dialog')
  await cards(page, 'Banan').getByRole('button', { name: 'Wpisz cenę: Banan' }).click()
  await expect(dialog.getByText('Cena: Banan')).toBeVisible()
  await page.keyboard.press('Escape')
  await cards(page, 'Papryka czerwona').getByRole('button', { name: 'Popraw: Papryka czerwona' }).click()
  await expect(dialog.getByLabel('Nazwa z gazetki')).toHaveValue('Papryka czerwona')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/nutrition\/products$/)

  // The page knows what was done on the card.
  await openCard(page, eggs, name)
  await expect(page.getByRole('button', { name: 'Na liście' })).toBeDisabled()
  await page.getByRole('region', { name: 'Lista zakupów' }).getByRole('link', { name: 'Lista zakupów' }).click()
  const removed = confirmed(page, 'DELETE', '/api/v1/shopping/items/')
  await page.getByRole('button', { name: `Usuń z listy: ${name}` }).click()
  await removed
})

test('the way back from a product leads to the list as it was left', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  // Fifteen things of each, of which one is the same in all.
  await chooseChains(page, 'Aldi', 'Auchan', 'Dealz', 'Kaufland', 'Netto', 'Spar', 'Żabka')
  await expect(total(page, '99 produktów')).toBeVisible()
  await expect(cards(page)).toHaveCount(48)
  const more = page.getByRole('button', { name: 'Pokaż więcej' })
  await more.click()
  await expect(cards(page)).toHaveCount(96)
  const far = cards(page).nth(75)
  await far.scrollIntoViewIfNeeded()
  const place = () => far.evaluate(card => Math.round(card.getBoundingClientRect().top))
  const left = await place()
  const name = await far.getByRole('link').innerText()

  // Whichever way leads back: the button of the browser, or the link on the page.
  for (const back of [() => page.goBack(), () => toProducts(page)]) {
    await openCard(page, far, name)
    // A new page begins at its top.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    await back()
    await expect(cards(page)).toHaveCount(96)
    await expect(chainRow(page).getByRole('button', { name: 'Kaufland', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(place).toBe(left)
  }
  // The list goes on from there, to its end.
  await more.click()
  await expect(cards(page)).toHaveCount(99)
  await expect(more).toHaveCount(0)
})

test('a product is at its address, also without a signal, and an address with nothing at it says so', async ({ page, context }) => {
  await logIn(page)
  const bread = title(page, 'Chleb żytni')
  const missing = page.getByText('Nie ma tu takiego produktu')
  /** Keeps back one answer of the server for a moment; says whether it has come. */
  async function late(answer: RegExp) {
    let came = false
    await context.route(answer, async (route) => {
      await new Promise(resolve => setTimeout(resolve, 1_000))
      came = true
      await route.continue()
    })
    return () => came
  }

  // The first page this device ever opens of the products: the bread is the first thing it says.
  await late(/\/api\/v1\/shop-products\/lidl-11000002$/)
  await page.goto('/nutrition/products/lidl-11000002')
  await expect(bread.or(missing)).toBeVisible()
  expect(await bread.or(missing).innerText()).toBe('Chleb żytni')
  await context.unrouteAll()
  await page.reload()
  await expect(bread).toBeVisible()

  // Opened anew with nobody to answer, it comes from the device.
  await installed(page)
  await page.reload()
  await expect(bread).toBeVisible()
  await written(page)
  await context.setOffline(true)
  await page.reload()
  await expect(bread).toBeVisible()
  await expect(page.getByRole('main')).toContainText('4,99 zł')
  await expect(page.getByRole('region', { name: 'Historia cen' }).getByRole('listitem')).toHaveText([/strona sieci$/])
  await context.setOffline(false)

  // Whoever answers last may be the one who has it: nothing is missing before that.
  for (const last of [/\/api\/v1\/shop-products\/nie-ma-takiego$/, /\/api\/v1\/shop-products\/mine\?/, /\/api\/v1\/offers\?/, /\/api\/v1\/offers\/ended\?/]) {
    const came = await late(last)
    await page.goto('/nutrition/products/nie-ma-takiego')
    await expect(missing).toBeVisible()
    expect(came(), `it says so before ${last} has answered`).toBe(true)
    await context.unrouteAll()
  }
  await toProducts(page)
  await expect(cards(page, 'Chleb żytni')).toBeVisible()
})

test('the page of a product says what it has cost, and a price typed in can be put right', async ({ page }) => {
  await logIn(page)
  const history = page.getByRole('region', { name: 'Historia cen' })
  const rows = history.getByRole('listitem')
  const chart = history.getByRole('img', { name: /^Cena: / })
  /** A day in words, as the history has it. */
  const inWords = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('pl', { day: 'numeric', month: 'long', timeZone: 'UTC' })

  // What the leaflet asks now, and what the page of the shop asked before that.
  await page.goto('/nutrition/products')
  await openCard(page, cards(page, 'Papryka czerwona'), 'Papryka czerwona')
  await expect(rows.filter({ hasText: /^8,99\szł\/kg.* · promocja$/ })).toHaveCount(1)
  await expect(rows.filter({ hasText: /^11,99\szł\/kg.* · strona sieci$/ })).toHaveCount(1)
  await expect(history).toContainText(/Najniższa cena, jaką znamy: 8,99\szł\/kg, /)
  await expect(chart).toBeVisible()

  // Where nobody has said a price, the person begins. How it is sold is known already.
  await toProducts(page)
  await openCard(page, cards(page, 'Banan'), 'Banan')
  await expect(history).toContainText('Nie znamy jeszcze żadnej ceny.')
  await history.getByRole('button', { name: 'Wpisz cenę' }).click()
  const dialog = page.getByRole('dialog')
  const day = dialog.getByLabel('Z którego dnia')
  await expect(dialog.getByRole('radio', { name: 'kilogram (na wagę)' })).toBeChecked()
  await expect(day).toHaveValue(personDay(0))
  /** Types a price into the form that is open. */
  async function save(price: string, date?: string) {
    await dialog.getByLabel('Cena (zł)').fill(price)
    if (date !== undefined) await day.fill(date)
    await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  }
  await save('6,49')
  await expect(rows).toHaveText([/^6,49\szł\/kg.* · Twoja cena$/])
  // One price is no history yet: nothing is drawn, and nothing is called the lowest.
  await expect(chart).toHaveCount(0)
  await expect(history).not.toContainText('Najniższa cena')

  // It was another price on another day, and that day cannot be tomorrow.
  await history.getByRole('button', { name: new RegExp(`^Popraw cenę: 6,49\\szł/kg, ${inWords(personDay(0))}$`) }).click()
  await save('5,99', personDay(1))
  await expect(dialog.getByText('Wybierz dzień, dzisiejszy albo wcześniejszy.')).toBeVisible()
  await save('5,99', personDay(-10))
  await expect(dialog).toHaveCount(0)
  await expect(rows).toHaveText([/^5,99\szł\/kg/])
  await expect(rows).toContainText(inWords(personDay(-10)))

  // Today's price stands next to it, not in its place.
  await page.getByRole('button', { name: 'Wpisz nową cenę' }).click()
  await save('6,79')
  await expect(rows).toHaveText([/^6,79\szł\/kg/, /^5,99\szł\/kg/])
  await expect(chart).toBeVisible()
  await expect(history).toContainText(new RegExp(`Najniższa cena, jaką znamy: 5,99\\szł/kg, ${inWords(personDay(-10))}\\.`))
  await expect(page.getByRole('main')).toContainText(`Twoja cena z ${said(personDay(0))}`)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/price-history.png', fullPage: true })

  // The server has them as well, and a slip can be taken back altogether.
  await page.reload()
  await expect(rows).toHaveCount(2)
  for (const left of [1, 0]) {
    await history.getByRole('button', { name: /^Popraw cenę: / }).first().click()
    await dialog.getByRole('button', { name: 'Usuń cenę' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(rows).toHaveCount(left)
  }
  await expect(history).toContainText('Nie znamy jeszcze żadnej ceny.')
})

test('a picture that did not come is asked for again', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  const name = 'Makaron pełnoziarnisty świderki 500 g'
  await openCard(page, cards(page, name), name)
  const picture = page.getByRole('img', { name: `Zdjęcie: ${name}` })
  const address = await picture.getAttribute('src')
  // Whose it is stands in the address: the browser keeps it for a week, and by then it may be another one.
  expect(address).toMatch(/\/picture\?of=shop$/)
  let asked = 0
  await context.route(url => `${url.pathname}${url.search}` === address, async (route) => {
    asked++
    if (asked === 1) await route.fulfill({ status: 503 })
    else await route.continue()
  })
  await page.reload()
  await expect(title(page, name)).toBeVisible()
  // Until then an icon stands in its place. The last place there is gets five seconds before it is asked again.
  await expect.poll(() => asked).toBe(1)
  await expect(picture).toHaveCount(0)
  await expect(picture).toBeVisible({ timeout: 10_000 })
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(300)
  expect(asked).toBe(2)
})

test('a thing seen only in leaflets goes with its last offer, and its page with it', async ({ page }) => {
  await logIn(page)
  const typed = { chain: 'Dino', category: null, amount: 150, unit: 'g', regularPriceGr: null, condition: null }
  const cocoa = { ...typed, name: 'Kakao Wieczorne 150 g', product: 'kakao' }
  const [over, now, next] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
  const response = await page.request.put('/api/v1/offers', {
    data: {
      items: [
        { id: now, offer: { ...cocoa, priceGr: 1299, validFrom: personDay(0), validTo: personDay(2) } },
        { id: next, offer: { ...cocoa, priceGr: 1199, validFrom: personDay(3), validTo: personDay(5) } },
        { id: over, offer: { ...typed, name: 'Kawa Zbożowa 150 g', product: 'kawa zbożowa', priceGr: 799, validFrom: personDay(-8), validTo: personDay(-2) } }
      ]
    }
  })
  expect(response.ok(), await response.text()).toBe(true)

  await page.goto('/nutrition/products')
  await openCard(page, cards(page, cocoa.name), cocoa.name)
  await expect(page).toHaveURL(`/nutrition/products/${now}`)
  await expect(offersOf(page)).toHaveCount(2)
  const removeFirst = () => offersOf(page).first().getByRole('button', { name: /^Usuń promocję: / }).click()
  // The offer that gave the page its address goes, but not the thing: it is at the address of the other one.
  await removeFirst()
  await expect(page).toHaveURL(`/nutrition/products/${next}`)
  await expect(title(page, cocoa.name)).toBeFocused()
  await expect(offersOf(page)).toHaveCount(1)
  await expect(offersOf(page)).toContainText('11,99 zł')
  await removeFirst()
  await expect(page).toHaveURL(/\/nutrition\/products$/)
  await expect(cards(page).first()).toBeVisible()
  await expect(cards(page, cocoa.name)).toHaveCount(0)
  // Nothing leads back to a page with nothing on it.
  await page.goBack()
  await expect(page).toHaveURL(/\/nutrition\/products$/)

  // One whose offer is over has a page too, until the person has had enough of it.
  await openCard(page, cards(page, 'Kawa Zbożowa 150 g'), 'Kawa Zbożowa 150 g')
  await expect(offersOf(page)).toContainText(`Była od ${said(personDay(-8))} do ${said(personDay(-2))}`)
  await page.getByRole('button', { name: 'Usuń z produktów' }).click()
  await expect(page).toHaveURL(/\/nutrition\/products$/)
  await expect(cards(page).first()).toBeVisible()
  await expect(cards(page, 'Kawa Zbożowa 150 g')).toHaveCount(0)
})

test('offers stand at the shopping list, also without a signal', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  await page.getByLabel('Szukaj produktu').fill('papryka')
  await expect(cards(page)).toHaveCount(1)
  const added = confirmed(page, 'PUT', '/api/v1/shopping/items/', 'Papryka czerwona')
  await page.getByRole('button', { name: 'Dodaj do listy zakupów: Papryka czerwona' }).click()
  await added
  await expect(page.getByRole('button', { name: 'Jest na liście zakupów: Papryka czerwona' })).toBeDisabled()

  await page.goto('/nutrition/shopping')
  // The category of the offer puts it on the right shelf.
  const vegetables = page.getByRole('region', { name: 'Warzywa i owoce' })
  await expect(vegetables.getByText(`Lidl: 8,99 zł/kg, do ${said(personDay(3))}`)).toBeVisible()

  await context.setOffline(true)
  await page.getByLabel('Co kupić?').fill('Masło')
  await page.getByLabel('Co kupić?').press('Enter')
  await expect(page.getByText(`Lidl: 5,99 zł (29,95 zł/kg), do ${said(personDay(3))}`)).toBeVisible()
  await expect(page.getByText('Masło ekstra 82% Łąka · z aplikacją')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping-offers.png', fullPage: true })
  await page.getByRole('button', { name: 'W koszyku: Masło' }).click()
  await expect(page.getByText('Masło ekstra 82% Łąka')).toHaveCount(0)
  // The products are on the device too, each with its page: they are looked at in a shop.
  await page.getByRole('link', { name: 'Produkty', exact: true }).click()
  await expect(cards(page, 'Papryka czerwona')).toContainText('Na liście')
  await openCard(page, cards(page, 'Papryka czerwona'), 'Papryka czerwona')
  await expect(offersOf(page)).toContainText('8,99 zł/kg')
  await page.goBack()
  await expect(title(page, 'Produkty')).toBeVisible()
  await page.goBack()
  await context.setOffline(false)
  await expect(page.getByText(/czeka na połączenie|czekają na połączenie/)).toHaveCount(0)
})

test('recipes say what is on offer, and can be narrowed down to those', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/recipes?tab=ready')
  const rows = page.getByRole('main').getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  const all = await rows.count()
  await page.getByRole('button', { name: 'Z promocji' }).click()
  // Under it stands the score of the dish.
  await expect(rows.first()).toContainText(/\d+ składnik\S* w promocji/)
  expect(await rows.count()).toBeLessThan(all)
  expect(await rows.filter({ hasNotText: 'w promocji' }).count()).toBe(0)
  await page.screenshot({ path: 'test-results/screens/recipes-offers.png' })

  await page.getByRole('link', { name: /^Krem z dyni/ }).click()
  const ingredients = page.getByRole('region', { name: 'Składniki', exact: true })
  await expect(ingredients.getByText(`Lidl: 2,49 zł/kg, do ${said(personDay(3))}`)).toBeVisible()
  await expect(ingredients.getByText('Marchew polska luz')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe-offers.png', fullPage: true })
  await page.getByRole('button', { name: 'Do listy zakupów' }).click()
  await expect(page.getByRole('dialog').getByText('Marchew polska luz')).toBeVisible()
})

test('what is picked becomes a meal: recipes that are there, and new ones when asked for', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  await pressed(page.getByRole('button', { name: 'Do posiłku: Makaron pełnoziarnisty świderki 500 g (Kłosek)' }))
  const bananas = page.getByRole('button', { name: 'Do posiłku: Banan' })
  await pressed(bananas)
  await bananas.click()
  await expect(bananas).toHaveAttribute('aria-pressed', 'false')
  await page.getByLabel('Szukaj produktu').fill('papryka')
  await pressed(page.getByRole('button', { name: 'Do posiłku: Papryka czerwona' }))
  await page.screenshot({ path: 'test-results/screens/meal-picking.png' })
  await page.getByRole('link', { name: 'Ułóż posiłek (2)' }).click()

  // At once, and without asking anybody: what can be made of them, and what else it takes.
  const picked = page.getByRole('region', { name: 'Wybrane produkty' })
  await expect(picked.getByRole('listitem')).toHaveText([/^Makaron pełnoziarnisty świderki 500 g \(Kłosek\)\s*Biedronka$/, /^Papryka czerwona\s*Lidl$/])
  const ready = page.getByRole('region', { name: 'Pasujące przepisy' })
  await expect(ready.getByRole('listitem').first()).toBeVisible()
  await expect(ready.getByRole('listitem').filter({ hasText: 'Spaghetti z pomidorami i mozzarellą' })).toContainText('Użyjesz: Makaron pełnoziarnisty świderki 500 g (Kłosek)')
  await expect(ready.getByRole('listitem').filter({ hasText: 'Spaghetti z pomidorami i mozzarellą' })).toContainText(/Trzeba jeszcze: .*czosnek/)

  // New ones only when asked for, after saying what is sent and what it costs.
  const composed = page.getByRole('region', { name: 'Nowe przepisy od AI' })
  await expect(composed.getByText('trafią do firmy Anthropic')).toBeVisible()
  await expect(composed.getByText('do 10 centów z miesięcznego budżetu AI')).toBeVisible()
  await expect(composed.getByRole('listitem')).toHaveCount(0)
  await fitsTheScreen(page)
  const asked = page.waitForRequest(request => request.url().endsWith('/recipes/ideas'))
  await composed.getByRole('button', { name: 'Ułóż nowe' }).click()
  expect((await asked).postDataJSON()).toEqual({
    products: [{ name: 'Makaron pełnoziarnisty świderki 500 g (Kłosek)', foodId: expect.any(String) }, { name: 'Papryka czerwona', foodId: null }],
    servings: 2,
    without: []
  })
  const roasted = composed.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Makaron z pieczoną papryką' }) })
  await expect(roasted).toContainText('35 min · 2 porcje')
  await expect(roasted).toContainText('Użyjesz: Makaron pełnoziarnisty świderki 500 g (Kłosek), Papryka czerwona')
  await expect(roasted).toContainText('Trzeba jeszcze: czosnek, oliwa z oliwek')
  await expect(roasted.getByText('Ugotuj makaron.')).toHaveCount(0)
  await roasted.getByRole('button', { name: 'Pokaż przepis: Makaron z pieczoną papryką' }).click()
  await expect(roasted.getByText('Ugotuj makaron.')).toBeVisible()
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/meal-creator.png', fullPage: true })
  const phone = page.viewportSize()!
  for (const width of [768, 1366, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await fitsTheScreen(page)
    await page.screenshot({ path: `test-results/screens/meal-creator-${width}.png`, fullPage: true })
  }
  await page.setViewportSize(phone)

  // What it takes goes on the list, and the recipe among those of the person, only when they say so.
  await roasted.getByRole('button', { name: 'Dodaj składniki do listy: Makaron z pieczoną papryką' }).click()
  await expect(page.getByRole('dialog').getByText('Oliwa z oliwek')).toBeVisible()
  await page.keyboard.press('Escape')
  const saved = confirmed(page, 'PUT', '/api/v1/recipes/', 'Makaron z pieczoną papryką')
  await roasted.getByRole('button', { name: 'Zapisz przepis: Makaron z pieczoną papryką' }).click()
  await saved
  await expect(roasted.getByRole('link', { name: 'Zapisany, otwórz: Makaron z pieczoną papryką' })).toBeVisible()
  await composed.getByRole('button', { name: 'Usuń propozycję: Sałatka makaronowa' }).click()
  await expect(composed.getByRole('heading', { level: 3 })).toHaveText(['Makaron z pieczoną papryką'])

  // Both stay on the device; the shelf is one tab away, as it was left.
  await page.getByRole('tab', { name: 'Produkty' }).click()
  await expect(page.getByLabel('Szukaj produktu')).toHaveValue('papryka')
  await page.getByRole('tab', { name: 'Kreator posiłków' }).click()
  await expect(page).toHaveURL(/\?tab=meals$/)
  await page.reload()
  await expect(picked.getByRole('listitem')).toHaveCount(2)
  await roasted.getByRole('link', { name: 'Zapisany, otwórz: Makaron z pieczoną papryką' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Makaron z pieczoną papryką' })).toBeVisible()
  // The very pasta that was picked, with what its label says, not just any.
  await expect(page.getByRole('region', { name: 'Składniki', exact: true })).toContainText('Makaron pełnoziarnisty świderki 500 g')
  await page.goBack()
  await picked.getByRole('button', { name: 'Wyczyść' }).click()
  await expect(page.getByText('Przy produkcie naciśnij „Do posiłku”.')).toBeVisible()
  await expect(ready).toHaveCount(0)
})

test('the server loads leaflets by itself once it is told to', async ({ page }) => {
  // The longest story here: a round of leaflets, three widths of the screen and the filters. It takes
  // some 25 seconds on a free machine, and ran out of the usual 30 at its last line on a busy one.
  test.slow()
  await logIn(page)
  await page.goto('/nutrition/products')
  await page.getByRole('link', { name: 'Wczytuj same' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Wczytuj same' })).toBeVisible()
  // It says where the pages go, what it may cost, and that nobody checks them, before it is switched on.
  await expect(page.getByText('Strony gazetek trafiają do firmy Anthropic')).toBeVisible()
  await expect(page.getByText('idzie najwyżej 5,00 USD miesięcznie')).toBeVisible()
  await expect(page.getByText('Nikt nie sprawdza tych promocji przed zapisem')).toBeVisible()

  // A shop the person goes to is ticked already.
  await expect(page.getByRole('checkbox', { name: 'Lidl' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Lidl' }).click()
  await page.getByRole('switch', { name: 'Wczytuj gazetki w tle' }).click()
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Wybierz co najmniej jeden sklep.')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Dino' }).click()
  await page.getByRole('checkbox', { name: 'Netto' }).click()
  await expect(page.getByLabel('Jak często')).toHaveText('Co 2 dni')
  await page.getByLabel('Jak często').click()
  await page.getByRole('option', { name: 'Co 3 dni' }).click()
  await page.getByRole('button', { name: 'Zapisz' }).click()

  // One chain answers; the site of the other one has changed, and the screen says so.
  const state = page.getByRole('region', { name: 'Co się wczytało' })
  await expect(state.getByText('2 promocje · 2 z 2 stron')).toBeVisible({ timeout: 20_000 })
  await expect(state.getByText('Nie udało się pobrać wszystkiego: Netto.')).toBeVisible()
  await expect(state.getByRole('status')).toHaveText(/^Ostatnio: \S+, \d\d:\d\d\. Następnym razem: \S+, \d\d:\d\d\.$/)
  await page.screenshot({ path: 'test-results/screens/leaflets-auto.png', fullPage: true })

  await page.getByRole('link', { name: 'Produkty' }).click()
  await expect(page.getByRole('link', { name: 'Wczytują się co 3 dni' })).toBeVisible()
  const dino = cards(page, 'Dino')
  await expect(dino).toHaveCount(3)
  await expect(dino.getByText('Wczytana sama, niesprawdzona.')).toHaveCount(3)
  // What the leaflet names comes from its own page, with a price nobody had to read and a barcode that says what it is.
  const curd = cards(page, 'Twaróg chudy 250g')
  await expect(curd).toContainText('2,99 zł')
  await expect(curd).toContainText('wcześniej 3,99 zł')
  await expect(curd).toContainText('Twaróg chudy · 85 kcal, białko 19 g w 100 g')
  await expect(curd.getByRole('link', { name: 'Zobacz w źródle' })).toHaveAttribute('href', 'https://marketdino.pl/produkt/x-31')
  // The model chose a product among those found by the name, and the screen says it was the model.
  const first = cards(page, 'Twaróg półtłusty strona 1')
  await expect(first.getByRole('link', { name: 'Zobacz w źródle' })).toHaveAttribute('href', 'https://marketdino.pl/gazetki/lista/standard')
  await expect(first).toContainText('Twaróg półtłusty · 115 kcal, białko 18 g w 100 g · dopasowane przez AI')
  // 18 g of protein in 115 kcal, 3,7 g of sugars and 0,1 g of salt in 100 g; 4 g of fat is more than "low".
  for (const claim of ['Dużo białka', 'Mało cukru', 'Mało soli']) await expect(first.getByText(claim, { exact: true })).toBeVisible()
  await expect(first.getByText('Mało tłuszczu', { exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/offers-unchecked.png', fullPage: true })

  // The aisle stands on every card, and one shop or more can be looked at alone.
  await expect(first.getByText('Nabiał i jajka', { exact: true })).toBeVisible()
  const inShops = page.getByRole('group', { name: 'Z których sklepów' })
  await pressed(inShops.getByRole('button', { name: 'Dino' }))
  await expect(cards(page)).toHaveCount(3)
  await pressed(inShops.getByRole('button', { name: 'Biedronka' }))
  await expect(cards(page)).toHaveCount(7)
  await inShops.getByRole('button', { name: 'Biedronka' }).click()
  await inShops.getByRole('button', { name: 'Dino' }).click()
  await expect(cards(page, 'Lidl').first()).toBeVisible()

  // Side by side on a large screen, one under another on a phone.
  const inFirstRow = () => cards(page).evaluateAll(cards => cards.filter(card => card.getBoundingClientRect().top === cards[0]!.getBoundingClientRect().top).length)
  expect(await inFirstRow()).toBe(1)
  const phone = page.viewportSize()!
  for (const [width, columns] of [[768, 2], [1366, 3], [1920, 4]] as const) {
    await page.setViewportSize({ width, height: 1000 })
    await expect.poll(inFirstRow).toBe(columns)
    await page.screenshot({ path: `test-results/screens/products-${width}.png`, fullPage: true })
  }
  await page.setViewportSize(phone)

  // What a label may say of the product narrows the list: high in protein are three cheeses, the chicken and the eggs, and none of them has fibre.
  const claims = page.getByRole('group', { name: 'Cechy produktu' })
  await pressed(claims.getByRole('button', { name: 'Dużo białka' }))
  await expect(cards(page)).toHaveCount(5)
  await expect(page.getByText('Widać tylko produkty, o których wiadomo, co mają w 100 g.')).toBeVisible()
  await claims.getByRole('button', { name: 'Źródło błonnika' }).click()
  await expect(page.getByText('Nic nie pasuje. Zmień słowo albo filtry.')).toBeVisible()
  await claims.getByRole('button', { name: 'Źródło błonnika' }).click()
  await claims.getByRole('button', { name: 'Dużo białka' }).click()
  // 250 g with 18 g of protein in 100 g, for 3,99 zł.
  await page.getByLabel('Kolejność').click()
  await page.getByRole('option', { name: 'Najwięcej białka za 1 zł' }).click()
  await expect(first).toContainText('11,3 g białka za 1 zł')

  await page.getByRole('link', { name: 'Wczytują się co 3 dni' }).click()
  await page.getByRole('switch', { name: 'Wczytuj gazetki w tle' }).click()
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Następnym razem:')).toHaveCount(0)
})

test('an offer the server has read says what product it is, and the person has the last word', async ({ page }) => {
  // Few people need the products of a similar name, so nobody asks for them until they are unfolded.
  let askedForSimilar = 0
  page.on('request', (request) => {
    if (/^\/api\/v1\/offers\/[^/]+\/products$/.test(new URL(request.url()).pathname)) askedForSimilar++
  })
  await logIn(page)
  await page.goto('/nutrition/products')
  const name = 'Twaróg półtłusty strona 1'
  const card = cards(page, name)
  // What it looks like: cut out of the page of the leaflet.
  const isDrawn = (picture: Locator) => expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(100)
  await isDrawn(card.locator('img'))
  await openCard(page, card, name)
  await isDrawn(page.getByRole('img', { name: `Zdjęcie: ${name}` }))
  await expect(offersOf(page)).toContainText('Wczytana sama, niesprawdzona.')
  await expect(offersOf(page).getByRole('link', { name: 'Zobacz w źródle' })).toHaveAttribute('href', 'https://marketdino.pl/gazetki/lista/standard')
  const product = page.getByRole('region', { name: 'Co to za produkt' })
  await expect(product).toContainText('Mleczarnia Testowa · 250 g')
  await expect(product).toContainText('Dopasowała AI. Sprawdź, czy to ten.')
  await isDrawn(product.locator('img'))
  expect(askedForSimilar).toBe(0)
  await product.getByRole('button', { name: 'Pokaż podobne' }).click()
  const similar = product.getByRole('region', { name: 'Produkty o podobnej nazwie' })
  const cheese = similar.getByRole('listitem').filter({ hasText: 'Twaróg półtłusty' }).filter({ hasText: 'Mleczarnia Testowa' })
  await expect(cheese).toContainText('W 100 g: 115 kcal, białko 18 g, tłuszcz 4 g, węglowodany 3,7 g')
  await expect(cheese).toContainText('Wskazany')
  await isDrawn(cheese.locator('img'))
  await expect(similar.getByText('© autorzy Open Food Facts (ODbL i CC BY-SA). Stan na 20 grudnia 2026.')).toBeVisible()
  expect(askedForSimilar).toBe(1)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/offer-product.png', fullPage: true })

  // The person may say it is not this one, and then which one it is.
  await product.getByRole('button', { name: 'To nie ten' }).click()
  await expect(product).toContainText('Nie wiadomo jeszcze, jaki to produkt.')
  await cheese.getByRole('button', { name: 'To ten produkt: Twaróg półtłusty' }).click()
  await expect(product).toContainText('Wskazano przez Ciebie.')
  await expect(cheese).toContainText('Wskazany')

  // Nothing is taken over without being compared with the label.
  await cheese.getByRole('button', { name: 'Dodaj do moich produktów' }).click()
  const form = page.getByRole('dialog', { name: 'Porównaj z etykietą' })
  await expect(form.getByLabel('Nazwa')).toHaveValue('Twaróg półtłusty')
  await expect(form.getByLabel('Węglowodany (g)')).toHaveValue('3,7')
  await page.screenshot({ path: 'test-results/screens/offer-compare.png', animations: 'disabled' })
  await form.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(form).toHaveCount(0)
  await expect(cheese.getByText('Jest w Twoich produktach')).toBeVisible()

  // Saved by the person, it is checked.
  await offersOf(page).getByRole('button', { name: `Popraw: ${name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click()
  await expect(offersOf(page)).toHaveCount(1)
  await expect(offersOf(page)).not.toContainText('niesprawdzona')
  await page.goBack()
  await expect(card).toContainText('Twaróg półtłusty · 115 kcal, białko 18 g w 100 g')
  await expect(card).not.toContainText('dopasowane przez AI')
  await expect(cards(page, 'Dino').getByText('Wczytana sama, niesprawdzona.')).toHaveCount(2)
})

test('the list costs what the shops ask, and a price paid counts next time', async ({ page }) => {
  await logIn(page)
  // A second shop to compare with.
  await page.goto('/nutrition/shops')
  const place = page.getByLabel('Miejscowość, ulica albo kod')
  await place.fill('Lublin, ul. Długa')
  await place.press('Enter')
  await page.getByRole('button', { name: 'Dodaj do Twoich sklepów: Biedronka' }).click()
  await expect(page.getByRole('region', { name: 'Twoje sklepy' }).getByText('Długa 12a, Lublin')).toBeVisible()

  await page.goto('/nutrition/shopping')
  for (const name of ['Mleko', 'Chleb']) {
    await page.getByLabel('Co kupić?').fill(name)
    await page.getByLabel('Co kupić?').press('Enter')
  }
  const costs = page.getByRole('region', { name: 'Koszt w sklepach' })
  // Prices are written with a space that does not break before "zł".
  await expect(costs.getByText(/^Lidl: ok\. [\d,]+\szł za \d+ z \d+ pozycji$/)).toBeVisible()
  await expect(costs.getByText(/^Biedronka: ok\. 4,29\szł za 1 z \d+ pozycji$/)).toBeVisible()
  await expect(costs.getByText(/^Najtaniej: ok\. [\d,]+\szł w 2 sklepach$/)).toBeVisible()
  await expect(costs.getByText(/Open Prices: © autorzy Open Food Facts, licencja ODbL, stan na 15\.12\.2026\./)).toBeVisible()
  // Prices outside offers say where they come from.
  await expect(page.getByText('Lidl · 3,89 zł · Open Prices, 10.12')).toBeVisible()
  await expect(page.getByText('Biedronka · 4,29 zł · Open Prices, 28.11')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping-costs.png', fullPage: true })

  await page.getByRole('tab', { name: 'Według sklepów' }).click()
  await expect(page.getByRole('region', { name: 'Biedronka', exact: true }).getByText('Chleb')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lidl', exact: true }).getByText('Mleko', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Według działów' }).click()

  // A chain can be left out of the comparison.
  await costs.getByRole('button', { name: 'Biedronka' }).click()
  await expect(costs.getByText(/^Biedronka:/)).toHaveCount(0)
  await expect(costs.getByText(/^Najtaniej/)).toHaveCount(0)
  await costs.getByRole('button', { name: 'Biedronka' }).click()
  await expect(costs.getByText(/^Najtaniej/)).toBeVisible()

  // What it cost in the end is the price next time.
  await page.getByRole('button', { name: 'W koszyku: Mleko', exact: true }).click()
  await page.getByRole('button', { name: 'Ile kosztowało: Mleko?', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(dialog.getByText('Wpisz cenę.')).toBeVisible()
  await dialog.getByLabel('Cena (zł)').fill('3,49')
  const saved = confirmed(page, 'PUT', '/api/v1/prices/', 'Mleko')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await saved
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Jeszcze do kupienia: Mleko', exact: true }).click()
  await expect(page.getByText(`Lidl · 3,49 zł · Twoja cena z ${said(personDay(0))}`)).toBeVisible()

  // A recipe says what its ingredients cost, and the form what is on offer.
  await page.goto('/nutrition/recipes?tab=ready')
  await page.getByRole('link', { name: /^Krem z dyni/ }).click()
  const ingredients = page.getByRole('region', { name: 'Składniki', exact: true })
  await expect(ingredients.getByText(/^Składniki: ok\. [\d,]+\szł, [\d,]+\szł na porcję\.$/)).toBeVisible()
  await expect(ingredients.getByText(/^Z ceną: \d+ z \d+ składników · W promocji: [1-9]\d*$/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe-cost.png', fullPage: true })
  await page.goto('/nutrition/recipes/new')
  await page.getByLabel('Dodaj składnik').fill('marchew')
  await expect(page.getByText(`Lidl: 2,49 zł/kg, do ${said(personDay(3))}`).first()).toBeVisible()
})

test('the page of a product says where it is sold, what is like it and what can be cooked of it', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  await cards(page, 'Makaron pełnoziarnisty świderki 500 g').getByRole('link', { name: 'Makaron pełnoziarnisty świderki 500 g', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Makaron pełnoziarnisty świderki 500 g' })).toBeVisible()
  // What is known is known of the chain. Then the shop of the person, and the way to it.
  const shops = page.getByRole('region', { name: 'Gdzie kupić' })
  await expect(shops).toContainText('Biedronka pokazuje to na swojej stronie. Nie wiemy, czy dziś leży na półce.')
  await expect(shops.getByRole('listitem')).toContainText('Długa 12a, Lublin')
  await expect(shops.getByRole('link', { name: 'Biedronka na mapie' })).toHaveAttribute('href', /^https:\/\/www\.openstreetmap\.org\//)
  // The only pasta there is: nothing is like it, and nothing is said about that.
  await expect(page.getByRole('region', { name: 'Podobne produkty' })).toHaveCount(0)
  const cooked = page.getByRole('region', { name: 'Co z tego ugotujesz' })
  const spaghetti = cooked.getByRole('listitem').filter({ hasText: 'Spaghetti z pomidorami i mozzarellą' })
  await expect(spaghetti).toContainText(/\d+ kcal i \d+ g białka w porcji/)
  await expect(spaghetti).toContainText(/Trzeba jeszcze: .*czosnek/)
  await expect(spaghetti).not.toContainText('Użyjesz')
  await expect(spaghetti.getByRole('link')).toHaveAttribute('href', /^\/nutrition\/recipes\//)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/product-page.png', fullPage: true })

  // Into the meal creator with it, and a second time it is not taken back.
  const picked = page.getByRole('region', { name: 'Wybrane produkty' })
  for (const _ of [1, 2]) {
    await cooked.getByRole('button', { name: 'Ułóż z tym posiłek' }).click()
    await expect(page).toHaveURL(/\?tab=meals$/)
    await expect(picked.getByRole('listitem')).toHaveText([/^Makaron pełnoziarnisty świderki 500 g \(Kłosek\)\s*Biedronka$/])
    await page.goBack()
    await expect(cooked).toBeVisible()
  }
  await page.goto('/nutrition/products?tab=meals')
  await picked.getByRole('button', { name: 'Wyczyść' }).click()

  // A shop of the person, with its hours and the way to it.
  await page.goto('/nutrition/products/lidl-11000002')
  await expect(page.getByRole('heading', { level: 1, name: 'Chleb żytni' })).toBeVisible()
  await expect(shops).toContainText('Lidl pokazuje to na swojej stronie.')
  await expect(shops.getByRole('link', { name: 'Lidl na mapie' })).toHaveAttribute('href', /^https:\/\/www\.openstreetmap\.org\//)
  await expect(shops).toContainText('pon.–sob. 06:00–22:00 · niedz. zamknięte')

  // Cheeses of the leaflets are like each other. One leads to the page of the next.
  await page.goto('/nutrition/products')
  await cards(page, 'Twaróg półtłusty strona 1').getByRole('link', { name: 'Twaróg półtłusty strona 1', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Twaróg półtłusty strona 1' })).toBeVisible()
  // The person follows no shop of this chain.
  await expect(shops).toContainText('Dino ma to w promocji. Nie wiemy, czy dziś leży na półce.')
  await expect(shops).toContainText('Nie masz wybranego sklepu tej sieci.')
  await expect(shops.getByRole('link', { name: 'Wybierz sklepy' })).toHaveAttribute('href', '/nutrition/shops')
  const alike = page.getByRole('region', { name: 'Podobne produkty' })
  await expect(alike.getByRole('listitem')).toHaveText([/^\s*Twaróg półtłusty strona 2\s*Dino/, /^\s*Twaróg chudy 250g\s*Dino/])
  await alike.getByRole('link', { name: 'Twaróg półtłusty strona 2' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Twaróg półtłusty strona 2' })).toBeVisible()
  await fitsTheScreen(page)
})

// ---- the page of a product, when things change around it ------------------------------------------

/** What an offer of a shop is when a test says nothing else of it. */
const LEAFLET = { chain: 'Dino', category: null, amount: 150, unit: 'g', regularPriceGr: null, condition: null }
/** Offers as the form would save them, without filling it in each time. Gives their ids. */
async function saveOffers(page: Page, offers: { name: string, product: string, priceGr: number | null, validFrom: string, validTo: string, chain?: string }[]): Promise<string[]> {
  const items = offers.map(offer => ({ id: crypto.randomUUID() as string, offer: { ...LEAFLET, ...offer } }))
  const response = await page.request.put('/api/v1/offers', { data: { items } })
  expect(response.ok(), await response.text()).toBe(true)
  return items.map(({ id }) => id)
}
/** Nothing of them is left for the tests that come after. */
async function removeOffers(page: Page, ids: string[]) {
  for (const id of ids) await page.request.delete(`/api/v1/offers/${id}`)
}
const offline = (page: Page) => page.getByText('Nie udało się wczytać najnowszych danych')
const retry = (page: Page) => page.getByRole('button', { name: 'Spróbuj ponownie' })
/** The person comes back to the app, on the day it is by then. */
const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

test('the address of an older offer leads to the thing, also when the thing goes', async ({ page, context }) => {
  await logIn(page)
  const cocoa = { name: 'Kakao Zimowe 150 g', product: 'kakao' }
  const [older, last] = await saveOffers(page, [
    { ...cocoa, priceGr: 1099, validFrom: personDay(-20), validTo: personDay(-14) },
    { ...cocoa, priceGr: 1199, validFrom: personDay(-9), validTo: personDay(-3) }
  ]) as [string, string]
  await page.goto(`/nutrition/products/${older}`)
  await expect(title(page, cocoa.name)).toBeVisible()
  await expect(offersOf(page)).toContainText(`Była od ${said(personDay(-9))} do ${said(personDay(-3))}`)
  // The device knows it too.
  await installed(page)
  await page.reload()
  await expect(title(page, cocoa.name)).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(title(page, cocoa.name)).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Usuń z produktów' }).click()
  await expect(page).toHaveURL(/\/nutrition\/products$/)
  // Whoever goes on with a keyboard begins at the title of the page this led to.
  await expect(title(page, 'Produkty')).toBeFocused()
  await page.goto(`/nutrition/products/${older}`)
  await expect(title(page, 'Nie ma tu takiego produktu')).toBeVisible()
  await removeOffers(page, [older, last])
})

test('a list that did not come is said to be missing, and nothing else is', async ({ page, context }) => {
  await logIn(page)
  const fails = (answer: RegExp) => context.route(answer, route => route.fulfill({ status: 500, json: { type: 'about:blank', title: 'Error', status: 500, code: 'internal_error' } }))
  const missing = title(page, 'Nie ma tu takiego produktu')
  /** What of the person the list and the page of a product are both put together of. */
  const theirs = [/\/api\/v1\/shop-products\/mine\?/, /\/api\/v1\/offers\?/, /\/api\/v1\/offers\/ended\?/]
  for (const answer of [/\/api\/v1\/shop-products\/nie-ma-takiego$/, ...theirs]) {
    await fails(answer)
    await page.goto('/nutrition/products/nie-ma-takiego')
    // It may be in the answer that did not come.
    await expect(title(page, 'Coś poszło nie tak po naszej stronie. Spróbuj ponownie.')).toBeVisible()
    await expect(missing).toHaveCount(0)
    await context.unrouteAll()
    await retry(page).click()
    await expect(missing).toBeVisible()
  }

  // What the device has a copy of is there, with a word on how old it may be.
  await page.goto('/nutrition/products')
  await expect(cards(page, 'Chleb żytni')).toBeVisible()
  await written(page)
  for (const answer of theirs) {
    await fails(answer)
    await page.goto('/nutrition/products')
    await openCard(page, cards(page, 'Chleb żytni'), 'Chleb żytni')
    await expect(offline(page)).toBeVisible()
    await toProducts(page)
    await expect(offline(page)).toBeVisible()
    await context.unrouteAll()
    await retry(page).click()
    await expect(offline(page)).toHaveCount(0)
    await expect(cards(page, 'Chleb żytni')).toBeVisible()
  }
  // The list itself, which the device then makes of what it has, and the product by its address.
  await fails(/\/api\/v1\/shop-products\?/)
  await page.goto('/nutrition/products')
  await expect(offline(page)).toBeVisible()
  await expect(cards(page, 'Chleb żytni')).toBeVisible()
  await context.unrouteAll()
  await retry(page).click()
  await expect(offline(page)).toHaveCount(0)
  await expect(cards(page, 'Chleb żytni')).toBeVisible()
  await fails(/\/api\/v1\/shop-products\/lidl-11000002$/)
  await openCard(page, cards(page, 'Chleb żytni'), 'Chleb żytni')
  await expect(offline(page)).toBeVisible()
  await context.unrouteAll()
  await retry(page).click()
  await expect(offline(page)).toHaveCount(0)
})

test('an answer that was on its way does not undo what was done meanwhile', async ({ page, context }) => {
  await logIn(page)
  const name = 'Herbata Jesienna 150 g'
  const ids = await saveOffers(page, [{ name, product: 'herbata', priceGr: 899, validFrom: personDay(-1), validTo: personDay(1) }])
  await page.goto('/nutrition/products')
  await expect(cards(page, name)).toBeVisible()
  /** The server answers at once, and the answer comes when the test lets it. */
  async function held(answer: RegExp) {
    let release = () => {}
    const wait = new Promise<void>(resolve => (release = resolve))
    let asked = 0
    await context.route(answer, async (route) => {
      if (asked++ > 0) return route.continue()
      const response = await route.fetch()
      await wait
      await route.fulfill({ response })
    })
    return { release, times: () => asked }
  }
  const [offers, prices] = [await held(/\/api\/v1\/offers\?/), await held(/\/api\/v1\/prices\?/)]
  // Everything on the screen is the copy of the device by now.
  await page.reload()
  await expect.poll(() => [offers.times(), prices.times()]).toEqual([1, 1])
  await cards(page, name).getByRole('button', { name: `Usuń promocję: ${name}` }).click()
  await expect(cards(page, name)).toHaveCount(0)
  await cards(page, 'Banan').getByRole('button', { name: 'Wpisz cenę: Banan' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Cena (zł)').fill('6,49')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(cards(page, 'Banan')).toContainText(/6,49\szł\/kg/)
  offers.release()
  prices.release()
  // Asked again, the server knows both.
  await expect.poll(() => [offers.times(), prices.times()]).toEqual([2, 2])
  await page.waitForLoadState('networkidle')
  await expect(cards(page, name)).toHaveCount(0)
  await expect(cards(page, 'Banan')).toContainText(/6,49\szł\/kg/)
  await context.unrouteAll()

  // Taken back on the page of the product, the price leaves the focus in the history it was in.
  await openCard(page, cards(page, 'Banan'), 'Banan')
  const history = page.getByRole('region', { name: 'Historia cen' })
  await history.getByRole('button', { name: /^Popraw cenę: 6,49\szł\/kg, / }).click()
  await dialog.getByRole('button', { name: 'Usuń cenę' }).click()
  await expect(history).toContainText('Nie znamy jeszcze żadnej ceny.')
  await expect(history.getByRole('heading', { name: 'Historia cen' })).toBeFocused()
  await removeOffers(page, ids)
})

test('a page left open over night is of the new day', async ({ page }) => {
  await logIn(page)
  const [first, second] = [{ name: 'Kisiel Wtorkowy 150 g', product: 'kisiel' }, { name: 'Budyń Środowy 150 g', product: 'budyń' }]
  const ids = await saveOffers(page, [
    { ...first, priceGr: 199, validFrom: personDay(-1), validTo: personDay(0) },
    { ...second, priceGr: 299, validFrom: personDay(-1), validTo: personDay(1) }
  ])
  await page.goto('/nutrition/products')
  const onOffer = (name: string) => cards(page, name).getByText('W promocji', { exact: true })
  await expect(onOffer(first.name)).toBeVisible()
  await page.clock.setFixedTime(Date.now() + 86_400_000)
  await comeBack(page)
  await expect(cards(page, first.name)).toContainText(`Ostatnio w promocji: 1,99 zł`)
  await expect(onOffer(first.name)).toHaveCount(0)
  await expect(onOffer(second.name)).toBeVisible()

  await openCard(page, cards(page, second.name), second.name)
  await expect(offersOf(page)).toContainText('Trwa do')
  await page.clock.setFixedTime(Date.now() + 2 * 86_400_000)
  await comeBack(page)
  await expect(offersOf(page)).toContainText('Była od')
  await expect(page.getByRole('main')).toContainText('Ostatnio w promocji: 2,99 zł')
  await removeOffers(page, ids)
})

test('a price typed in next to an offer is put right, is of that chain, and is found by the plain name', async ({ page, context }) => {
  await logIn(page)
  const name = 'Puchatek Rozpuszczalny 150 g'
  const ids = await saveOffers(page, [{ chain: 'Lidl', name, product: 'kakao', priceGr: 1299, validFrom: personDay(1), validTo: personDay(3) }])
  await page.goto('/nutrition/products')
  await openCard(page, cards(page, name), name)
  const history = page.getByRole('region', { name: 'Historia cen' })
  const rows = history.getByRole('listitem')
  // The price of the offer stands above: it is not that no price is known.
  await expect(history).toContainText('Promocja jeszcze się nie zaczęła, a wcześniejszych cen nie znamy.')
  await page.getByRole('main').getByRole('button', { name: 'Wpisz cenę' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Sklep').click()
  await expect(page.getByRole('option')).toHaveText(['Lidl'])
  await page.keyboard.press('Escape')
  await dialog.getByLabel('Cena (zł)').fill('15,99')
  await dialog.getByLabel('Z którego dnia').fill('0226-12-01')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(dialog.getByText('Sprawdź rok. Ta data jest zbyt dawna.')).toBeVisible()
  await dialog.getByLabel('Z którego dnia').fill(personDay(0))
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(rows).toHaveText([/^15,99\szł.* · Twoja cena$/])
  // The page still shows the price of the offer. A second look at the shelf puts the first one right.
  await expect(page.getByRole('main')).toContainText(/12,99\szł/)
  await page.getByRole('button', { name: 'Popraw cenę', exact: true }).click()
  await expect(dialog.getByLabel('Cena (zł)')).toHaveValue('15,99')
  await dialog.getByLabel('Cena (zł)').fill('14,99')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(rows).toHaveText([/^14,99\szł.* · Twoja cena$/])

  // Whose the prices of others are stands next to them.
  await expect(history).not.toContainText('Open Prices')
  await context.route(/\/api\/v1\/prices\/history\//, async (route) => {
    const response = await route.fetch()
    const { items } = (await response.json()) as { items: object[] }
    await route.fulfill({ response, json: { items: [...items, { id: 'open:1', source: 'open_prices', priceGr: 1699, amount: 150, unit: 'g', loose: false, from: personDay(-30), to: personDay(-30), condition: null }] } })
  })
  await page.reload()
  await expect(history).toContainText('Open Prices: © autorzy Open Food Facts, licencja ODbL, stan na 15.12.2026.')
  await context.unrouteAll()

  // On the list it is cocoa, and the price is found although its name says nothing of cocoa.
  await page.goto('/nutrition/shopping')
  await page.getByLabel('Co kupić?').fill('Kakao')
  await page.getByLabel('Co kupić?').press('Enter')
  await expect(page.getByText(`Lidl · 14,99 zł · Twoja cena z ${said(personDay(0))}`)).toBeVisible()
  const removed = confirmed(page, 'DELETE', '/api/v1/shopping/items/')
  await page.getByRole('button', { name: 'Usuń z listy: Kakao' }).click()
  await removed
  await page.goto(`/nutrition/products/${ids[0]}`)
  await history.getByRole('button', { name: /^Popraw cenę: / }).click()
  await dialog.getByRole('button', { name: 'Usuń cenę' }).click()
  await expect(rows).toHaveCount(0)
  await removeOffers(page, ids)
})

test('an offer read from the page of a product stays there when it is saved, and says whose the facts are', async ({ page, context }) => {
  await logIn(page)
  const { items } = (await (await page.request.get(`/api/v1/offers?date=${personDay()}`)).json()) as { items: { name: string, productUrl: string | null }[] }
  const curd = items.find(({ name }) => name === 'Twaróg chudy 250g')!
  expect(curd.productUrl).toBe('https://marketdino.pl/produkt/x-31')
  // The chain calls it something else, so only the address of the page holds the two together. The site also says until when its price for the bread holds.
  // Of the bread its maker says what it is made of, and another shop what 100 g of it has.
  const elsewhere = {
    ingredientsFrom: 'maker', ingredientsPage: { name: 'Piekarnia Testowa', url: 'https://piekarnia.test/chleb-zytni' },
    per100: { kcal: 215, proteinG: 6, fatG: 1.2, carbsG: 43, fiberG: 7, sugarsG: 3, satFatG: 0.2, saltG: 1.1 }, per100From: 'elsewhere', per100Page: { name: 'Sklep Testowy', url: 'https://sklep.test/5900000000015' }
  }
  const [pasta, bread] = await Promise.all(['biedronka-0000000001', 'lidl-11000002'].map(async id => await (await page.request.get(`/api/v1/shop-products/${id}`)).json() as { id: string })) as [{ id: string }, { id: string }]
  const lump = { ...pasta, id: 'dino-31', chain: 'Dino', name: 'Grudka Domowa', brand: 'Krasula', url: curd.productUrl, category: 'dairy_eggs', aisle: 'dairy', amount: 250, ingredients: 'twaróg, sól', hasPicture: false, pictureFrom: null, foodId: null }
  const dearer = { ...bread, ...elsewhere, priceTo: personDay(2) }
  /** The products as they are, but for the bread, and with the lump among those that an offer of the person is about. */
  await context.route(/\/api\/v1\/shop-products(\?|\/mine\?)/, async (route) => {
    const response = await route.fetch()
    const { items, ...list } = (await response.json()) as { items: { id: string }[] }
    const more = route.request().url().includes('/mine?') ? [lump] : []
    await route.fulfill({ response, json: { ...list, items: [...items.map(item => (item.id === bread.id ? dearer : item)), ...more] } })
  })
  for (const product of [lump, dearer]) await context.route(url => url.pathname === `/api/v1/shop-products/${product.id}`, route => route.fulfill({ json: product }))
  await page.goto('/nutrition/products/dino-31')
  await expect(title(page, curd.name)).toBeVisible()
  for (const name of ['Wartości odżywcze', 'Skład']) await expect(page.getByRole('region', { name, exact: true })).toContainText('Dla produktu: Grudka Domowa (Krasula). Ze strony sieci.')
  await expect(page.getByRole('region', { name: 'Szczegóły' })).toContainText('Dla produktu: Grudka Domowa (Krasula).')
  await expect(offersOf(page)).toContainText('niesprawdzona')
  await offersOf(page).getByRole('button', { name: `Popraw: ${curd.name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(offersOf(page)).toHaveCount(1)
  await expect(offersOf(page)).not.toContainText('niesprawdzona')
  await page.reload()
  await expect(offersOf(page)).toContainText('2,99 zł')

  await toProducts(page)
  await expect(cards(page, 'Chleb żytni')).toContainText(`cena ze strony sieci, do ${said(personDay(2))}`)
  await openCard(page, cards(page, 'Chleb żytni'), 'Chleb żytni')
  await expect(page.getByRole('main')).toContainText(`cena ze strony sieci, do ${said(personDay(2))}`)
  for (const [name, from, { name: whose, url }] of [
    ['Skład', 'Ze strony producenta:', elsewhere.ingredientsPage],
    ['Wartości odżywcze', 'Ze strony innego sklepu, po kodzie kreskowym:', elsewhere.per100Page]
  ] as const) {
    await expect(page.getByRole('region', { name, exact: true })).toContainText(`${from} ${whose}`)
    await expect(page.getByRole('region', { name, exact: true }).getByRole('link', { name: whose })).toHaveAttribute('href', url)
  }
})

test('the focus stays where something was done, and a small screen holds it all', async ({ page }) => {
  await logIn(page)
  const cocoa = { name: 'Kakao Wiosenne 150 g', product: 'kakao wiosenne' }
  const soon = 'Zbożowa Jutrzejsza 150 g'
  const ids = await saveOffers(page, [
    { ...cocoa, priceGr: 1299, validFrom: personDay(0), validTo: personDay(2) },
    { ...cocoa, priceGr: 1199, validFrom: personDay(3), validTo: personDay(5) },
    { name: soon, product: 'kawa zbożowa', priceGr: 899, validFrom: personDay(1), validTo: personDay(3) }
  ])
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/nutrition/products')
  // What stands over a name goes neither under the buttons nor out of the card, however long it is.
  await expect(cards(page).getByText('Kasze, makarony, strączki, orzechy').first()).toBeVisible()
  const words = (await cards(page, soon).getByText('Wkrótce w promocji').boundingBox())!
  const change = (await cards(page, soon).getByRole('button', { name: `Popraw: ${soon}` }).boundingBox())!
  const apart = words.x + words.width <= change.x || words.y + words.height <= change.y || change.y + change.height <= words.y
  expect.soft(apart, 'the words and the buttons lie apart').toBe(true)
  await fitsTheScreen(page)
  // Added to the list, a button says so and keeps the focus. Pressed again it does nothing.
  await cards(page, cocoa.name).getByRole('button', { name: 'Dodaj do listy zakupów: Kakao wiosenne' }).press('Enter')
  const onList = cards(page, cocoa.name).getByRole('button', { name: 'Jest na liście zakupów: Kakao wiosenne' })
  await expect(onList).toBeFocused()
  await openCard(page, cards(page, cocoa.name), cocoa.name)
  await page.getByRole('button', { name: 'Na liście' }).press('Enter')
  const bar = page.getByRole('region', { name: 'Lista zakupów' })
  await bar.getByRole('link', { name: 'Lista zakupów' }).click()
  await expect(page.getByRole('button', { name: 'Usuń z listy: Kakao wiosenne' })).toHaveCount(1)
  const removed = confirmed(page, 'DELETE', '/api/v1/shopping/items/')
  await page.getByRole('button', { name: 'Usuń z listy: Kakao wiosenne' }).click()
  await removed

  // An offer that goes leaves the focus on the one in its place.
  await page.goto(`/nutrition/products/${ids[0]}`)
  await expect(offersOf(page)).toHaveCount(2)
  await offersOf(page).last().getByRole('button', { name: /^Usuń promocję: / }).press('Enter')
  await expect(offersOf(page)).toHaveCount(1)
  await expect(offersOf(page).first()).toBeFocused()
  // So does a card that goes from among the products.
  await toProducts(page)
  await cards(page, cocoa.name).getByRole('button', { name: `Usuń promocję: ${cocoa.name}` }).press('Enter')
  await expect(cards(page, cocoa.name)).toHaveCount(0)
  await expect(cards(page).and(page.locator(':focus'))).toHaveCount(1)

  // So does the product that the person says an offer is about.
  await page.goto('/nutrition/products')
  const curd = 'Twaróg półtłusty strona 1'
  await openCard(page, cards(page, curd), curd)
  const product = page.getByRole('region', { name: 'Co to za produkt' })
  await product.getByRole('button', { name: 'To nie ten' }).press('Enter')
  await expect(product).toContainText('Nie wiadomo jeszcze, jaki to produkt.')
  await expect(product.getByRole('heading', { name: 'Co to za produkt' })).toBeFocused()
  await product.getByRole('button', { name: 'To ten produkt: Twaróg półtłusty' }).first().press('Enter')
  await expect(product).toContainText('Wskazano przez Ciebie.')
  await expect(product.locator('li:focus')).toContainText('Wskazany')

  // The widest thing on a page is the chart of prices.
  await page.goto('/nutrition/products')
  await openCard(page, cards(page, 'Papryka czerwona'), 'Papryka czerwona')
  await expect(page.getByRole('region', { name: 'Historia cen' }).getByRole('img', { name: /^Cena: / })).toBeVisible()
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/product-320.png', fullPage: true })
  await removeOffers(page, ids)
})
