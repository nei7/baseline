/**
 * Progress: the challenges of the week, a goal with its forecast and the weight the app will not
 * count down to, the year and achievements, and reminders switched on for this browser. Runs
 * after training.spec.ts, as the account first-day.spec.ts set up, when there is something to show.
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

test.describe.configure({ mode: 'serial' })

test('the progress screen shows the week, the year and what was reached', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Zobacz postępy' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Postępy' })).toBeVisible()

  const week = page.getByRole('region', { name: 'Wyzwania tego tygodnia' })
  await expect(week.getByRole('meter')).toHaveCount(3)

  const reached = page.getByRole('region', { name: 'Osiągnięcia' })
  await expect(reached.getByText(/^1 trening · /)).toBeVisible()
  await expect(reached.getByText(/^1 zadanie · /)).toBeVisible()

  const year = page.getByRole('region', { name: 'Ostatni rok' })
  await expect(year.getByRole('img', { name: /^Mapa ostatniego roku: \d+ (dzień|dni) z punktami$/ })).toBeVisible()
  await expect(year.getByText('Dotknij dnia, żeby zobaczyć punkty.')).toBeVisible()
  // The same numbers are there without the map.
  await year.getByText('To samo w liczbach').click()
  await expect(year.getByRole('columnheader', { name: 'Dni z punktami' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/progress.png', fullPage: true })
})

test('a goal measures the way from today, and stops short of an unhealthy weight', async ({ page }) => {
  await logIn(page)
  await page.goto('/progress')
  const goals = page.getByRole('region', { name: 'Cele', exact: true })
  await expect(goals.getByText(/^Ustaw cel wagi albo ciężaru/)).toBeVisible()

  await goals.getByRole('button', { name: 'Nowy cel' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog.getByText('Podaj liczbę kilogramów.')).toBeVisible()
  // 181,5 cm: below 61 kg the WHO speaks of underweight.
  await dialog.getByLabel('Cel (kg)').fill('55')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog.getByText('Ta waga jest poniżej granicy niedowagi według WHO dla Twojego wzrostu. Taki cel ustal z lekarzem.')).toBeVisible()
  await dialog.getByLabel('Cel (kg)').fill('75,5')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(goals.getByRole('meter', { name: 'Masa ciała' })).toHaveAttribute('aria-valuenow', '0')
  await expect(goals.getByText(/kg, cel 75,5 kg/)).toBeVisible()

  // A lift is chosen from the same list as in training.
  await goals.getByRole('button', { name: 'Nowy cel' }).click()
  await dialog.getByRole('radio', { name: 'Ćwiczenie' }).click()
  await dialog.getByLabel('Cel (kg)').fill('150')
  await dialog.getByRole('button', { name: 'Wybierz ćwiczenie' }).click()
  const picker = page.getByRole('dialog').last()
  await picker.getByRole('textbox').first().fill('przysiad ze sztanga na plecach')
  await picker.getByRole('button', { name: /^Przysiad ze sztangą na plecach/ }).first().click()
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(goals.getByText('Przysiad ze sztangą na plecach')).toBeVisible()
  await expect(goals.getByRole('listitem')).toHaveCount(2)
  await page.screenshot({ path: 'test-results/screens/progress-goals.png', fullPage: true })

  await goals.getByRole('button', { name: 'Zmień cel: Masa ciała' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń cel' }).click()
  await expect(goals.getByRole('listitem')).toHaveCount(1)
})

test('reminders are off until asked for, and this browser joins with one tap', async ({ page, context }) => {
  // There is no push service behind the browser of the tests: it hands out an address of one.
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    let current: PushSubscription | null = null
    PushManager.prototype.getSubscription = async () => current
    PushManager.prototype.subscribe = async () => {
      const endpoint = 'https://fcm.googleapis.com/fcm/send/stand-in'
      current = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'key', auth: 'auth' } }), unsubscribe: async () => (current = null) === null } as unknown as PushSubscription
      return current
    }
  })
  await logIn(page)
  await page.getByRole('link', { name: 'Ustawienia' }).click()
  const card = page.getByRole('region', { name: 'Przypomnienia' })
  await expect(card.getByRole('switch', { name: 'Check-in' })).not.toBeChecked()
  await card.getByRole('switch', { name: 'Check-in' }).click()
  await expect(card.getByLabel('Godzina: Check-in')).toHaveValue('20:30')
  await card.getByLabel('Godzina: Check-in').fill('21:15')
  await card.getByLabel('Godzina: Check-in').blur()

  await card.getByRole('button', { name: 'Włącz tutaj' }).click()
  await expect(card.getByText('To urządzenie dostaje powiadomienia.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/reminders.png', fullPage: true })

  // The same reminders by e-mail. The server of the tests hands the letter to nobody.
  await expect(card.getByText(OWNER.email)).toBeVisible()
  await card.getByRole('switch', { name: 'Na maila' }).click()
  await card.getByRole('button', { name: 'Wyślij próbny mail' }).click()
  await expect(page.getByText('Mail wysłany', { exact: true })).toBeVisible()

  await card.getByRole('button', { name: 'Wyłącz tutaj' }).click()
  await expect(card.getByText('To urządzenie nie dostaje jeszcze powiadomień.')).toBeVisible()
  await page.reload()
  await expect(card.getByLabel('Godzina: Check-in')).toHaveValue('21:15')
  await expect(card.getByRole('switch', { name: 'Na maila' })).toBeChecked()
})

test('the service worker knows how to show a notification', async ({ page }) => {
  const worker = await (await page.request.get('/sw.js')).text()
  expect(worker.startsWith("importScripts('/push-sw.js')")).toBe(true)
  expect((await page.request.get('/push-sw.js')).status()).toBe(200)
})
