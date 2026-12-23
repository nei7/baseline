/**
 * What a notification leads to: reminders of habits, switched on with their warning, and the two
 * addresses on "Dziś" a notification opens. Runs after zz-assistant.spec.ts, as the account
 * first-day.spec.ts set up. A test that needs a habit brings it and takes it away again. The
 * buttons under a notification have a file of their own, zzy-notice-buttons.spec.ts.
 */
import { type Page, confirmed, expect, personDay, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }
const NAME = 'Rozciąganie po pracy'

async function fillLogin(page: Page) {
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
}

async function logIn(page: Page) {
  await page.goto('/login')
  await fillLogin(page)
  await expect(page).toHaveURL(/\/$/)
}

/** A habit with an hour, as the logged-in person. Answers with its id. */
async function addHabit(page: Page): Promise<string> {
  const id = crypto.randomUUID()
  const habit = { name: NAME, kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, time: '08:00', effectiveFrom: personDay() }
  expect((await page.request.put(`/api/v1/habits/${id}`, { data: habit })).ok()).toBe(true)
  return id
}

const removeHabit = async (page: Page, id: string) => expect((await page.request.delete(`/api/v1/habits/${id}`)).ok()).toBe(true)

/** The row of the habit on "Dziś". */
const rowOf = (page: Page) => page.getByRole('listitem').filter({ hasText: NAME })

test('habits are reminded of only when asked for, and named only after a warning', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Ustawienia' }).click()
  const card = page.getByRole('region', { name: 'Przypomnienia' })
  const habits = card.getByRole('switch', { name: 'Nawyki o swojej godzinie' })
  const names = card.getByRole('switch', { name: 'Pokazuj nazwy nawyków' })
  const warning = card.getByText('Nazwę nawyku widać wtedy także na zablokowanym ekranie. Przeczyta ją każdy, kto na niego spojrzy.')
  const change = (body: string) => confirmed(page, 'PUT', '/api/v1/reminders/habits', body)

  await expect(habits).not.toBeChecked()
  await expect(names).toHaveCount(0)
  // Where they come, and where they do not.
  await expect(card.getByText(/Tylko jako powiadomienia, na urządzeniach, które je dostają\. Nigdy na maila\.$/)).toBeVisible()
  await expect(card.getByText(/^Przyciski pod powiadomieniem działają w Chrome i Edge\./)).toBeVisible()

  let saved = change('"on":true')
  await habits.click()
  await saved
  // The warning is there before anybody agrees to names.
  await expect(names).not.toBeChecked()
  await expect(warning).toBeVisible()
  saved = change('"names":true')
  await names.click()
  await saved
  await page.screenshot({ path: 'test-results/screens/reminders-habits.png', fullPage: true })

  await page.reload()
  await expect(habits).toBeChecked()
  await expect(names).toBeChecked()
  await expect(warning).toBeVisible()

  // Names do not come back by themselves with the reminders.
  saved = change('"on":false')
  await habits.click()
  await saved
  await expect(names).toHaveCount(0)
  saved = change('"on":true')
  await habits.click()
  await saved
  await expect(names).not.toBeChecked()

  saved = change('"on":false')
  await habits.click()
  await saved
  await page.reload()
  await expect(habits).not.toBeChecked()
})

test('a reminder of the check-in opens the check-in, with the rest of its form', async ({ page }) => {
  await logIn(page)
  const day = personDay()
  // The form has more than the faces only once a mood is there.
  const today = (await (await page.request.get(`/api/v1/today?date=${day}`)).json()) as { checkin: object | null }
  if (!today.checkin) expect((await page.request.put(`/api/v1/checkins/${day}`, { data: { mood: 4, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null } })).ok()).toBe(true)

  await page.goto('/?checkin=1')
  await expect(page.getByRole('heading', { name: 'Dzisiejszy check-in' })).toBeInViewport()
  await expect(page.getByLabel('Sen ostatniej nocy')).toBeVisible()
  // The address is a plain one again: coming back does not open the form once more.
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('button', { name: 'Nie teraz' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Dzisiejszy check-in' })).toBeVisible()
  await expect(page.getByLabel('Sen ostatniej nocy')).toHaveCount(0)
})

test('a reminder of a habit leads to that habit, also by way of the login page', async ({ page }) => {
  await logIn(page)
  const id = await addHabit(page)
  await page.context().clearCookies()

  // Nobody is logged in: the address waits behind the login page.
  await page.goto(`/?habit=${id}`)
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await fillLogin(page)
  await expect(rowOf(page)).toHaveAttribute('aria-current', 'true')
  await expect(rowOf(page)).toBeInViewport()
  await expect(page).toHaveURL(/\/$/)
  await page.screenshot({ path: 'test-results/screens/habit-from-notification.png' })
  // Marked for a moment, not for good.
  await expect(rowOf(page)).not.toHaveAttribute('aria-current', 'true', { timeout: 10_000 })

  // A habit that is not there changes nothing.
  await page.goto(`/?habit=${crypto.randomUUID()}`)
  await expect(rowOf(page)).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('li[aria-current="true"]')).toHaveCount(0)

  await removeHabit(page, id)
})
