/**
 * Shops and their offers: shops found around a typed place and around the person, a leaflet read
 * page by page and checked before it is saved, its offers among the products of the shops, on the
 * shopping list, in recipes and without a connection, meals out of what was picked there, and
 * leaflets the server loads by itself.
 * Runs after nutrition.spec.ts, as the account first-day.spec.ts set up. What the shops sell is in
 * apps/api/test/setup/shop-products.ts.
 */
import { type Locator, type Page, confirmed, expect, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

/** The hour the person's day begins, as the first day leaves it: before it, it is still yesterday. */
const DAY_STARTS = 3
/** A day of the person, some days from now. */
const day = (from: number) => new Date(Date.now() - DAY_STARTS * 3_600_000 + from * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })
const said = (date: string) => `${Number(date.slice(8))}.${date.slice(5, 7)}`

/** The cards of the products page: all that are shown, or those that say something. */
const cards = (page: Page, text?: string) => {
  const all = page.getByRole('region', { name: 'Produkty', exact: true }).getByRole('listitem')
  return text === undefined ? all : all.filter({ hasText: text })
}
/** Nothing sticks out to the side of the screen. */
const fitsTheScreen = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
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
  await check.getByLabel('Od', { exact: true }).fill(day(0))
  await check.getByLabel('Do', { exact: true }).fill(day(3))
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
  await form.getByLabel('Od', { exact: true }).fill(day(1))
  await form.getByLabel('Do', { exact: true }).fill(day(5))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  const coffee = cards(page, 'Kawa Poranna 500 g')
  await expect(coffee.getByText('Wkrótce w promocji')).toBeVisible()
  await expect(coffee.getByText(`od ${said(day(1))} do ${said(day(5))}`)).toBeVisible()

  await coffee.getByRole('button', { name: 'Popraw: Kawa Poranna 500 g' }).click()
  await form.getByLabel('Od', { exact: true }).fill(day(0))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  await expect(coffee.getByText('W promocji', { exact: true })).toBeVisible()
  await expect(coffee.getByText('19,90 zł')).toBeVisible()

  // The same thing at another price, on other days, stands on the same card, and a closer look can remove it.
  await page.getByRole('button', { name: 'Wpisz promocję' }).click()
  await form.getByLabel('Sklep').fill('Dino')
  await form.getByLabel('Nazwa z gazetki').fill('Kawa Poranna 500 g')
  await form.getByLabel('Co to jest').fill('kawa')
  await form.getByLabel('Cena (zł)').fill('17,99')
  await form.getByLabel('Od', { exact: true }).fill(day(2))
  await form.getByLabel('Do', { exact: true }).fill(day(5))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  await expect(coffee).toHaveCount(1)
  await expect(coffee.getByText('19,90 zł')).toBeVisible()
  await expect(coffee.getByText(`Inna promocja: 17,99 zł · od ${said(day(2))} do ${said(day(5))}`)).toBeVisible()
  await coffee.getByRole('button', { name: 'Podgląd: Kawa Poranna 500 g' }).click()
  const more = page.getByRole('dialog', { name: 'Kawa Poranna 500 g' }).getByRole('region', { name: 'Inne promocje na to samo' })
  await expect(more).toContainText('17,99 zł')
  await page.screenshot({ path: 'test-results/screens/offers-more.png' })
  await more.getByRole('button', { name: 'Usuń promocję: Kawa Poranna 500 g' }).click()
  await expect(more).toHaveCount(0)
  await page.keyboard.press('Escape')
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
  await form.getByLabel('Od', { exact: true }).fill(day(-8))
  await form.getByLabel('Do', { exact: true }).fill(day(-2))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  const tea = cards(page, 'Herbata Poranna 100 g')
  const isOver = async () => {
    await expect(tea).toContainText(`Ostatnio w promocji: 6,49 zł · od ${said(day(-8))} do ${said(day(-2))}`)
    await expect(tea).toContainText(`8,99 zł`)
    await expect(tea).toContainText(`cena sprzed promocji, ${said(day(-8))}`)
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
  // Four offers and five products, of which the peppers are one of the four.
  await expect(page.getByRole('status').filter({ hasText: '8 produktów' })).toBeVisible()
  await expect(cards(page).first()).toContainText('W promocji')
  await expect(cards(page, 'Papryka czerwona')).toHaveCount(1)
  await expect(cards(page, 'Papryka czerwona')).toContainText('8,99 zł/kg')

  // Outside an offer the site of the shop says what a thing costs, or nobody does.
  await expect(cards(page, 'Chleb żytni')).toContainText(/4,99\szł · 9,98\szł\/kg · 500 g/)
  await expect(cards(page, 'Chleb żytni')).toContainText('cena ze strony sieci')
  await expect(cards(page, 'Chleb żytni').getByRole('link', { name: 'Zobacz na stronie sieci: Chleb żytni' })).toHaveAttribute('href', 'https://www.lidl.pl/p/x/p11000002')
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
  await pasta.getByRole('button', { name: 'Podgląd: Makaron pełnoziarnisty świderki 500 g' }).click()
  const inside = page.getByRole('dialog', { name: 'Makaron pełnoziarnisty świderki 500 g' })
  const why = inside.getByRole('region', { name: 'Ocena dla zdrowia' })
  await expect(why).toContainText(/Podnosi ocenę: .*pełne ziarno/)
  await why.getByText('Jak liczymy ocenę').click()
  await expect(why.getByText('Food Compass 2.0', { exact: false }).first()).toBeVisible()
  await expect(why.getByText('Dowody: słabe')).toBeVisible()
  await expect(inside.getByRole('region', { name: 'Wartości w 100 g' })).toContainText(/Błonnik\s*9 g/)
  await expect(inside.getByRole('region', { name: 'Skład' })).toContainText(/mąka pełnoziarnista z pszenicy durum 100 %\s*Ze strony sieci\./)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/product-inside.png' })
  await page.keyboard.press('Escape')
  await cards(page, 'Chleb żytni').getByRole('button', { name: 'Podgląd: Chleb żytni' }).click()
  const bread = page.getByRole('dialog', { name: 'Chleb żytni' })
  await expect(bread).toContainText('Składniki, których zwykle nie ma w domowej kuchni: syrop glukozowo-fruktozowy')
  await expect(bread).toContainText('To szacunek: sklep nie podaje wartości')
  await page.screenshot({ path: 'test-results/screens/product-estimate.png' })
  await page.keyboard.press('Escape')
  await pressed(page.getByRole('button', { name: 'Ocena od 70' }))
  await expect(cards(page, 'Chleb żytni')).toHaveCount(0)
  await expect(pasta).toBeVisible()
  await page.getByRole('button', { name: 'Ocena od 70' }).click()

  // The person can say what it costs: the shop and the size of the pack are known already.
  await pasta.getByRole('button', { name: 'Wpisz cenę: Makaron pełnoziarnisty świderki 500 g' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Cena: Makaron pełnoziarnisty świderki 500 g (Kłosek)')).toBeVisible()
  await expect(dialog.getByLabel('Wielkość opakowania')).toHaveValue('500')
  await dialog.getByLabel('Cena (zł)').fill('44,9')
  await dialog.getByRole('button', { name: 'Zapisz cenę' }).click()
  await expect(pasta).toContainText(`Twoja cena z ${said(day(0))}`)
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
  await expect(vegetables.getByText(`Lidl: 8,99 zł/kg, do ${said(day(3))}`)).toBeVisible()

  await context.setOffline(true)
  await page.getByLabel('Co kupić?').fill('Masło')
  await page.getByLabel('Co kupić?').press('Enter')
  await expect(page.getByText(`Lidl: 5,99 zł (29,95 zł/kg), do ${said(day(3))}`)).toBeVisible()
  await expect(page.getByText('Masło ekstra 82% Łąka · z aplikacją')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping-offers.png', fullPage: true })
  await page.getByRole('button', { name: 'W koszyku: Masło' }).click()
  await expect(page.getByText('Masło ekstra 82% Łąka')).toHaveCount(0)
  // The products are on the device too: they are looked at in a shop.
  await page.getByRole('link', { name: 'Produkty', exact: true }).click()
  await expect(cards(page, 'Papryka czerwona')).toContainText('Na liście')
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
  await expect(rows.first()).toContainText(/w promocji$/)
  expect(await rows.count()).toBeLessThan(all)
  expect(await rows.filter({ hasNotText: 'w promocji' }).count()).toBe(0)
  await page.screenshot({ path: 'test-results/screens/recipes-offers.png' })

  await page.getByRole('link', { name: /^Krem z dyni/ }).click()
  const ingredients = page.getByRole('region', { name: 'Składniki' })
  await expect(ingredients.getByText(`Lidl: 2,49 zł/kg, do ${said(day(3))}`)).toBeVisible()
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
  await expect(page.getByRole('region', { name: 'Składniki' })).toContainText('Makaron pełnoziarnisty świderki 500 g')
  await page.goBack()
  await picked.getByRole('button', { name: 'Wyczyść' }).click()
  await expect(page.getByText('Przy produkcie naciśnij „Do posiłku”.')).toBeVisible()
  await expect(ready).toHaveCount(0)
})

test('the server loads leaflets by itself once it is told to', async ({ page }) => {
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
  await expect(cards(page)).toHaveCount(5)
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

  // What it looks like: cut out of the page, and next to it products of the same name.
  const isDrawn = (picture: Locator) => expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(100)
  await isDrawn(first.locator('img'))
  await first.getByRole('button', { name: 'Podgląd: Twaróg półtłusty strona 1' }).click()
  const preview = page.getByRole('dialog', { name: 'Twaróg półtłusty strona 1' })
  await isDrawn(preview.getByRole('img', { name: 'Zdjęcie z gazetki albo ze strony sieci' }))
  const product = preview.getByRole('region', { name: 'Co to za produkt' })
  await expect(product).toContainText('Mleczarnia Testowa · 250 g')
  await expect(product).toContainText('Dopasowała AI. Sprawdź, czy to ten.')
  const similar = preview.getByRole('region', { name: 'Podobne produkty' })
  const cheese = similar.getByRole('listitem').filter({ hasText: 'Twaróg półtłusty' }).filter({ hasText: 'Mleczarnia Testowa' })
  await expect(cheese).toContainText('W 100 g: 115 kcal, białko 18 g, tłuszcz 4 g, węglowodany 3,7 g')
  await expect(cheese).toContainText('Wskazany')
  await isDrawn(cheese.locator('img'))
  await expect(similar.getByText('© autorzy Open Food Facts (ODbL i CC BY-SA). Stan na 20 grudnia 2026.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/offer-preview.png' })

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
  await page.screenshot({ path: 'test-results/screens/offer-product.png' })
  await form.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(cheese.getByText('Jest w Twoich produktach')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(first).toContainText('Twaróg półtłusty · 115 kcal, białko 18 g w 100 g')
  await expect(first).not.toContainText('dopasowane przez AI')

  // Saved by the person, it is checked.
  await first.getByRole('button', { name: 'Popraw: Twaróg półtłusty strona 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click()
  await expect(dino.getByText('Wczytana sama, niesprawdzona.')).toHaveCount(2)

  await page.getByRole('link', { name: 'Wczytują się co 3 dni' }).click()
  await page.getByRole('switch', { name: 'Wczytuj gazetki w tle' }).click()
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Następnym razem:')).toHaveCount(0)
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
  await expect(page.getByText(`Lidl · 3,49 zł · Twoja cena z ${said(day(0))}`)).toBeVisible()

  // A recipe says what its ingredients cost, and the form what is on offer.
  await page.goto('/nutrition/recipes?tab=ready')
  await page.getByRole('link', { name: /^Krem z dyni/ }).click()
  const ingredients = page.getByRole('region', { name: 'Składniki' })
  await expect(ingredients.getByText(/^Składniki: ok\. [\d,]+\szł, [\d,]+\szł na porcję\.$/)).toBeVisible()
  await expect(ingredients.getByText(/^Z ceną: \d+ z \d+ składników · W promocji: [1-9]\d*$/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe-cost.png', fullPage: true })
  await page.goto('/nutrition/recipes/new')
  await page.getByLabel('Dodaj składnik').fill('marchew')
  await expect(page.getByText(`Lidl: 2,49 zł/kg, do ${said(day(3))}`).first()).toBeVisible()
})
