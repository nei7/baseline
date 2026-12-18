/**
 * Nights measured by straps and watches. The phone of the person reads and sends those of an app
 * (apps/mobile), and any other program sends them with a key; here both are done the same way, and
 * then looked at in the browser. Runs after first-day.spec.ts, as the person who was invited there:
 * nothing else of the suite belongs to her.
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

const nightOf = (date: string, measured: Record<string, number>) =>
  ({ date, startedAt: `${before(date, 1)}T21:40:00Z`, endedAt: `${date}T05:40:00Z`, ...measured })

/** The way the phone sends what it read. */
async function sendNights(page: Page, nights: ReturnType<typeof nightOf>[]) {
  const response = await page.request.put('/api/v1/nights', {
    data: { tracker: { id: 'wtf.openstrap.openstrap_edge', name: 'OpenStrap Edge' }, nights }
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
  await sendNights(page, [
    ...Array.from({ length: 12 }, (_, index) => nightOf(before(today, index + 1), { asleepMin: 400 + index * 5, hrvMs: 56 + index, restingHr: 54 })),
    nightOf(today, { asleepMin: 431, deepMin: 82, remMin: 97, lightMin: 252, hrvMs: 64.2, restingHr: 52, breathsPerMin: 14.1 })
  ])

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
  await expect(page.getByText('Zwykle 6 h 46 min – 7 h 30 min')).toBeVisible()
  await expect(page.getByText('Tętno spoczynkowe 52/min · HRV 64 ms')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-night.png', fullPage: true })

  await page.getByRole('link', { name: 'Zobacz sen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sen' })).toBeVisible()
  const night = page.locator('section', { has: page.locator('#night-title') })
  await expect(night.getByText('7 h 11 min')).toBeVisible()
  await expect(night.getByText(/ · OpenStrap Edge$/)).toBeVisible()
  await expect(page.getByText(/^Ostatnia synchronizacja dziś o \d\d:\d\d$/)).toBeVisible()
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

// `request` is not the browser: it has no session, so all it can do here is done with the key.
test('anything else sends its nights with a key, and the person says which tracker counts', async ({ page, request }) => {
  const today = await logIn(page)
  await page.goto('/settings')
  const card = page.getByRole('region', { name: 'Opaski i zegarki' })
  await expect(card.getByText('OpenStrap Edge')).toBeVisible()
  await expect(card.getByText(/^13 nocy · ostatnio dziś o \d\d:\d\d$/)).toBeVisible()
  // There is nothing to choose from yet.
  await expect(card.getByText('Główne', { exact: true })).toBeHidden()

  await card.getByRole('button', { name: 'Podłącz' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nazwa').fill('Zegarek')
  await dialog.getByRole('button', { name: 'Utwórz klucz' }).click()
  await expect(dialog.getByRole('heading', { name: 'Klucz: Zegarek' })).toBeVisible()
  const key = await dialog.getByLabel('Klucz', { exact: true }).inputValue()
  const address = await dialog.getByLabel('Adres').inputValue()
  const example = JSON.parse(await dialog.locator('pre').innerText()) as { nights: object[] }
  await page.screenshot({ path: 'test-results/screens/tracker-key.png' })
  await dialog.getByRole('button', { name: 'Zamknij' }).last().click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText('0 nocy · jeszcze nic nie przyszło')).toBeVisible()

  const send = (nights: object[], as = key) => request.put(address, { headers: { authorization: `Bearer ${as}` }, data: { nights } })
  expect((await request.put(address, { data: { nights: [] } })).status(), 'without the key').toBe(401)
  const sent = await send([nightOf(today, { asleepMin: 402, restingHr: 55 }), nightOf(before(today, 13), { asleepMin: 388 })])
  expect(await sent.json()).toEqual({ saved: 2, removed: 0 })
  expect((await request.get('/api/v1/nights?from=2026-01-01&to=2026-01-02', { headers: { authorization: `Bearer ${key}` } })).status(), 'the key reads nothing').toBe(401)

  // The night both of them measured is still that of the first one, until the person says otherwise.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
  await page.goto('/settings')
  await expect(card.getByText(/^2 noce · ostatnio dziś o/)).toBeVisible()
  await expect(card.getByText('Główne', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/trackers.png', fullPage: true })
  await card.getByRole('button', { name: 'Ustaw jako główne: Zegarek' }).click()
  await expect(card.getByRole('button', { name: 'Ustaw jako główne: OpenStrap Edge' })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 6 h 42 min' })).toBeVisible()

  // A new key, and the one before it is worth nothing.
  await page.goto('/settings')
  await card.getByRole('button', { name: 'Nowy klucz: Zegarek' }).click()
  await dialog.getByRole('button', { name: 'Utwórz nowy klucz' }).click()
  await expect(dialog.getByLabel('Klucz', { exact: true })).not.toHaveValue(key)
  const renewed = await dialog.getByLabel('Klucz', { exact: true }).inputValue()
  await page.keyboard.press('Escape')
  expect((await send([])).status()).toBe(401)
  // What the dialog shows as an example is what the server takes.
  expect(await (await send(example.nights, renewed)).json()).toEqual({ saved: 1, removed: 0 })

  // Without the tracker its nights are gone, and the other one counts again.
  await card.getByRole('button', { name: 'Usuń: Zegarek' }).click()
  await dialog.getByRole('button', { name: 'Usuń' }).click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText('Zegarek')).toBeHidden()
  expect((await send([], renewed)).status()).toBe(401)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
})
