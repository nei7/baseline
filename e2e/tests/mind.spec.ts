/**
 * The journal, with and without a connection. Runs after habits.spec.ts, as the account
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

test.describe.configure({ mode: 'serial' })

test('a journal entry answers the questions of its kind and shows up in the list', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Głowa' })).toBeVisible()
  await expect(page.getByText('Nie ma jeszcze wpisów.')).toBeVisible()

  await page.getByRole('link', { name: 'Trzy dobre rzeczy' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Trzy dobre rzeczy' })).toBeVisible()

  // Nothing written is not an entry.
  await page.getByRole('button', { name: 'Zapisz wpis' }).click()
  await expect(page.getByText('Napisz choć jedno zdanie.')).toBeVisible()

  await page.getByLabel('Pierwsza dobra rzecz i dlaczego się wydarzyła').fill('Spacer po obiedzie, bo wyszło słońce')
  await page.getByLabel('Druga').fill('Telefon do siostry')
  await page.screenshot({ path: 'test-results/screens/journal-entry.png', fullPage: true })
  await page.getByRole('button', { name: 'Zapisz wpis' }).click()

  await expect(page).toHaveURL(/\/mind$/)
  await expect(page.getByText('Wpis zapisany.', { exact: true })).toBeVisible()
  const entry = page.getByRole('link', { name: /Trzy dobre rzeczy.*Spacer po obiedzie/ })
  await expect(entry).toBeVisible()

  // The entry can be opened and changed; the third answer was left empty and stays so.
  await entry.click()
  await expect(page.getByLabel('Pierwsza dobra rzecz i dlaczego się wydarzyła')).toHaveValue('Spacer po obiedzie, bo wyszło słońce')
  await expect(page.getByLabel('Trzecia')).toHaveValue('')
  await page.getByLabel('Trzecia').fill('Ciepła herbata')
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click()
  await expect(page).toHaveURL(/\/mind$/)

  await page.reload()
  await page.getByRole('link', { name: /Trzy dobre rzeczy.*Spacer po obiedzie/ }).click()
  await expect(page.getByLabel('Trzecia')).toHaveValue('Ciepła herbata')
})

test('an entry written without a connection waits on the device and is sent later', async ({ page, context }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await page.getByRole('link', { name: 'Wpis swobodny' }).click()

  await context.setOffline(true)
  await page.getByLabel('Treść').fill('Piszę w pociągu, bez zasięgu.')
  await page.getByRole('button', { name: 'Zapisz wpis' }).click()
  await expect(page.getByText('Wpis zapisany na urządzeniu. Wyśle się, gdy wróci połączenie.', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /Wpis swobodny.*Piszę w pociągu/ })).toBeVisible()
  await expect(page.getByText(/czeka na połączenie/).first()).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText(/czeka na połączenie/)).toBeHidden({ timeout: 15_000 })
  await page.reload()
  await expect(page.getByRole('link', { name: /Wpis swobodny.*Piszę w pociągu/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/mind.png', fullPage: true })
})
