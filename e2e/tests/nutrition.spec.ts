/**
 * Eating: targets worked out from a few facts, a food found under its Polish name and logged by
 * weight, numbers typed in directly, a product of one's own, and a meal added without a
 * connection from what was eaten lately. Runs after mind.spec.ts, as the account
 * first-day.spec.ts set up.
 */
import { type Page, confirmed, expect, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

async function openNutrition(page: Page) {
  await logIn(page)
  await page.getByRole('link', { name: 'Jedzenie', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Jedzenie' })).toBeVisible()
}

/** Picks an option of a select by the label of the field and the words of the option. */
async function choose(page: Page, field: string, option: string) {
  await page.getByLabel(field, { exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

/** Types a number into a field and leaves it, which is when the field takes the number. */
async function type(page: Page, field: string, value: string) {
  const input = page.getByLabel(field, { exact: true })
  await input.fill(value)
  await input.blur()
}

const meal = (page: Page, name: string) => page.getByRole('region', { name })

test.describe.configure({ mode: 'serial' })

test('targets are worked out from a few facts, say what they rest on, and can be changed by hand', async ({ page }) => {
  await openNutrition(page)

  // Nothing is asked for before the first meal: targets are an offer.
  await expect(page.getByText('Posiłki możesz zapisywać bez celów. Z celami widać, jak dzień ma się do Twoich potrzeb.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/nutrition-empty.png', fullPage: true })
  await page.getByRole('link', { name: 'Ustal cele' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Cele żywieniowe' })).toBeVisible()
  // The height comes from the profile; the rest is asked for here.
  await expect(page.getByLabel('Wzrost (cm)')).toHaveValue('181,5')
  await expect(page.getByText('Uzupełnij pola wyżej, a pojawi się propozycja. Możesz też wpisać własne liczby.')).toBeVisible()

  await choose(page, 'Płeć (do wzoru)', 'mężczyzna')
  await type(page, 'Wiek (lata)', '30')
  await type(page, 'Masa ciała (kg)', '80')

  // Mifflin-St Jeor: 10 × 80 + 6,25 × 181,5 − 5 × 30 + 5 = 1789, times 1,375 for light activity.
  await expect(page.getByText('Szacunek: w spoczynku około 1789 kcal, z ruchem około 2460 kcal dziennie.')).toBeVisible()
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('2460')
  await expect(page.getByLabel('Białko (g)', { exact: true })).toHaveValue('144')
  await expect(page.getByLabel('Tłuszcz (g)')).toHaveValue('75')
  await expect(page.getByLabel('Węglowodany (g)')).toHaveValue('302')
  await expect(page.getByLabel('Błonnik (g)')).toHaveValue('34')

  // Losing half a percent of body weight a week: 440 kcal a day less.
  await choose(page, 'Cel', 'Redukcja')
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('2020')
  await expect(page.getByLabel('Węglowodany (g)')).toHaveValue('222')

  // The fastest pace would go below what the body uses at rest; the target stops there.
  await choose(page, 'Tempo', '1% tygodniowo')
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('1790')
  await expect(page.getByText('Przy tym tempie cel spadłby poniżej potrzeb spoczynkowych, więc zatrzymuje się na nich.')).toBeVisible()
  await choose(page, 'Tempo', '0,5% tygodniowo')
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('2020')

  // A number typed in by hand stays, and a very low one gets a calm note instead of a refusal.
  await type(page, 'Energia (kcal)', '1500')
  await expect(page.getByText('To mniej niż szacowane potrzeby spoczynkowe (1789 kcal). Tak niski cel warto ustalić z lekarzem albo dietetykiem.')).toBeVisible()
  await choose(page, 'Ruch na co dzień', 'Umiarkowany: 3–5 treningów w tygodniu')
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('1500')
  await choose(page, 'Ruch na co dzień', 'Lekki: 1–3 treningi w tygodniu')
  await page.getByRole('button', { name: 'Wróć do wyliczonych' }).click()
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('2020')
  await expect(page.getByText(/To mniej niż szacowane potrzeby spoczynkowe/)).toHaveCount(0)

  // What the numbers rest on is said next to them, with the sources.
  await expect(page.getByText(/wzorem Mifflina i St Jeora, wyprowadzonym z pomiarów 498 zdrowych dorosłych/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Mifflin M\.D\., St Jeor S\.T\./ })).toHaveAttribute('href', 'https://doi.org/10.1093/ajcn/51.2.241')
  await expect(page.getByRole('link', { name: /Frankenfield D\., Roth-Yousey L\., Compher C\. \(2005\)/ })).toHaveAttribute('href', 'https://doi.org/10.1016/j.jada.2005.02.005')
  await expect(page.getByRole('link', { name: /Morton R\.W\. i in\. \(2018\)/ })).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/28698222/')
  await page.screenshot({ path: 'test-results/screens/nutrition-targets.png', fullPage: true })

  await page.getByRole('button', { name: 'Zapisz cele' }).click()
  await expect(page).toHaveURL(/\/nutrition$/)
  await expect(page.getByText('Cele zapisane', { exact: true })).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuemax', '2020')
  await expect(page.getByRole('meter', { name: 'Białko' })).toHaveAttribute('aria-valuemax', '144')

  // Coming back, the form starts from the facts the targets were worked out from.
  await page.getByRole('link', { name: 'Zmień cele' }).click()
  await expect(page.getByLabel('Wiek (lata)')).toHaveValue('30')
  await expect(page.getByLabel('Masa ciała (kg)')).toHaveValue('80')
  await expect(page.getByLabel('Płeć (do wzoru)', { exact: true })).toContainText('mężczyzna')
  await expect(page.getByLabel('Cel', { exact: true })).toContainText('Redukcja')
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('2020')
  // The same after opening the page afresh, when nothing is in memory yet.
  await page.reload()
  await expect(page.getByLabel('Wiek (lata)')).toHaveValue('30')
  await expect(page.getByLabel('Cel', { exact: true })).toContainText('Redukcja')
  await expect(page.getByLabel('Energia (kcal)')).toHaveValue('2020')
})

test('a food is found under its Polish name, logged by weight and counted into the day', async ({ page }) => {
  await openNutrition(page)

  await page.getByRole('button', { name: 'Dodaj do śniadania' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Dodaj do śniadania' })).toBeVisible()
  await expect(dialog.getByText('Wpisz nazwę, na przykład „jajko” albo „ryż”.')).toBeVisible()

  await dialog.getByLabel('Szukaj produktu').fill('jajko')
  await expect(dialog.getByRole('button', { name: /^Jajko sadzone/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/nutrition-search.png' })
  await dialog.getByRole('button', { name: /^Jajko na twardo/ }).click()

  // 100 g to begin with; the numbers follow the amount as it is typed.
  await expect(dialog.getByRole('heading', { name: 'Ile tego było?' })).toBeVisible()
  await expect(dialog.getByLabel('Ilość (g)')).toHaveValue('100')
  await expect(dialog.getByText('155 kcal · białko 12,6 g · tłuszcz 10,6 g · węglowodany 1,1 g')).toBeVisible()
  await dialog.getByLabel('Ilość (g)').fill('120')
  await expect(dialog.getByText('186 kcal · białko 15,1 g · tłuszcz 12,7 g · węglowodany 1,3 g')).toBeVisible()
  // What is in it, in that much and in 100 g; its vitamins for whoever asks.
  const inside = dialog.getByRole('region', { name: 'Wartości odżywcze' })
  await expect(inside.getByRole('columnheader')).toHaveText(['120 g', '100 g'])
  await expect(inside.getByRole('row', { name: 'Białko 15,1 g 12,6 g' })).toBeVisible()
  await inside.getByText('Witaminy i składniki mineralne', { exact: true }).click()
  await expect(inside.getByText(/^W 120 g\. Procent mówi/)).toBeVisible()
  await expect(inside.getByRole('listitem').filter({ hasText: 'Witamina B12' })).toHaveText(/^Witamina B12\s*\d+(,\d+)? µg\s*\d+%$/)
  await page.screenshot({ path: 'test-results/screens/nutrition-amount.png' })
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  const egg = meal(page, 'Śniadanie').getByRole('button', { name: 'Jajko na twardo: zmień ilość albo usuń' })
  await expect(egg).toContainText('120 g · B 15 g · T 13 g · W 1 g')
  await expect(egg).toContainText('186 kcal')
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '186')

  // Typed without Polish letters, the words still find the food.
  await page.getByRole('button', { name: 'Dodaj do obiadu' }).click()
  await dialog.getByLabel('Szukaj produktu').fill('ryz bialy gotowany')
  await dialog.getByRole('button', { name: /^Ryż biały, gotowany/ }).click()
  await dialog.getByLabel('Ilość (g)').fill('150')
  await expect(dialog.getByText(/^195 kcal · białko 4 g/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  const rice = meal(page, 'Obiad').getByRole('button', { name: 'Ryż biały, gotowany: zmień ilość albo usuń' })
  await expect(rice).toContainText('195 kcal')
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '381')

  // The amount of an entry can be changed afterwards.
  await rice.click()
  await dialog.getByLabel('Ilość (g)').fill('180')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(rice).toContainText('180 g')
  await expect(rice).toContainText('234 kcal')
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '420')

  // The server counted the same: after a reload the day is what it was.
  await page.reload()
  await expect(rice).toContainText('234 kcal')
  await expect(egg).toContainText('186 kcal')
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '420')
})

test('numbers can be typed in directly, and a product of one\'s own is made from its label', async ({ page }) => {
  await openNutrition(page)
  const dialog = page.getByRole('dialog')

  // A quick entry needs the energy and nothing else.
  await page.getByRole('button', { name: 'Dodaj do obiadu' }).click()
  await dialog.getByRole('button', { name: 'Szybki wpis' }).click()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog.getByText('Podaj liczbę kalorii.')).toBeVisible()
  await dialog.getByLabel('Co to było').fill('Zupa w barze')
  await dialog.getByLabel('Energia (kcal)').fill('320')
  await dialog.getByLabel('Białko', { exact: true }).fill('12')
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const soup = meal(page, 'Obiad').getByRole('button', { name: 'Zupa w barze: zmień ilość albo usuń' })
  await expect(soup).toContainText('B 12 g · T 0 g · W 0 g')
  await expect(soup).toContainText('320 kcal')

  // A product that is not in the list: the form starts from what was typed into the search.
  await page.getByRole('button', { name: 'Dodaj przekąskę' }).click()
  await dialog.getByLabel('Szukaj produktu').fill('Skyr waniliowy')
  await dialog.getByRole('button', { name: 'Własny produkt' }).click()
  await expect(dialog.getByLabel('Nazwa', { exact: true })).toHaveValue('Skyr waniliowy')

  await dialog.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(dialog.getByText('Podaj energię, białko, tłuszcz i węglowodany w 100 g.')).toBeVisible()

  // Values as they are on a Polish label, with commas.
  await dialog.getByLabel('Energia (kcal)').fill('64')
  await dialog.getByLabel('Białko (g)').fill('9,5')
  await dialog.getByLabel('Tłuszcz (g)').fill('0,2')
  await dialog.getByLabel('Węglowodany (g)').fill('6,1')
  await dialog.getByLabel('Porcja', { exact: true }).fill('kubek')
  await dialog.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(dialog.getByText('Podaj nazwę porcji i jej wagę albo zostaw oba pola puste.')).toBeVisible()
  await dialog.getByLabel('Waga (g)').fill('200')
  await page.screenshot({ path: 'test-results/screens/nutrition-own-product.png' })
  await dialog.getByRole('button', { name: 'Zapisz produkt' }).click()

  // Saved, it goes straight to "how much", starting from its serving.
  await expect(dialog.getByRole('heading', { name: 'Ile tego było?' })).toBeVisible()
  await expect(dialog.getByLabel('Ilość (g)')).toHaveValue('200')
  await expect(dialog.getByText('128 kcal · białko 19 g · tłuszcz 0,4 g · węglowodany 12,2 g')).toBeVisible()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(meal(page, 'Przekąski').getByRole('button', { name: 'Skyr waniliowy: zmień ilość albo usuń' })).toContainText('128 kcal')

  // 186 + 234 + 320 + 128 kcal, against the targets of the day.
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '868')
  await expect(page.getByText('z 2020 kcal')).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Białko' })).toHaveAttribute('aria-valuenow', '51')
  await page.screenshot({ path: 'test-results/screens/nutrition-day.png', fullPage: true })

  // The product is found by its name from now on, marked as one's own.
  await page.getByRole('button', { name: 'Dodaj do kolacji' }).click()
  await dialog.getByLabel('Szukaj produktu').fill('skyr')
  await expect(dialog.getByRole('button', { name: /^Skyr waniliowy.*ostatnio 200 g.*własny/ })).toBeVisible()
})

test('without a connection a meal is added from what was eaten lately and sent later', async ({ page, context }) => {
  await openNutrition(page)
  await expect(meal(page, 'Przekąski').getByRole('button', { name: /^Skyr waniliowy/ })).toBeVisible()
  const dialog = page.getByRole('dialog')

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Dodaj do kolacji' }).click()
  await expect(dialog.getByText('Brak połączenia. Pokazuję to, co jest na tym urządzeniu.')).toBeVisible()
  // What was eaten lately is on the device; the words narrow it down.
  await expect(dialog.getByRole('button', { name: /^Jajko na twardo/ })).toBeVisible()
  await dialog.getByLabel('Szukaj produktu').fill('skyr')
  await expect(dialog.getByRole('button', { name: /^Jajko na twardo/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: /^Skyr waniliowy/ }).click()
  // The amount of the last time is offered.
  await expect(dialog.getByLabel('Ilość (g)')).toHaveValue('200')
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  const supper = meal(page, 'Kolacja').getByRole('button', { name: 'Skyr waniliowy: zmień ilość albo usuń' })
  await expect(supper).toContainText('128 kcal')
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '996')
  await expect(page.getByText('1 zmiana czeka na połączenie')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/nutrition-offline.png', fullPage: true })

  await context.setOffline(false)
  await expect(page.getByText('1 zmiana czeka na połączenie')).toHaveCount(0)
  await page.reload()
  await expect(supper).toContainText('128 kcal')

  // An entry is removed from the window it opens.
  await meal(page, 'Obiad').getByRole('button', { name: 'Zupa w barze: zmień ilość albo usuń' }).click()
  await expect(dialog.getByText('320 kcal · B 12 g · T 0 g · W 0 g')).toBeVisible()
  const removed = confirmed(page, 'DELETE', '/api/v1/diary/')
  await dialog.getByRole('button', { name: 'Usuń wpis' }).click()
  await expect(meal(page, 'Obiad').getByRole('button', { name: /^Zupa w barze/ })).toHaveCount(0)
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '676')
  await removed
  await page.reload()
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '676')
})

test('an earlier day keeps the targets it had, and today shows the day so far on the first screen', async ({ page }) => {
  await openNutrition(page)

  // The targets count from the day they were set: yesterday had none, and nothing to set there.
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await expect(page.getByText('Tego dnia nie było jeszcze celów.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ustal cele' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Następny dzień' })).toBeEnabled()
  await page.getByRole('button', { name: 'Dziś', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Następny dzień' })).toBeDisabled()
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '676')

  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByText('676 z 2020 kcal · białko 58 z 144 g')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-with-nutrition.png', fullPage: true })
  await page.getByRole('link', { name: 'Dodaj posiłek' }).click()
  await expect(page).toHaveURL(/\/nutrition$/)
})

test('vitamins and minerals are shown next to reference values, with what the page does not know', async ({ page }) => {
  await openNutrition(page)
  await page.getByRole('link', { name: 'Witaminy i minerały' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Witaminy i minerały' })).toBeVisible()
  // Part of the day was a product from a label, which says nothing of vitamins.
  await expect(page.getByText(/^Średnia z 1 dnia\. Znamy skład \d+% zapisanej energii\.$/)).toBeVisible()
  await expect(page.getByText('Te liczby są zaniżone')).toBeVisible()
  const low = page.getByRole('region', { name: 'Tu jest najwięcej miejsca' })
  await expect(low.getByRole('meter', { name: 'Witamina C' })).toHaveAttribute('aria-valuenow', '0')
  await expect(low.getByText(/^Sporo mają: /).first()).toBeVisible()
  await expect(page.getByText(/mniej nie znaczy niedobór/)).toBeVisible()
  await expect(page.getByRole('link', { name: /EFSA \(European Food Safety Authority\) \(2017\)/ })).toHaveAttribute('href', 'https://doi.org/10.2903/sp.efsa.2017.e15121')
  await page.screenshot({ path: 'test-results/screens/nutrients.png', fullPage: true })
})

test('a recipe becomes a food, and a meal can be taken over from the day before', async ({ page }) => {
  await openNutrition(page)
  await page.getByRole('link', { name: 'Przepisy' }).click()
  await page.getByRole('link', { name: 'Nowy przepis' }).click()
  await page.getByLabel('Nazwa dania').fill('Ryż z jajkiem')
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()
  await expect(page.getByText('Dodaj składniki i podaj, ile waży każdy z nich.')).toBeVisible()

  const add = async (words: string, name: RegExp, grams: string) => {
    await page.getByLabel('Dodaj składnik').fill(words)
    await page.getByRole('region', { name: 'Składniki', exact: true }).getByRole('button', { name }).first().click()
    await page.getByLabel(/^Ile gramów: /).last().fill(grams)
  }
  await add('ryż biały gotowany', /^Ryż biały, gotowany/, '200')
  await add('jajko na twardo', /^Jajko na twardo/, '100')
  // 2 × 130 + 155 kcal in two portions.
  await expect(page.getByText(/^Jedna porcja: 207,5 kcal|^Jedna porcja: 208 kcal/)).toBeVisible()
  // Said in pieces too, next to the weight.
  const ingredients = page.getByRole('region', { name: 'Składniki', exact: true })
  await ingredients.getByRole('button', { name: 'Dodaj miarę' }).last().click()
  await page.getByLabel('Ile sztuk lub łyżek: Jajko na twardo').fill('2')

  // Steps are added one after another; a pasted text becomes as many as it has lines.
  const steps = page.getByRole('region', { name: 'Kroki' })
  await steps.getByRole('button', { name: 'Dodaj krok' }).click()
  await expect(page.getByLabel('Krok 1', { exact: true })).toBeFocused()
  await page.getByLabel('Krok 1', { exact: true }).evaluate((field, text) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text', text)
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  }, '1. Podgrzej ryż.\n2. Dodaj jajko.\n')
  await expect(page.getByLabel('Krok 2', { exact: true })).toHaveValue('Dodaj jajko.')
  await steps.getByRole('button', { name: 'Dodaj krok' }).click()
  await page.getByLabel('Krok 3', { exact: true }).fill('Ugotuj jajka.')
  await page.getByLabel('Minutnik do kroku 3, w minutach').fill('9')
  await steps.getByRole('button', { name: 'Przesuń w górę krok 3' }).click()
  await steps.getByRole('button', { name: 'Przesuń w górę krok 2' }).click()
  await page.getByLabel('Czas (min)').fill('15')
  await page.screenshot({ path: 'test-results/screens/recipe.png', fullPage: true })
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()

  // Saved, it is there to read, in the order it was put in.
  await expect(page.getByRole('heading', { level: 1, name: 'Ryż z jajkiem' })).toBeVisible()
  await expect(steps.getByRole('listitem')).toHaveText([/Ugotuj jajka\..*9 min/, /Podgrzej ryż\./, /Dodaj jajko\./])
  await expect(ingredients.getByText('100 g · 2 sztuki')).toBeVisible()
  await ingredients.getByRole('button', { name: 'Mniej porcji' }).click()
  await expect(ingredients.getByText('50 g · 1 sztuka')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe-read.png', fullPage: true })

  // Changing it starts from what was saved.
  await page.getByRole('link', { name: 'Zmień przepis' }).click()
  await expect(page.getByLabel('Krok 1', { exact: true })).toHaveValue('Ugotuj jajka.')
  await expect(page.getByLabel('Minutnik do kroku 1, w minutach')).toHaveValue('9')
  await page.getByLabel('Krok 2', { exact: true }).fill('Podgrzej ryż na maśle.')
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()
  await expect(steps.getByText('Podgrzej ryż na maśle.')).toBeVisible()

  await page.getByRole('link', { name: 'Przepisy' }).click()
  await expect(page.getByRole('link', { name: /Ryż z jajkiem.*Porcja 150 g: 20[78] kcal/ })).toBeVisible()

  // It is found like any food, with a portion to begin with. Logged for a supper two days ago…
  await page.getByRole('link', { name: 'Jedzenie', exact: true }).first().click()
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await page.getByRole('button', { name: 'Dodaj do kolacji' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Szukaj produktu').fill('ryz z jajkiem')
  await dialog.getByRole('button', { name: /^Ryż z jajkiem/ }).click()
  await expect(dialog.getByLabel('Ilość (g)')).toHaveValue('150')
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(meal(page, 'Kolacja').getByRole('button', { name: /^Ryż z jajkiem/ })).toBeVisible()

  // …it is taken over to the supper of yesterday with one tap, and stays there.
  await page.getByRole('button', { name: 'Następny dzień' }).click()
  await expect(meal(page, 'Kolacja').getByRole('button', { name: /^Ryż z jajkiem/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Kolacja: jak dzień wcześniej' }).click()
  await expect(meal(page, 'Kolacja').getByRole('button', { name: /^Ryż z jajkiem/ })).toContainText('150 g')
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await page.getByRole('button', { name: 'Następny dzień' }).click()
  await expect(meal(page, 'Kolacja').getByRole('button', { name: /^Ryż z jajkiem/ })).toHaveCount(1)

  // Where the day before had nothing, that is said plainly.
  await page.getByRole('button', { name: 'Śniadanie: jak dzień wcześniej' }).click()
  await expect(page.getByText('Dzień wcześniej nic tu nie ma.', { exact: true })).toBeVisible()
})

test('a ready-made recipe is chosen, cooked step by step with a timer, and put into the diary', async ({ page }) => {
  await page.clock.install()
  await openNutrition(page)
  await page.getByRole('link', { name: 'Przepisy' }).click()
  await page.getByRole('tab', { name: 'Gotowe' }).click()

  // Narrowed down by what is in the fridge, by the meal and by the time there is.
  await page.getByLabel('Szukaj po nazwie albo składniku').fill('soczewica')
  await expect(page.getByRole('link', { name: /^Zupa z czerwonej soczewicy/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Curry/ })).toHaveCount(0)
  await page.getByLabel('Szukaj po nazwie albo składniku').fill('')
  await page.screenshot({ path: 'test-results/screens/recipes-ready.png' })
  const filters = page.getByRole('group', { name: 'Filtry' })
  await filters.getByRole('button', { name: 'Śniadanie' }).click()
  await filters.getByRole('button', { name: 'Do 30 minut' }).click()
  await filters.getByRole('button', { name: 'Bez mięsa i ryb' }).click()
  await expect(page.getByRole('link', { name: /pastą z tuńczyka/ })).toHaveCount(0)
  await page.getByRole('link', { name: /^Szakszuka z fetą.*25 min · \d+ kcal i \d+ g białka w porcji/ }).click()

  const ingredients = page.getByRole('region', { name: 'Składniki', exact: true })
  await expect(ingredients.getByText('220 g · 4 sztuki')).toBeVisible()
  await ingredients.getByRole('button', { name: 'Więcej porcji' }).click()
  await expect(ingredients.getByText('3 porcje')).toBeVisible()
  await expect(ingredients.getByText('330 g · 6 sztuk')).toBeVisible()
  await expect(ingredients.getByText('23 g · 1½ łyżki')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe-ready.png', fullPage: true })

  await page.getByRole('link', { name: 'Gotuj krok po kroku' }).click()
  await expect(page.getByRole('heading', { name: 'Przygotuj składniki' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Jajko kurze całe' }).click()
  await expect(page.getByRole('checkbox', { name: 'Jajko kurze całe' })).toBeChecked()
  await page.screenshot({ path: 'test-results/screens/cook-prepare.png', fullPage: true })
  await page.getByRole('button', { name: 'Zaczynamy' }).click()
  await expect(page.getByRole('heading', { name: 'Krok 1 z 6' })).toBeVisible()
  await page.getByRole('button', { name: 'Dalej' }).click()
  await page.getByRole('button', { name: 'Włącz minutnik: 7 min' }).click()

  // It counts on while the next steps are read, on other screens, and after a reload.
  const timers = page.getByRole('region', { name: 'Minutniki' })
  await expect(timers.getByRole('timer')).toHaveText(/^(7:00|6:5\d)$/)
  await page.getByRole('button', { name: 'Dalej' }).click()
  await page.screenshot({ path: 'test-results/screens/cook-step.png' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Krok 3 z 6' })).toBeVisible()
  await page.getByRole('button', { name: 'Pokaż składniki' }).click()
  await expect(page.getByText('330 g · 6 sztuk')).toBeVisible()
  await page.clock.fastForward('07:01')
  await expect(timers.getByRole('alert')).toHaveText('Czas minął')
  await page.screenshot({ path: 'test-results/screens/cook-timer-over.png' })
  await timers.getByRole('button', { name: 'Wyłącz minutnik: Krok 2 · Szakszuka z fetą' }).click()
  await expect(timers).toHaveCount(0)

  for (let step = 3; step < 6; step++) await page.getByRole('button', { name: 'Dalej' }).click()
  await page.getByRole('button', { name: 'Gotowe' }).click()
  await expect(page.getByRole('heading', { name: 'Smacznego!' })).toBeVisible()
  await page.getByRole('button', { name: 'Zapisz w dzienniku' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Posiłek').click()
  await page.getByRole('option', { name: 'Kolacja' }).click()
  await dialog.getByRole('button', { name: 'Zapisz', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('link', { name: 'Jedzenie', exact: true }).first().click()
  await expect(meal(page, 'Kolacja').getByRole('button', { name: /^Szakszuka z fetą/ })).toContainText('425 g')
})

test('a ready-made recipe is changed into one of one\'s own', async ({ page }) => {
  await openNutrition(page)
  await page.goto('/nutrition/recipes?tab=ready')
  await page.getByRole('link', { name: /^Guacamole/ }).click()
  await page.getByRole('link', { name: 'Zmień po swojemu' }).click()
  await expect(page.getByText('To kopia gotowego przepisu. Zmień, co chcesz, i zapisz jako swój.')).toBeVisible()
  await page.getByLabel('Nazwa dania').fill('Moje guacamole')

  // Something the catalogue does not know is added from here, without losing what was written.
  await page.getByLabel('Dodaj składnik').fill('qxzwv sos')
  await page.getByRole('button', { name: 'Dodaj własny produkt' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nazwa', { exact: true }).fill('Sos jalapeño')
  await dialog.getByLabel('Energia (kcal)').fill('30')
  await dialog.getByLabel('Białko (g)').fill('1')
  await dialog.getByLabel('Tłuszcz (g)').fill('0')
  await dialog.getByLabel('Węglowodany (g)').fill('6')
  await dialog.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByLabel('Ile gramów: Sos jalapeño').fill('20')
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Moje guacamole' })).toBeVisible()
  await expect(page.getByText('Sos jalapeño')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zmień przepis' })).toBeVisible()
  await page.getByRole('link', { name: 'Przepisy' }).click()
  await expect(page.getByRole('link', { name: /^Moje guacamole/ })).toBeVisible()
})

test('there are many shopping lists, also without a signal', async ({ page, context }) => {
  await openNutrition(page)
  await page.goto('/nutrition/shopping')
  const add = async (name: string) => {
    await page.getByLabel('Co kupić?').fill(name)
    await page.getByLabel('Co kupić?').press('Enter')
    await expect(page.getByRole('button', { name: `W koszyku: ${name}` })).toBeVisible()
  }
  await add('Worki na śmieci')
  const cards = page.getByRole('list', { name: 'Listy zakupów' })
  const card = (name: string) => cards.getByRole('button', { name: new RegExp(`^${name}`) })
  const isOpen = (name: string) => expect(card(name)).toHaveAttribute('aria-pressed', 'true')
  await isOpen('Główna lista')
  await expect(card('Główna lista')).toContainText('1 do kupienia')

  const nameList = async (name: string) => {
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Nazwa listy').fill(name)
    await dialog.getByRole('button', { name: 'Zapisz' }).click()
    await expect(dialog).toHaveCount(0)
  }
  await card('Nowa lista').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Podaj nazwę listy.')).toBeVisible()
  await nameList('Impreza')
  await isOpen('Impreza')
  await expect(page.getByText('Worki na śmieci')).toHaveCount(0)
  await add('Lód')

  // A list begun, filled and renamed with no signal reaches the server whole.
  await context.setOffline(true)
  await card('Nowa lista').click()
  await nameList('Dzialka')
  await add('Węgiel do grilla')
  await page.getByRole('button', { name: 'Więcej: Dzialka' }).click()
  await page.getByRole('menuitem', { name: 'Zmień nazwę' }).click()
  await nameList('Działka')
  await expect(page.getByText('3 zmiany czekają na połączenie')).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('3 zmiany czekają na połączenie')).toHaveCount(0)
  await page.reload()
  await isOpen('Działka')
  await expect(page.getByRole('button', { name: 'W koszyku: Węgiel do grilla' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping-lists.png', fullPage: true })

  // The ingredients of a recipe go where the person says.
  await page.goto('/nutrition/recipes?tab=ready')
  await page.getByRole('link', { name: /^Krem z dyni/ }).click()
  await page.getByRole('button', { name: 'Do listy zakupów' }).click()
  const buying = page.getByRole('dialog')
  await expect(buying.getByRole('radio', { name: 'Działka' })).toBeChecked()
  await buying.getByRole('radio', { name: 'Impreza' }).click()
  await page.screenshot({ path: 'test-results/screens/recipe-buy-list.png' })
  await buying.getByRole('button', { name: 'Dodaj do listy' }).click()
  await page.getByRole('button', { name: 'Otwórz listę' }).first().click()
  await isOpen('Impreza')
  await expect(page.getByRole('button', { name: 'W koszyku: Lód' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'W koszyku: Marchew' })).toBeVisible()

  // Removing a list takes what is on it, and nothing else.
  const removed = confirmed(page, 'DELETE', '/api/v1/shopping/lists/')
  await page.getByRole('button', { name: 'Więcej: Impreza' }).click()
  await page.getByRole('menuitem', { name: 'Usuń listę' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń listę' }).click()
  await removed
  await isOpen('Główna lista')
  await expect(page.getByRole('button', { name: 'W koszyku: Worki na śmieci' })).toBeVisible()
  await expect(page.getByText('Lód')).toHaveCount(0)
})

test('the shopping list takes ingredients from recipes and works in a shop without a signal', async ({ page, context }) => {
  await openNutrition(page)
  await page.goto('/nutrition/recipes?tab=ready')
  const buy = async (name: RegExp, without?: string) => {
    await page.getByRole('link', { name }).click()
    await page.getByRole('button', { name: 'Do listy zakupów' }).click()
    const dialog = page.getByRole('dialog')
    if (without) await dialog.getByRole('checkbox', { name: without }).click()
    await page.screenshot({ path: 'test-results/screens/recipe-buy.png' })
    await dialog.getByRole('button', { name: 'Dodaj do listy' }).click()
    await expect(dialog).toHaveCount(0)
  }
  await buy(/^Krem z dyni/, 'Sól kuchenna jodowana')
  await page.getByRole('link', { name: 'Przepisy' }).click()
  await buy(/^Zupa z czerwonej soczewicy/, 'Sól kuchenna jodowana')
  await page.getByRole('button', { name: 'Otwórz listę' }).first().click()

  // Sorted the way a shop is; the carrots of both soups are one thing to buy, water is none.
  await expect(page.getByRole('heading', { level: 1, name: 'Lista zakupów' })).toBeVisible()
  const vegetables = page.getByRole('region', { name: 'Warzywa i owoce' })
  await expect(vegetables.getByRole('button', { name: 'W koszyku: Marchew' })).toContainText('300 g · 4 sztuki')
  await expect(page.getByText('Woda z kranu')).toHaveCount(0)
  await expect(page.getByText('Sól kuchenna jodowana')).toHaveCount(0)

  await page.getByLabel('Co kupić?').fill('Papier do pieczenia')
  await page.getByLabel('Co kupić?').press('Enter')
  await expect(page.getByRole('region', { name: 'Pozostałe' }).getByText('Papier do pieczenia')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping.png', fullPage: true })

  await context.setOffline(true)
  await vegetables.getByRole('button', { name: 'W koszyku: Marchew' }).click()
  await page.getByRole('button', { name: 'W koszyku: Papier do pieczenia' }).click()
  const basket = page.getByRole('region', { name: 'W koszyku' })
  await expect(basket.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByText('2 zmiany czekają na połączenie')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping-offline.png', fullPage: true })
  await context.setOffline(false)
  await expect(page.getByText('2 zmiany czekają na połączenie')).toHaveCount(0)

  await page.reload()
  await expect(basket.getByRole('listitem')).toHaveCount(2)
  await basket.getByRole('button', { name: 'Jeszcze do kupienia: Papier do pieczenia' }).click()
  await expect(basket.getByRole('listitem')).toHaveCount(1)
  const removed = confirmed(page, 'DELETE', '/api/v1/shopping/items/')
  await basket.getByRole('button', { name: 'Usuń kupione' }).click()
  await expect(basket).toHaveCount(0)
  await removed
  await page.reload()
  await expect(page.getByRole('button', { name: 'W koszyku: Papier do pieczenia' })).toBeVisible()
  await expect(page.getByRole('button', { name: /: Marchew$/ })).toHaveCount(0)
})

test('a meal plan is proposed, scored, bought for and put into the diary', async ({ page, context }) => {
  await openNutrition(page)
  await page.getByRole('link', { name: 'Jadłospisy' }).click()
  await page.getByRole('button', { name: 'Nowy jadłospis' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Utwórz' }).click()
  await expect(dialog.getByText('Podaj nazwę jadłospisu.')).toBeVisible()
  await dialog.getByLabel('Nazwa jadłospisu').fill('Zwykły tydzień')
  await dialog.getByRole('spinbutton', { name: 'Ile dni' }).fill('2')
  await dialog.getByRole('button', { name: 'Utwórz' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Zwykły tydzień' })).toBeVisible()
  const day = (n: number) => page.getByRole('region', { name: `Dzień ${n}`, exact: true })
  await expect(day(2)).toBeVisible()
  await expect(day(3)).toHaveCount(0)

  // Something picked by hand stays, and the proposal fills the rest.
  await page.getByRole('button', { name: 'Dzień 1, Śniadanie: dodaj' }).click()
  await dialog.getByLabel('Szukaj produktu').fill('jajko')
  await dialog.getByRole('button', { name: /^Jajko/ }).first().click()
  await dialog.getByLabel('Ilość (g)').fill('120')
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(day(1).getByText('120 g')).toBeVisible()
  await page.getByRole('button', { name: 'Zaproponuj' }).click()
  await expect(dialog.getByRole('region', { name: 'Dzień 2' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Inna propozycja' }).click()
  await page.screenshot({ path: 'test-results/screens/meal-plan-proposal.png' })
  await dialog.getByRole('button', { name: 'Dodaj do jadłospisu' }).click()
  await expect(dialog).toHaveCount(0)
  // Eggs and three dishes, then four dishes; with no empty meal there is nothing to propose.
  await expect(day(1).getByRole('button', { name: /zmień ilość albo usuń$/ })).toHaveCount(4)
  await expect(day(2).getByRole('button', { name: /zmień ilość albo usuń$/ })).toHaveCount(4)
  await expect(page.getByRole('button', { name: 'Zaproponuj' })).toHaveCount(0)

  const score = page.getByRole('region', { name: 'Ocena dla zdrowia' })
  await expect(score.getByText(/\d+ na 100/)).toBeVisible()
  await expect(day(2).getByText(/\d+ na 100/)).toBeVisible()
  // The words for a single food are not for days of eating.
  await expect(score.getByText('na co dzień', { exact: false }).locator('visible=true')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/meal-plan.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/meal-plan-dark.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'light' })

  // Changed without a signal: the days are there, the score has to wait.
  await context.setOffline(true)
  await day(1).getByRole('button', { name: /^Jajko/ }).click()
  await dialog.getByLabel('Ilość (g)').fill('60')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(day(1).getByText('60 g', { exact: true })).toBeVisible()
  await expect(page.getByText('Ocenę, cele i witaminy policzymy, gdy wróci połączenie.')).toBeVisible()
  await context.setOffline(false)
  await expect(score.getByText(/\d+ na 100/)).toBeVisible()
  await page.reload()
  await expect(day(1).getByText('60 g', { exact: true })).toBeVisible()

  // To buy: one day, for two.
  await page.getByRole('button', { name: 'Do listy zakupów' }).click()
  await dialog.getByRole('button', { name: 'Dzień 2' }).click()
  await dialog.getByRole('spinbutton', { name: 'Dla ilu osób' }).fill('2')
  await dialog.getByRole('spinbutton', { name: 'Dla ilu osób' }).press('Enter')
  await expect(dialog.getByRole('listitem').filter({ hasText: /^Jajko/ }).first()).toContainText('120 g')
  await dialog.getByRole('radio', { name: 'Nowa lista' }).click()
  await dialog.getByLabel('Nazwa listy').fill('Na jadłospis')
  await page.screenshot({ path: 'test-results/screens/meal-plan-buy.png' })
  await dialog.getByRole('button', { name: 'Dodaj do listy' }).click()
  await page.getByRole('button', { name: 'Otwórz listę' }).first().click()
  await expect(page.getByRole('list', { name: 'Listy zakupów' }).getByRole('button', { name: /^Na jadłospis/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^W koszyku: Jajko/ }).first()).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/shopping-cards.png', fullPage: true })

  // A meal of it, eaten: an ordinary entry of the diary.
  await page.goto('/nutrition/plans')
  await expect(page.getByRole('link', { name: /Zwykły tydzień/ })).toContainText('2 dni')
  await page.screenshot({ path: 'test-results/screens/meal-plans.png', fullPage: true })
  await page.getByRole('link', { name: /Zwykły tydzień/ }).click()
  await page.getByRole('button', { name: 'Dzień 1: więcej' }).click()
  await page.getByRole('menuitem', { name: 'Do dziennika' }).click()
  for (const meal of ['Obiad', 'Kolacja', 'Przekąski']) await dialog.getByRole('checkbox', { name: meal }).click()
  const logged = confirmed(page, 'PUT', '/api/v1/diary/')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await logged
  await page.goto('/nutrition')
  await expect(page.getByRole('region', { name: 'Śniadanie' }).getByText('60 g', { exact: false }).first()).toBeVisible()

  // A copy is a plan of its own.
  await page.goto('/nutrition/plans')
  await page.getByRole('link', { name: /Zwykły tydzień/ }).click()
  await page.getByRole('button', { name: 'Więcej', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Powiel jadłospis' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Zwykły tydzień (kopia)' })).toBeVisible()
  const removed = confirmed(page, 'DELETE', '/api/v1/meal-plans/')
  await page.getByRole('button', { name: 'Więcej', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Usuń jadłospis' }).click()
  await dialog.getByRole('button', { name: 'Usuń jadłospis' }).click()
  await removed
  await expect(page.getByRole('link', { name: /Zwykły tydzień/ })).toHaveCount(1)
})
