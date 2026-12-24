/**
 * Cooking from what the shops have: a recipe written from the products of the shops and from an
 * offer, with photographs of the dish and of a step, which waits while a product is looked at; and
 * the same products eaten straight away. Needs only the account first-day.spec.ts set up. What the
 * shops sell is in apps/api/test/setup/shop-products.ts.
 */
import { type Page, confirmed, expect, personDay, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

/** A photograph of nothing much, as large as those of a phone, drawn by the browser. */
async function photo(page: Page, color: string) {
  const base64 = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 2400
    canvas.height = 1800
    const context = canvas.getContext('2d')!
    context.fillStyle = fill
    context.fillRect(0, 0, 2400, 1800)
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(1200, 900, 600, 0, 7)
    context.fill()
    return canvas.toDataURL('image/jpeg').split(',')[1]!
  }, color)
  return { name: 'zdjecie.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') }
}

/** The picture has come and shows something. */
const isDrawn = (page: Page, name: string) => expect.poll(() => page.getByRole('img', { name, exact: true }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1280)
const fitsTheScreen = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

const CHEESE = 'Ser Bieszczadzki plastry 135 g'
const offerId = '01936f00-0000-7000-8000-0000000000c1'

test.describe.configure({ mode: 'serial' })

test('a recipe is written from what the shops have, with photographs, and waits while a product is looked at', async ({ page }) => {
  await logIn(page)
  const offer = { chain: 'Dino', name: CHEESE, product: 'ser żółty', category: 'dairy_eggs', amount: 135, unit: 'g', priceGr: 479, regularPriceGr: null, condition: null, validFrom: personDay(0), validTo: personDay(3) }
  expect((await page.request.put('/api/v1/offers', { data: { items: [{ id: offerId, offer }] } })).ok()).toBe(true)

  await page.goto('/nutrition/recipes/new')
  await page.getByLabel('Nazwa dania').fill('Makaron z serem')
  const main = page.getByRole('main')
  await page.locator('input[type=file]').first().setInputFiles({ name: 'notatka.txt', mimeType: 'text/plain', buffer: Buffer.from('to nie zdjęcie') })
  await expect(main.getByRole('alert')).toHaveText('Nie udało się otworzyć tego pliku. Wybierz zdjęcie JPG, PNG albo WebP.')
  const sent = confirmed(page, 'PUT', '/api/v1/pictures/')
  await page.locator('input[type=file]').first().setInputFiles(await photo(page, '#d97706'))
  await sent
  await expect(main.getByRole('alert')).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Zmień zdjęcie: gotowe danie' })).toBeVisible()

  // A product of a shop, by its brand.
  const ingredients = page.getByRole('region', { name: 'Składniki', exact: true })
  const shops = page.getByRole('region', { name: 'Ze sklepów i gazetek' })
  await page.getByLabel('Dodaj składnik').fill('makaron kłosek')
  await expect(shops.getByRole('button', { name: /^Makaron pełnoziarnisty świderki 500 g\s*Biedronka · Kłosek\s*340 kcal/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe-shops.png', fullPage: true })
  await shops.getByRole('button', { name: /^Makaron pełnoziarnisty/ }).click()
  await expect(ingredients.getByLabel('Ile gramów: Makaron pełnoziarnisty świderki 500 g')).toHaveValue('100')
  await expect(page.getByText(/^Jedna porcja: 170 kcal/)).toBeVisible()
  await expect(ingredients.getByRole('link', { name: 'Biedronka · Kłosek Makaron pełnoziarnisty świderki 500 g' })).toHaveAttribute('href', '/nutrition/products/biedronka-0000000001')

  // One from a leaflet, of which nobody knows what it has: its label is typed in once.
  await page.getByLabel('Dodaj składnik').fill('bieszczadzki')
  await shops.getByRole('button', { name: new RegExp(`^${CHEESE}\\s*Dino · 4,79`) }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Nazwa', { exact: true })).toHaveValue(CHEESE)
  await dialog.getByLabel('Energia (kcal)').fill('350')
  await dialog.getByLabel('Białko (g)').fill('26')
  await dialog.getByLabel('Tłuszcz (g)').fill('27')
  await dialog.getByLabel('Węglowodany (g)').fill('0')
  await page.screenshot({ path: 'test-results/screens/recipe-shop-label.png' })
  const linked = confirmed(page, 'PUT', `/api/v1/offers/${offerId}/product`)
  await dialog.getByRole('button', { name: 'Zapisz produkt' }).click()
  await linked
  await expect(ingredients.getByLabel(`Ile gramów: ${CHEESE}`)).toHaveValue('100')
  // From now on it is a product of the person, with the offer next to it, and not there twice.
  await page.getByLabel('Dodaj składnik').fill('bieszczadzki')
  await expect(ingredients.getByRole('button', { name: new RegExp(`^${CHEESE}\\s*350 kcal .* własny$`) })).toBeVisible()
  await expect(shops).toHaveCount(0)
  await page.getByLabel('Dodaj składnik').fill('')

  // Its offer leads to the page of the product, and the recipe is still here on the way back.
  await ingredients.getByRole('link', { name: /^Dino: 4,79\szł/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: CHEESE })).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Ten przepis nie jest jeszcze zapisany')).toBeVisible()
  await expect(page.getByLabel('Nazwa dania')).toHaveValue('Makaron z serem')
  await expect(ingredients.getByLabel(`Ile gramów: ${CHEESE}`)).toHaveValue('100')
  await isDrawn(page, 'gotowe danie')

  // A step has a photograph too; one without words would say nothing.
  const steps = page.getByRole('region', { name: 'Kroki' })
  await steps.getByRole('button', { name: 'Dodaj krok' }).click()
  const second = confirmed(page, 'PUT', '/api/v1/pictures/')
  await steps.locator('input[type=file]').setInputFiles(await photo(page, '#15803d'))
  await second
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()
  await expect(page.getByText('Krok 1 ma zdjęcie, ale nie ma opisu. Dopisz, co zrobić, albo usuń zdjęcie.')).toBeVisible()
  await page.getByLabel('Krok 1', { exact: true }).fill('Ugotuj makaron i dodaj ser.')
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/recipe-photos.png', fullPage: true })
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Makaron z serem' })).toBeVisible()
  await isDrawn(page, 'Gotowe danie: Makaron z serem')
  await isDrawn(page, 'Zdjęcie do kroku 1')
  await expect(ingredients.getByRole('link', { name: /^Dino: 4,79/ })).toHaveAttribute('href', `/nutrition/products/${offerId}`)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/recipe-with-photos.png', fullPage: true })
  await page.getByRole('link', { name: 'Gotuj krok po kroku' }).click()
  await page.getByRole('button', { name: 'Zaczynamy' }).click()
  await isDrawn(page, 'Zdjęcie do kroku 1')
  await page.screenshot({ path: 'test-results/screens/recipe-cook-photo.png', fullPage: true })

  await page.goto('/nutrition/recipes')
  await expect(page.getByRole('link', { name: /Makaron z serem/ }).locator('img')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipes-with-photo.png' })

  // Saved, it is no draft any more; what is changed and left is one, until it is thrown away.
  await page.getByRole('link', { name: /Makaron z serem/ }).click()
  await page.getByRole('link', { name: 'Zmień przepis' }).click()
  await expect(page.getByLabel('Nazwa dania')).toHaveValue('Makaron z serem')
  await expect(page.getByText('Ten przepis nie jest jeszcze zapisany')).toHaveCount(0)
  await page.getByRole('button', { name: 'Usuń zdjęcie: gotowe danie' }).click()
  await page.getByRole('link', { name: 'Makaron z serem' }).click()
  await isDrawn(page, 'Gotowe danie: Makaron z serem')
  await page.getByRole('link', { name: 'Zmień przepis' }).click()
  await expect(page.getByRole('button', { name: 'Dodaj zdjęcie: gotowe danie' })).toBeVisible()
  await page.getByRole('button', { name: 'Zacznij od nowa' }).click()
  await expect(page.getByRole('button', { name: 'Zmień zdjęcie: gotowe danie' })).toBeVisible()
  await expect(page.getByText('Ten przepis nie jest jeszcze zapisany')).toHaveCount(0)
})

test('products of the shops are eaten, also without a signal', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/nutrition')
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  const add = page.getByRole('button', { name: 'Dodaj do śniadania' })
  await add.click()
  const dialog = page.getByRole('dialog')
  const shops = dialog.getByRole('region', { name: 'Ze sklepów i gazetek' })
  await dialog.getByLabel('Szukaj produktu').fill('makaron')
  await expect(shops.getByRole('button', { name: /^Makaron pełnoziarnisty świderki 500 g/ })).toBeVisible()
  await expect(shops.getByRole('link', { name: 'Strona produktu: Makaron pełnoziarnisty świderki 500 g' })).toHaveAttribute('href', '/nutrition/products/biedronka-0000000001')
  await page.screenshot({ path: 'test-results/screens/food-shops.png' })

  await context.setOffline(true)
  await dialog.getByLabel('Szukaj produktu').fill('makaron kłosek')
  await expect(dialog.getByText('Brak połączenia. Pokazuję to, co jest na tym urządzeniu.')).toBeVisible()
  await shops.getByRole('button', { name: /^Makaron pełnoziarnisty świderki 500 g/ }).click()
  await dialog.getByLabel('Ilość (g)').fill('200')
  await expect(dialog.getByText(/^680 kcal · białko 26 g/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const sent = confirmed(page, 'PUT', '/api/v1/diary/')
  await context.setOffline(false)
  await sent
  await expect(page.getByText('Makaron pełnoziarnisty świderki 500 g')).toBeVisible()

  // Eaten once, it stands with the foods of the person.
  await add.click()
  await dialog.getByLabel('Szukaj produktu').fill('makaron kłosek')
  await expect(dialog.getByRole('button', { name: /^Makaron pełnoziarnisty świderki 500 g.*ostatnio 200 g$/ })).toBeVisible()
  await expect(shops).toHaveCount(0)
  await page.keyboard.press('Escape')

  // The day is left as it was found.
  const day = personDay(-1)
  const { entries } = (await (await page.request.get(`/api/v1/nutrition/days/${day}`)).json()) as { entries: { id: string, name: string }[] }
  for (const { id, name } of entries) if (name.startsWith('Makaron')) await page.request.delete(`/api/v1/diary/${id}`)
  await page.request.delete(`/api/v1/offers/${offerId}`)
})

test('a dish says how good it is for health: in the list, on its page and while it is written', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/recipes?tab=ready')
  const soup = page.getByRole('link', { name: /^Zupa z czerwonej soczewicy.*Ocena dla zdrowia: \d+ na 100 · na co dzień/ })
  const pancakes = page.getByRole('link', { name: /^Naleśniki z dżemem.*Ocena dla zdrowia: \d+ na 100 · z umiarem/ })
  await expect(soup).toBeVisible()
  await expect(pancakes).toBeVisible()
  await page.getByRole('button', { name: 'Ocena od 70' }).click()
  await expect(pancakes).toHaveCount(0)
  await expect(soup).toBeVisible()
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/recipes-scored.png' })

  // Why, by what is in it and by its ingredients.
  await soup.click()
  const score = page.getByRole('region', { name: 'Ocena dla zdrowia' })
  await expect(score.getByText(/^Podnosi ocenę: .*mało przetworzone/)).toBeVisible()
  await expect(score.getByText(/^Składniki, które ją obniżają: Sól kuchenna jodowana/)).toBeVisible()
  await score.getByText('Jak liczymy ocenę').click()
  await expect(score.getByText('Ocena mówi o jednym daniu, a nie o całym jedzeniu ani o Tobie.')).toBeVisible()
  await fitsTheScreen(page)
  // What a portion has: the values of a label, then the vitamins and minerals no label has.
  const values = page.getByRole('region', { name: 'Wartości odżywcze' })
  await expect(values.getByRole('columnheader')).toHaveText([/^porcja \(\d+ g\)$/, '100 g'])
  await expect(values.getByRole('row', { name: /^Energia \d+ kcal \d+ kcal$/ })).toBeVisible()
  await expect(values.getByText('co najmniej')).toHaveCount(0)
  const inside = page.getByRole('region', { name: 'Witaminy i składniki mineralne' })
  await expect(inside.getByText(/^W jednej porcji \(\d+ g\)\. Procent mówi/)).toBeVisible()
  await expect(inside.getByRole('listitem').filter({ hasText: 'Żelazo' })).toHaveText(/^Żelazo\s*\d+(,\d+)? mg\s*\d+%$/)
  await expect(inside.getByText('To szacunek: liczymy składniki przed gotowaniem')).toBeVisible()
  await inside.getByText('Jak liczymy witaminy').click()
  await expect(inside.getByText('Nie pokazujemy selenu.', { exact: false })).toBeVisible()
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/recipe-score.png', fullPage: true })

  // While it is written the score follows the ingredients, and nothing is saved.
  await page.goto('/nutrition/recipes/new')
  await expect(score).toHaveCount(0)
  const add = async (query: string, name: string) => {
    await page.getByLabel('Dodaj składnik').fill(query)
    await page.getByRole('region', { name: 'Składniki', exact: true }).getByRole('button', { name: new RegExp(`^${name}`) }).click()
  }
  const value = async () => Number(/(\d+) na 100/.exec(await score.innerText())?.[1])
  await add('ryż biały gotowany', 'Ryż biały, gotowany')
  await expect(score.getByText(/\d+ na 100/)).toBeVisible()
  const rice = await value()
  await add('brokuły surowe', 'Brokuły, surowe')
  await expect(score.getByText('Składniki, które ją podnoszą: Brokuły')).toBeVisible()
  expect(await value()).toBeGreaterThan(rice)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/recipe-form-score.png', fullPage: true })

  // Where the server cannot be reached there is no score to show, and the form goes on.
  await page.context().setOffline(true)
  await page.getByLabel('Ile gramów: Brokuły, surowe').fill('250')
  await expect(score).toHaveCount(0)
  await page.context().setOffline(false)
})
