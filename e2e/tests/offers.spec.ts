/**
 * Shops and their offers: shops found around a typed place and around the person, a leaflet read
 * page by page and checked before it is saved, its offers on the shopping list, in recipes and
 * without a connection, and leaflets the server loads by itself. Runs after nutrition.spec.ts, as
 * the account first-day.spec.ts set up.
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

/** A day of the person, some days from now. */
const day = (from: number) => new Date(Date.now() + from * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })
const said = (date: string) => `${Number(date.slice(8))}.${date.slice(5, 7)}`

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

  await page.getByRole('link', { name: 'Promocje' }).click()
  await expect(page.getByRole('dialog').getByText('Promocje nie są zapisane')).toBeVisible()
  await page.getByRole('button', { name: 'Zostań' }).click()

  await save.click()
  await expect(page).toHaveURL(/\/nutrition\/offers$/)
  const lidl = page.getByRole('region', { name: 'Lidl' })
  await expect(lidl.getByRole('listitem')).toHaveCount(4)
  await expect(lidl.getByText('wcześniej 3,99 zł')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/offers.png', fullPage: true })

  // The decoders for rarer pictures are asked for by name, so they have to be at their address.
  for (const name of ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js']) {
    const decoder = await request.get(`/pdfjs/${name}`)
    expect(decoder.headers()['content-type'], name).toContain('javascript')
  }
})

test('an offer is typed in by hand, changed and removed', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/offers')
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
  const later = page.getByRole('region', { name: 'Dino, wkrótce' })
  await expect(later.getByText(`od ${said(day(1))} do ${said(day(5))}`)).toBeVisible()

  await later.getByRole('button', { name: 'Popraw: Kawa Poranna 500 g' }).click()
  await form.getByLabel('Od', { exact: true }).fill(day(0))
  await form.getByRole('button', { name: 'Zapisz' }).click()
  const now = page.getByRole('region', { name: 'Dino', exact: true })
  await expect(now.getByText('19,90 zł')).toBeVisible()

  await now.getByRole('button', { name: 'Usuń promocję: Kawa Poranna 500 g' }).click()
  await expect(now).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Lidl' })).toBeVisible()
  await expect(now).toHaveCount(0)
})

test('offers stand at the shopping list, also without a signal', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/nutrition/offers')
  await page.getByLabel('Szukaj promocji').fill('papryka')
  await expect(page.getByRole('region', { name: 'Lidl' }).getByRole('listitem')).toHaveCount(1)
  const added = confirmed(page, 'PUT', '/api/v1/shopping/items/', 'Papryka czerwona')
  await page.getByRole('button', { name: 'Dodaj do listy zakupów: papryka czerwona' }).click()
  await added
  await expect(page.getByRole('button', { name: 'Jest na liście zakupów: papryka czerwona' })).toBeDisabled()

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

test('the server loads leaflets by itself once it is told to', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/offers')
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

  await page.getByRole('link', { name: 'Promocje' }).click()
  await expect(page.getByRole('link', { name: 'Wczytują się co 3 dni' })).toBeVisible()
  const dino = page.getByRole('region', { name: 'Dino', exact: true })
  await expect(dino.getByRole('listitem')).toHaveCount(2)
  await expect(dino.getByText('Wczytana sama, niesprawdzona.')).toHaveCount(2)
  await expect(dino.getByRole('link', { name: 'Zobacz w źródle' }).first()).toHaveAttribute('href', 'https://marketdino.pl/gazetki/lista/standard')
  // The model chose a product among those found by the name, and the screen says it was the model.
  const first = dino.getByRole('listitem').filter({ hasText: 'Twaróg półtłusty strona 1' })
  await expect(first).toContainText('Twaróg półtłusty · 115 kcal, białko 18 g w 100 g · dopasowane przez AI')
  // 18 g of protein in 115 kcal, 3,7 g of sugars and 0,1 g of salt in 100 g; 4 g of fat is more than "low".
  for (const claim of ['Dużo białka', 'Mało cukru', 'Mało soli']) await expect(first.getByText(claim, { exact: true })).toBeVisible()
  await expect(first.getByText('Mało tłuszczu', { exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/offers-unchecked.png', fullPage: true })

  // The aisle stands on every card, and one shop or more can be looked at alone.
  await expect(first.getByText('Nabiał i jajka', { exact: true })).toBeVisible()
  const inShops = page.getByRole('group', { name: 'Z których sklepów' })
  await inShops.getByRole('button', { name: 'Dino' }).click()
  await expect(inShops.getByRole('button', { name: 'Dino' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Lidl' })).toHaveCount(0)
  await expect(dino.getByRole('listitem')).toHaveCount(2)
  await inShops.getByRole('button', { name: 'Lidl' }).click()
  await expect(page.getByRole('region', { name: 'Lidl' })).toBeVisible()
  await inShops.getByRole('button', { name: 'Lidl' }).click()
  await inShops.getByRole('button', { name: 'Dino' }).click()

  // Side by side on a large screen, one under another on a phone.
  const inFirstRow = () => page.getByRole('region', { name: 'Lidl' }).getByRole('listitem').evaluateAll(cards => cards.filter(card => card.getBoundingClientRect().top === cards[0]!.getBoundingClientRect().top).length)
  expect(await inFirstRow()).toBe(1)
  const phone = page.viewportSize()!
  for (const [width, columns] of [[768, 2], [1366, 3], [1920, 4]] as const) {
    await page.setViewportSize({ width, height: 1000 })
    await expect.poll(inFirstRow).toBe(columns)
    await page.screenshot({ path: `test-results/screens/offers-${width}.png`, fullPage: true })
  }
  await page.setViewportSize(phone)

  // What a label may say of the product narrows the list: high in protein both are, low in fat none.
  const claims = page.getByRole('group', { name: 'Cechy produktu' })
  await claims.getByRole('button', { name: 'Dużo białka' }).click()
  await expect(claims.getByRole('button', { name: 'Dużo białka' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dino.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByText('Widać tylko promocje, przy których wiadomo, jaki to produkt.')).toBeVisible()
  await claims.getByRole('button', { name: 'Mało tłuszczu' }).click()
  await expect(page.getByText('Nic nie pasuje. Zmień słowo albo filtry.')).toBeVisible()
  await claims.getByRole('button', { name: 'Mało tłuszczu' }).click()
  await claims.getByRole('button', { name: 'Dużo białka' }).click()
  // 250 g with 18 g of protein in 100 g, for 3,99 zł.
  await page.getByLabel('Kolejność').click()
  await page.getByRole('option', { name: 'Najwięcej białka za 1 zł' }).click()
  await expect(first).toContainText('11,3 g białka za 1 zł')

  // What it looks like: cut out of the page, and next to it products of the same name.
  const isDrawn = (picture: Locator) => expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(100)
  await isDrawn(dino.getByRole('listitem').first().locator('img'))
  await dino.getByRole('button', { name: 'Podgląd: Twaróg półtłusty strona 1' }).click()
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
  await dino.getByRole('button', { name: 'Popraw: Twaróg półtłusty strona 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click()
  await expect(dino.getByText('Wczytana sama, niesprawdzona.')).toHaveCount(1)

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
