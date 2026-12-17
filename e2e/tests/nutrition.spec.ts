/**
 * Eating: targets worked out from a few facts, a food found under its Polish name and logged by
 * weight, numbers typed in directly, a product of one's own, and a meal added without a
 * connection from what was eaten lately. Runs after mind.spec.ts, as the account
 * first-day.spec.ts set up.
 */
import { type Page, expect, test } from './fixtures'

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
  await expect(dialog.getByText('Brak połączenia. Pokazuję tylko to, co ostatnio zapisujesz.')).toBeVisible()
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
  await dialog.getByRole('button', { name: 'Usuń wpis' }).click()
  await expect(meal(page, 'Obiad').getByRole('button', { name: /^Zupa w barze/ })).toHaveCount(0)
  await expect(page.getByRole('meter', { name: 'Energia' })).toHaveAttribute('aria-valuenow', '676')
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
    await page.getByRole('region', { name: 'Składniki' }).getByRole('button', { name }).first().click()
    await page.getByLabel(/^Ile gramów: /).last().fill(grams)
  }
  await add('ryż biały gotowany', /^Ryż biały, gotowany/, '200')
  await add('jajko na twardo', /^Jajko na twardo/, '100')
  // 2 × 130 + 155 kcal in two portions.
  await expect(page.getByText(/^Jedna porcja: 207,5 kcal|^Jedna porcja: 208 kcal/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recipe.png', fullPage: true })
  await page.getByRole('button', { name: 'Zapisz przepis' }).click()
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
