/**
 * The path every person takes once: logging in, onboarding, the first screen, inviting somebody,
 * and that somebody registering. Runs against the built app served by the API on one port, with
 * one account that scripts/e2e-server.ts creates.
 */
import { type Page, confirmed, expect, test } from './fixtures'

const OWNER = { name: 'Ala', email: 'ala@example.test', password: 'correct horse battery staple' }
const GUEST = { name: 'Ola', email: 'ola@example.test', password: 'another long password' }

async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
}

test.describe.configure({ mode: 'serial' })

/** Handed from the test that creates the invitation to the one that uses it. */
let inviteLink = ''

test('nobody gets in without logging in, and a wrong password says so', async ({ page }) => {
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/login\?redirect=/)

  await logIn(page, OWNER.email, 'not the password')
  await expect(page.getByText('Nieprawidłowy e-mail lub hasło.')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('the first person logs in, finishes onboarding and sees their day', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
  await logIn(page, OWNER.email, OWNER.password)

  // No profile yet: onboarding comes first, with the name from the account filled in.
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByLabel('Imię')).toHaveValue(OWNER.name)
  await page.getByLabel('Wzrost').fill('181,5')
  await page.getByRole('button', { name: 'Zaczynamy' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(OWNER.name)
  // The first points come from finishing onboarding.
  await expect(page.getByText('20 XP łącznie')).toBeVisible()
  await expect(page.getByText('80 XP do poziomu 2')).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Organizacja' })).toHaveAttribute('aria-valuenow', '20')
  await page.screenshot({ path: 'test-results/screens/today.png', fullPage: true })

  // Onboarding is done; going back there leads home.
  await page.goto('/onboarding')
  await expect(page).toHaveURL(/\/$/)
})

test('the profile can be changed in settings and the change stays', async ({ page }) => {
  await page.goto('/login')
  await logIn(page, OWNER.email, OWNER.password)
  await page.getByRole('link', { name: 'Ustawienia' }).click()
  await expect(page).toHaveURL(/\/settings$/)

  // What was typed with a comma in onboarding came back as the same number.
  await expect(page.getByLabel('Wzrost')).toHaveValue('181,5')

  await page.getByLabel('Imię').fill('Alicja')
  // The highest pulse is a whole number a heart can reach: anything else stays in the form.
  const hint = page.getByText(/^Z niego i z tętna spoczynkowego liczymy obciążenie\./)
  await page.getByLabel('Najwyższe tętno').fill('250')
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByLabel('Najwyższe tętno')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Wpisz liczbę całkowitą od 100 do 230.', { exact: true })).toBeVisible()
  await expect(hint).toBeHidden()
  await page.getByLabel('Najwyższe tętno').fill('172')
  // The hint comes back in place of the error, and moves the button.
  await expect(hint).toBeVisible()
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Zapisano profil.', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/settings.png', fullPage: true })

  await page.reload()
  await expect(page.getByLabel('Imię')).toHaveValue('Alicja')
  await expect(page.getByLabel('Najwyższe tętno')).toHaveValue('172')

  // Emptied, it is sent as nothing and not left out, so the server forgets it.
  await page.getByLabel('Najwyższe tętno').fill('')
  const cleared = confirmed(page, 'PUT', '/api/v1/me/profile', '"maxHeartRate":null')
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await cleared
  await page.reload()
  await expect(page.getByLabel('Imię')).toHaveValue('Alicja')
  await expect(page.getByLabel('Najwyższe tętno')).toHaveValue('')
})

test('an invitation is created and its link is shown once', async ({ page }) => {
  await page.goto('/login')
  await logIn(page, OWNER.email, OWNER.password)
  await page.getByRole('link', { name: 'Ustawienia' }).click()

  await page.getByRole('button', { name: 'Nowe zaproszenie' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Notatka dla siebie').fill('dla Oli')
  await dialog.getByRole('button', { name: 'Utwórz link' }).click()

  await expect(dialog.getByText('Link gotowy')).toBeVisible()
  inviteLink = await dialog.getByRole('textbox').inputValue()
  expect(inviteLink).toMatch(/\/register\?invite=[A-Za-z0-9_-]{43}$/)
  // The dialog also has a close cross with the same accessible name; this is the button with the word on it.
  await dialog.locator('button').filter({ hasText: 'Zamknij' }).click()

  await expect(page.getByText('dla Oli')).toBeVisible()
  await expect(page.getByText('Czeka')).toBeVisible()
})

test('the invited person registers with the link, and the link then stops working', async ({ page, browser }) => {
  expect(inviteLink).not.toBe('')
  await page.goto(inviteLink)
  await expect(page.getByRole('heading', { name: 'Załóż konto' })).toBeVisible()

  await page.getByLabel('Imię').fill(GUEST.name)
  await page.getByLabel('E-mail').fill(GUEST.email)
  await page.getByLabel('Hasło').fill(GUEST.password)
  await page.getByRole('button', { name: 'Załóż konto' }).click()

  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByRole('button', { name: 'Zaczynamy' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(GUEST.name)

  // Somebody else with the same link, in a browser that knows nothing.
  const stranger = await browser.newContext()
  const second = await stranger.newPage()
  await second.goto(inviteLink)
  await expect(second.getByRole('heading', { name: 'To zaproszenie nie działa' })).toBeVisible()
  await stranger.close()
})

test('without an invitation the registration page explains why it is closed', async ({ page }) => {
  await page.goto('/register')
  await expect(page.getByRole('heading', { name: 'Potrzebujesz zaproszenia' })).toBeVisible()
  await page.goto('/register?invite=not-a-real-invitation')
  await expect(page.getByRole('heading', { name: 'To zaproszenie nie działa' })).toBeVisible()
})

test('logging out ends the session', async ({ page }) => {
  await page.goto('/login')
  await logIn(page, OWNER.email, OWNER.password)
  await page.getByRole('link', { name: 'Ustawienia' }).click()
  await page.getByRole('button', { name: 'Wyloguj się' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
})

test('the app opens without a connection once somebody was logged in', async ({ page, context }) => {
  await page.goto('/login')
  await logIn(page, OWNER.email, OWNER.password)
  await expect(page.getByText('20 XP łącznie')).toBeVisible()
  // The service worker finishes installing after the first load and then holds the app shell.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect(page.getByText('20 XP łącznie')).toBeVisible()

  // A new page load with nobody to answer it: the app comes from the device, and so does the day.
  await context.setOffline(true)
  await page.goto('/')
  await expect(page.getByText('Brak połączenia', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Alicja')
  await expect(page.getByText('20 XP łącznie')).toBeVisible()
  await context.setOffline(false)
})
