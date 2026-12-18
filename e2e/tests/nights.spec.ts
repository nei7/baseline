/**
 * Nights measured by a strap. The phone of the person reads and sends them (apps/mobile); here they
 * are sent the same way, and then looked at in the browser. Runs after first-day.spec.ts, as the
 * person who was invited there: nothing else of the suite belongs to her.
 */
import { type Page, confirmed, expect, test } from './fixtures'

const GUEST = { email: 'ola@example.test', password: 'another long password' }

/** Logs in and says which day the app takes for today. */
async function logIn(page: Page): Promise<string> {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(GUEST.email)
  await page.getByLabel('Hasło').fill(GUEST.password)
  const asked = page.waitForRequest(request => request.url().includes('/api/v1/today?'))
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
  return new URL((await asked).url()).searchParams.get('date')!
}

const before = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

async function sendNight(page: Page, date: string, measured: Record<string, number | null>) {
  const night = { asleepMin: 420, deepMin: null, remMin: null, lightMin: null, restingHr: null, hrvMs: null, breathsPerMin: null, ...measured }
  const response = await page.request.put(`/api/v1/nights/${date}`, {
    data: { startedAt: `${before(date, 1)}T21:40:00Z`, endedAt: `${date}T05:40:00Z`, source: 'wtf.openstrap.openstrap_edge', ...night }
  })
  expect(response.ok(), await response.text()).toBe(true)
}

test.describe.configure({ mode: 'serial' })

test('nights of a strap stand next to what is usual for the person', async ({ page }) => {
  const today = await logIn(page)
  await expect(page.getByRole('heading', { name: 'Nawyki na dziś' })).toBeVisible()
  await expect(page.getByText('Ostatnia noc')).toBeHidden()

  // Nobody has to wear a strap: without nights the page says where they would come from.
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await expect(page.getByText('Nosisz opaskę lub zegarek?')).toBeVisible()
  await page.getByRole('link', { name: 'Zobacz sen' }).click()
  await expect(page.getByRole('heading', { name: 'Nie ma tu jeszcze żadnej nocy' })).toBeVisible()

  // Twelve nights from 6 h 40 min to 7 h 35 min, and the one that has just ended.
  for (let days = 12; days >= 1; days--) await sendNight(page, before(today, days), { asleepMin: 395 + days * 5, hrvMs: 55 + days, restingHr: 54 })
  await sendNight(page, today, { asleepMin: 431, deepMin: 82, remMin: 97, lightMin: 252, hrvMs: 64.2, restingHr: 52, breathsPerMin: 14.1 })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
  await expect(page.getByText('Zwykle 6 h 46 min – 7 h 30 min')).toBeVisible()
  await expect(page.getByText('Tętno spoczynkowe 52/min · HRV 64 ms')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-night.png', fullPage: true })

  await page.getByRole('link', { name: 'Zobacz sen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sen' })).toBeVisible()
  const night = page.locator('section', { has: page.locator('#night-title') })
  await expect(night.getByText('7 h 11 min')).toBeVisible()
  await expect(night.getByText('Zwykle 57–66 ms')).toBeVisible()
  await expect(night.getByText('14,1/min')).toBeVisible()
  await expect(night.getByText('1 h 22 min')).toBeVisible()
  await expect(night.getByRole('button', { name: 'Następna noc' })).toBeDisabled()

  await page.getByRole('tab', { name: 'HRV' }).click()
  await expect(page.getByRole('img', { name: /Zmienność tętna/ })).toBeVisible()
  await page.getByText('Na ile ufać tym liczbom').click()
  await expect(page.getByRole('link', { name: /Miller D\.J\./ })).toHaveAttribute('href', 'https://doi.org/10.3390/s22166317')
  await page.screenshot({ path: 'test-results/screens/sleep.png', fullPage: true })

  // The night before had no stages, and eleven nights before it are enough to say what is usual.
  await night.getByRole('button', { name: 'Poprzednia noc' }).click()
  await expect(night.getByText('6 h 40 min', { exact: true })).toBeVisible()
  await expect(night.getByText('Fazy snu (szacunek)')).toBeHidden()
})

test('the check-in offers the measured sleep and saves it only when told to', async ({ page }) => {
  await logIn(page)
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()

  // One tap on a face is the mood and nothing more.
  const mood = confirmed(page, 'PUT', '/api/v1/checkins/', '"mood":4')
  await page.getByRole('radio', { name: 'Dobrze', exact: true }).click()
  expect((await mood).request().postDataJSON()).toMatchObject({ mood: 4, sleepHours: null })

  await expect(page.getByLabel('Sen ostatniej nocy')).toHaveValue('7,2')
  await expect(page.getByText('Tyle zmierzyła opaska. Możesz to poprawić.')).toBeVisible()
  const details = confirmed(page, 'PUT', '/api/v1/checkins/', '"sleepHours":7.2')
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await details
})
