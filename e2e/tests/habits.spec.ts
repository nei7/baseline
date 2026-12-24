/**
 * A day with habits: adding one from the library, keeping it, the check-in, a hard day, changes
 * made without a connection, and a habit kept by a rule. Runs after first-day.spec.ts, as the
 * account it set up.
 */
import { type Locator, type Page, confirmed, expect, personDay, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

test.describe.configure({ mode: 'serial' })

test('a habit from the library shows what the research says and lands on today', async ({ page }) => {
  await logIn(page)
  await expect(page.getByText('Nie masz jeszcze żadnego nawyku.')).toBeVisible()
  await page.getByRole('link', { name: 'Wybierz z biblioteki' }).click()
  await expect(page).toHaveURL(/\/habits\/library$/)

  // Every entry says how it works in practice, how strong the evidence is and names its source.
  const walk = page.getByRole('listitem').filter({ hasText: 'regularne chodzenie' })
  await expect(walk.getByText('Na czym polega')).toBeVisible()
  await expect(walk.getByText('Dowody: mocne')).toBeVisible()
  await expect(walk.getByRole('link', { name: /Oja P\. i in\. \(2018\)/ })).toHaveAttribute('href', 'https://doi.org/10.1136/bjsports-2017-098558')
  await page.screenshot({ path: 'test-results/screens/library.png', fullPage: true })

  // Filtering by topic narrows the list to that shelf and back.
  await page.getByRole('button', { name: 'Skóra', exact: true }).click()
  await expect(page.getByRole('heading', { level: 3, name: 'Krem z filtrem SPF' })).toBeVisible()
  await expect(walk).toBeHidden()
  await page.getByRole('button', { name: 'Wszystkie', exact: true }).click()
  await expect(walk).toBeVisible()

  await walk.getByRole('link', { name: 'Dodaj' }).click()
  await expect(page).toHaveURL(/\/habits\/new\?template=walk$/)
  await expect(page.getByText('Na czym polega')).toBeVisible()
  await expect(page.getByLabel('Nazwa')).toHaveValue('Spacer')
  await expect(page.getByLabel('Cel na dzień')).toHaveValue('20')
  await page.getByLabel('Po czym i gdzie').fill('Po obiedzie, dookoła osiedla')
  await page.getByRole('button', { name: 'Dodaj nawyk' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('Spacer', { exact: true })).toBeVisible()
  await expect(page.getByText('0 / 20 min')).toBeVisible()
  await expect(page.getByText('0 z 1')).toBeVisible()
})

test('an amount grows with taps, and reaching the minimum already keeps the day', async ({ page }) => {
  await logIn(page)
  const more = page.getByRole('button', { name: 'Więcej: Spacer' })

  await more.click()
  // Five minutes: the minimal version, which counts.
  await expect(page.getByText('5 / 20 min')).toBeVisible()
  await expect(page.getByText('1 z 1')).toBeVisible()
  await expect(page.getByText('+10 XP', { exact: true })).toBeVisible()

  await more.click()
  await more.click()
  const kept = confirmed(page, 'PUT', '/logs/', '"value":20')
  await more.click()
  await expect(page.getByText('20 / 20 min')).toBeVisible()
  await kept

  // The day earned its points once; the server has it after a reload.
  await page.reload()
  await expect(page.getByText('20 / 20 min')).toBeVisible()
  await expect(page.getByText('30 XP łącznie')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-habits.png', fullPage: true })
})

test('a tap on the round button takes the day back, and another keeps it again', async ({ page }) => {
  await logIn(page)
  await page.getByRole('button', { name: 'Cofnij: Spacer' }).click()
  await expect(page.getByText('0 / 20 min')).toBeVisible()
  await expect(page.getByText('20 XP łącznie')).toBeVisible()

  await page.getByRole('button', { name: 'Zalicz: Spacer' }).click()
  await expect(page.getByText('20 / 20 min')).toBeVisible()
  await expect(page.getByText('30 XP łącznie')).toBeVisible()
})

test('the check-in takes one tap, and the details are optional', async ({ page }) => {
  await logIn(page)
  await expect(page.getByRole('heading', { name: 'Jak się dziś czujesz?' })).toBeVisible()
  await page.getByRole('radio', { name: 'Dobrze', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Dzisiejszy check-in' })).toBeVisible()
  await expect(page.getByText('+5 XP', { exact: true })).toBeVisible()

  // The details opened by themselves after the first tap.
  await page.getByRole('radio', { name: 'Energia: 2' }).click()
  await page.getByLabel('Sen ostatniej nocy').fill('6,5')
  // The request that carries the details, not the earlier one that carried only the mood.
  const saved = page.waitForResponse(response => response.url().includes('/api/v1/checkins/') && (response.request().postData() ?? '').includes('"energy":2'))
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await saved

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Dobrze', exact: true })).toBeChecked()
  await page.getByRole('button', { name: 'Szczegóły' }).click()
  await expect(page.getByRole('radio', { name: 'Energia: 2' })).toBeChecked()
  await expect(page.getByLabel('Sen ostatniej nocy')).toHaveValue('6,5')

  // Later in the day another face changes the mood and leaves the details as they were.
  await page.reload()
  const changed = confirmed(page, 'PUT', '/api/v1/checkins/', '"mood":3')
  await page.getByRole('radio', { name: 'Tak sobie' }).click()
  expect((await changed).request().postDataJSON()).toMatchObject({ mood: 3, energy: 2, sleepHours: 6.5 })
})

test('on a hard day one tap records the smallest version', async ({ page }) => {
  await logIn(page)
  // A second habit, yes/no, with a minimal version.
  await page.getByRole('link', { name: 'Nawyki' }).click()
  await page.getByRole('link', { name: 'Własny nawyk' }).click()
  await page.getByLabel('Nazwa').fill('Rozciąganie')
  await page.getByLabel('Wersja minimum').fill('Trzy skłony')
  await page.getByLabel('Przypomnij o').fill('18:30')
  await page.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.getByRole('button', { name: 'Dziś jest ciężko' }).click()
  await expect(page.getByText('Dziś liczą się wersje minimum')).toBeVisible()
  await expect(page.getByText('Minimum: Trzy skłony')).toBeVisible()

  await page.getByRole('button', { name: 'Zalicz: Rozciąganie' }).click()
  await expect(page.getByText('2 z 2')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-hard-day.png', fullPage: true })

  // The history shows it as the minimal version, and it counts in full.
  await page.getByRole('button', { name: 'Więcej opcji: Rozciąganie' }).click()
  await page.getByRole('menuitem', { name: 'Szczegóły i historia' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Rozciąganie' })).toBeVisible()
  await expect(page.getByText('100%')).toBeVisible()
  // One day is "1 dzień", not "1 dni".
  await expect(page.getByText('dzień', { exact: true })).toBeVisible()
  await expect(page.locator('[title$=": wersja minimum"]')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/screens/habit-detail.png', fullPage: true })

  await page.goto('/')
  await page.getByRole('button', { name: 'Zwykły dzień' }).click()
  await expect(page.getByText('Dziś liczą się wersje minimum')).toBeHidden()
})

test('a change made without a connection waits on the device and is sent when the connection returns', async ({ page, context }) => {
  await logIn(page)
  await expect(page.getByText('2 z 2')).toBeVisible()

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Cofnij: Rozciąganie' }).click()
  // Shown at once, and the app says it is still on the device only.
  await expect(page.getByText('1 z 2')).toBeVisible()
  await expect(page.getByText('1 zmiana czeka na połączenie')).toBeVisible()

  await context.setOffline(false)
  // The browser announces the connection; the app sends what was waiting.
  await expect(page.getByText('1 zmiana czeka na połączenie')).toBeHidden({ timeout: 15_000 })

  await page.reload()
  await expect(page.getByText('1 z 2')).toBeVisible()
})

test('a habit can be archived, restored and removed', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Nawyki' }).click()
  // Two habits: the line between them has room on both sides, not only at the edges of the card.
  const rows = page.getByRole('link', { name: /Codziennie/ })
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toHaveCSS('padding-top', '0px')
  await expect(rows.first()).toHaveCSS('padding-bottom', '12px')
  await expect(rows.last()).toHaveCSS('padding-top', '12px')
  await expect(rows.last()).toHaveCSS('padding-bottom', '0px')
  await page.screenshot({ path: 'test-results/screens/habits.png', fullPage: true })
  await page.getByRole('link', { name: /Rozciąganie/ }).click()

  await page.getByRole('button', { name: 'Archiwizuj' }).click()
  await expect(page.getByText('Ten nawyk jest w archiwum')).toBeVisible()
  await page.goto('/')
  await expect(page.getByText('Rozciąganie', { exact: true })).toBeHidden()

  await page.getByRole('link', { name: 'Nawyki' }).click()
  await page.getByRole('link', { name: 'Rozciąganie' }).click()
  await page.getByRole('button', { name: 'Przywróć' }).click()
  await expect(page.getByText('Ten nawyk jest w archiwum')).toBeHidden()
  // The hour to be reminded at came back with it.
  await expect(page.getByText('Codziennie · 18:30')).toBeVisible()

  await page.getByRole('button', { name: 'Usuń' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń' }).click()
  await expect(page).toHaveURL(/\/habits$/)
  await expect(page.getByRole('link', { name: /Rozciąganie/ })).toHaveCount(0)
})

// ---- habits kept by a rule --------------------------------------------------------------------

/** Chooses from a list that opens under its field. */
async function pick(page: Page, field: Locator, option: string) {
  await field.click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

/** One condition of a rule in the form. */
const condition = (page: Page, n: number) => page.getByRole('group', { name: `Warunek ${n}` })

interface SavedHabit {
  id: string
  name: string
  auto: unknown
  rule: unknown
}

/** A habit as the server keeps it. */
const savedHabit = async (page: Page, name: string) => ((await (await page.request.get('/api/v1/habits')).json()) as { items: SavedHabit[] }).items.find(habit => habit.name === name)

test('a habit kept by a rule is made in the form, says its rule in words and opens again with it', async ({ page }) => {
  const RULE = { weekly: false, all: [{ of: 'coding_minutes', from: 7, to: 11, least: 60 }, { of: 'unlocks', most: 40 }] }
  await logIn(page)
  await page.goto('/habits/new')
  await page.getByLabel('Nazwa').fill('Kodowanie rano')
  await page.getByRole('radio', { name: 'Automatycznie, według reguły' }).click()

  // The first condition: an hour of coding between seven and eleven.
  const first = condition(page, 1)
  await pick(page, first.getByLabel('Co liczyć'), 'Czas kodowania')
  await first.getByLabel('Ile', { exact: true }).fill('60')
  await pick(page, first.getByLabel('Kiedy'), 'W wybranych godzinach')
  await pick(page, first.getByLabel('Od godziny'), '7:00')
  await pick(page, first.getByLabel('Do godziny'), '11:00')

  // The second: the phone unlocked at most forty times. Of the phone the form asks "at most" by itself.
  await page.getByRole('button', { name: 'Dodaj warunek' }).click()
  const second = condition(page, 2)
  await pick(page, second.getByLabel('Co liczyć'), 'Odblokowania telefonu')
  await expect(second.getByRole('button', { name: 'najwyżej' })).toHaveAttribute('aria-pressed', 'true')

  // A number that is no number is said at its own field, and nothing is saved.
  await second.getByLabel('Ile', { exact: true }).fill('dużo')
  await page.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(second.getByText('Podaj liczbę.')).toBeVisible()
  await expect(page).toHaveURL(/\/habits\/new$/)
  await second.getByLabel('Ile', { exact: true }).fill('40')

  // The rule in words, as the form reads it.
  await expect(page.getByText('Kodowanie: co najmniej 1 h między 7:00 a 11:00')).toBeVisible()
  await expect(page.getByText('Odblokowania telefonu: najwyżej 40 razy dziennie')).toBeVisible()
  await expect(page.getByText('Nawyk zalicza się, gdy spełnione są wszystkie warunki.')).toBeVisible()
  // Staying under something is not a thing to be reminded of at an hour.
  await expect(page.getByLabel('Przypomnij o')).toHaveCount(0)
  // Neither the editor nor a phone has sent anything yet, and the look at the last days says what it needs.
  const tried = page.getByRole('region', { name: 'Ostatnie 28 dni według tej reguły' })
  await expect(tried.getByText('połączenie z WakaTime w Ustawieniach')).toBeVisible()
  await expect(tried.getByText('telefon z aplikacją na Androida, który przysyła czas przed ekranem')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/habit-rule-form.png', fullPage: true })

  await page.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page).toHaveURL(/\/$/)
  const saved = await savedHabit(page, 'Kodowanie rano')
  expect(saved?.rule).toEqual(RULE)
  // An app from before rules has no word for this rule, so to it the habit is ticked by hand.
  expect(saved?.auto).toBeNull()

  // The page of the habit says the rule in words.
  const row = page.getByRole('listitem').filter({ hasText: 'Kodowanie rano' })
  await row.getByRole('button', { name: 'Więcej opcji: Kodowanie rano' }).click()
  await page.getByRole('menuitem', { name: 'Szczegóły i historia' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Kodowanie rano' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Jak się zalicza' })).toBeVisible()
  await expect(page.getByText('Kodowanie: co najmniej 1 h między 7:00 a 11:00')).toBeVisible()
  await expect(page.getByText('Odblokowania telefonu: najwyżej 40 razy dziennie')).toBeVisible()
  await expect(page.getByText('„Najwyżej” rozstrzyga się dopiero po czasie, którego dotyczy. Wcześniej widać samą liczbę.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/habit-rule.png', fullPage: true })

  // The form opens again with the same rule, and saved untouched it sends the same rule back.
  await page.getByRole('button', { name: 'Zmień' }).click()
  await expect(page.getByRole('radio', { name: 'Automatycznie, według reguły' })).toBeChecked()
  await expect(first.getByLabel('Co liczyć')).toContainText('Czas kodowania')
  await expect(first.getByRole('button', { name: 'co najmniej' })).toHaveAttribute('aria-pressed', 'true')
  await expect(first.getByLabel('Ile', { exact: true })).toHaveValue('60')
  await expect(first.getByLabel('Kiedy')).toContainText('W wybranych godzinach')
  await expect(first.getByLabel('Od godziny')).toContainText('7:00')
  await expect(first.getByLabel('Do godziny')).toContainText('11:00')
  await expect(second.getByLabel('Co liczyć')).toContainText('Odblokowania telefonu')
  await expect(second.getByRole('button', { name: 'najwyżej' })).toHaveAttribute('aria-pressed', 'true')
  await expect(second.getByLabel('Ile', { exact: true })).toHaveValue('40')
  const again = confirmed(page, 'PUT', `/api/v1/habits/${saved!.id}`)
  await page.getByRole('button', { name: 'Zapisz' }).click()
  expect(((await again).request().postDataJSON() as SavedHabit).rule).toEqual(RULE)
  expect((await savedHabit(page, 'Kodowanie rano'))?.rule).toEqual(RULE)

  // A habit with a rule can still be ticked, and what is ticked by hand has the last word.
  await page.goto('/')
  const ticked = confirmed(page, 'PUT', `/api/v1/habits/${saved!.id}/logs/`)
  await row.getByRole('button', { name: 'Zalicz: Kodowanie rano' }).click()
  await expect(row.getByRole('button', { name: 'Cofnij: Kodowanie rano' })).toHaveAttribute('aria-pressed', 'true')
  await ticked

  expect((await page.request.delete(`/api/v1/habits/${saved!.id}`)).ok()).toBe(true)
})

test('a habit from before rules, kept by a workout, opens with that as its rule and saves as it did', async ({ page }) => {
  await logIn(page)
  // What an app from before rules sends: how the habit is kept by itself, and no rule.
  const id = crypto.randomUUID()
  const old = { name: 'Siłownia', kind: 'boolean', area: 'strength', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, time: null, auto: { type: 'workout' }, effectiveFrom: personDay() }
  expect((await page.request.put(`/api/v1/habits/${id}`, { data: old })).ok()).toBe(true)

  await page.goto(`/habits/${id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Siłownia' })).toBeVisible()
  await expect(page.getByText('1 trening dziennie')).toBeVisible()

  await page.getByRole('button', { name: 'Zmień' }).click()
  await expect(page.getByRole('radio', { name: 'Automatycznie, według reguły' })).toBeChecked()
  const only = condition(page, 1)
  await expect(only.getByLabel('Co liczyć')).toContainText('Skończone treningi')
  await expect(only.getByLabel('Ile', { exact: true })).toHaveValue('1')

  // Saved untouched, it says the same thing both ways: to an app from before rules, and as a rule.
  const again = confirmed(page, 'PUT', `/api/v1/habits/${id}`)
  await page.getByRole('button', { name: 'Zapisz' }).click()
  const sent = (await again).request().postDataJSON() as SavedHabit
  expect(sent.auto).toEqual({ type: 'workout' })
  expect(sent.rule).toEqual({ weekly: false, all: [{ of: 'workouts', least: 1 }] })
  expect((await savedHabit(page, 'Siłownia'))?.auto).toEqual({ type: 'workout' })

  expect((await page.request.delete(`/api/v1/habits/${id}`)).ok()).toBe(true)
})
