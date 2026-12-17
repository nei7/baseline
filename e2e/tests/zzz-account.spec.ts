/**
 * One's own data: a copy as a file, a new password, and leaving for good. Uses an account of its
 * own, invited by the one first-day.spec.ts set up. Runs last.
 */
import { readFileSync } from 'node:fs'
import { type Page, expect, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }
const GUEST = { name: 'Ola', email: 'odchodzi@example.test', password: 'a password for a while', next: 'another password for a while' }

async function logIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
}

test('a person takes a copy of everything, changes the password and leaves', async ({ page, browser }) => {
  await logIn(page, OWNER.email, OWNER.password)
  await expect(page).toHaveURL(/\/$/)
  const invite = (await (await page.request.post('/api/v1/invites', { data: { id: crypto.randomUUID() } })).json()) as { url: string }

  const context = await browser.newContext()
  const guest = await context.newPage()
  await guest.goto(new URL(invite.url).pathname + new URL(invite.url).search)
  await guest.getByLabel('Imię').fill(GUEST.name)
  await guest.getByLabel('E-mail').fill(GUEST.email)
  await guest.getByLabel('Hasło').fill(GUEST.password)
  await guest.getByRole('button', { name: 'Załóż konto' }).click()
  await guest.getByRole('button', { name: 'Zaczynamy' }).click()
  await expect(guest).toHaveURL(/\/$/)

  await guest.getByRole('link', { name: 'Ustawienia' }).click()
  const card = guest.getByRole('region', { name: 'Twoje dane' })
  const [download] = await Promise.all([guest.waitForEvent('download'), card.getByRole('link', { name: 'Pobierz kopię' }).click()])
  expect(download.suggestedFilename()).toMatch(/^baseline-.*\.json$/)
  expect(JSON.parse(readFileSync(await download.path(), 'utf8'))).toMatchObject({ account: { email: GUEST.email }, tables: { user_profiles: [{ displayName: GUEST.name }] } })

  await card.getByRole('button', { name: 'Zmień hasło' }).click()
  const dialog = guest.getByRole('dialog')
  await dialog.getByLabel('Obecne hasło').fill('not it')
  await dialog.getByLabel('Nowe hasło').fill(GUEST.next)
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog.getByText('To hasło się nie zgadza.')).toBeVisible()
  await dialog.getByLabel('Obecne hasło').fill(GUEST.password)
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(guest.getByText('Hasło zmienione', { exact: true })).toBeVisible()

  await card.getByRole('button', { name: 'Usuń konto' }).click()
  await guest.screenshot({ path: 'test-results/screens/account-delete.png' })
  await dialog.getByLabel('Wpisz hasło, żeby potwierdzić').fill(GUEST.next)
  await dialog.getByRole('button', { name: 'Usuń na zawsze' }).click()
  await expect(guest).toHaveURL(/\/login/)
  await logIn(guest, GUEST.email, GUEST.next)
  await expect(guest.getByText('Nieprawidłowy e-mail lub hasło.')).toBeVisible()
  await context.close()
})

test.describe('the security policy', () => {
  test.use({ breaksPolicyOnPurpose: true })

  test('a page runs no script but its own', async ({ page }) => {
    const response = await page.goto('/login')
    const policy = response!.headers()['content-security-policy'] ?? ''
    expect(policy).toContain("default-src 'self'")
    const refused: string[] = []
    page.on('console', message => void (message.type() === 'error' && refused.push(message.text())))
    await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.planted = true'
      document.body.append(script)
    })
    expect(await page.evaluate(() => (window as { planted?: boolean }).planted)).toBeUndefined()
    expect(refused.join()).toContain('Content Security Policy')
  })
})
