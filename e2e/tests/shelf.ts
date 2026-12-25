/** What the tests of the products have in common: the account, the list with its cards, and the way to a product and back. */
import { type Locator, type Page, expect } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

export async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

/** The cards of the products page: all that are shown, or those that say something. */
export const cards = (page: Page, text?: string) => {
  const all = page.getByRole('region', { name: 'Produkty', exact: true }).getByRole('listitem')
  return text === undefined ? all : all.filter({ hasText: text })
}
/** How many there are in all, as the list says. */
export const total = (page: Page, count: string) => page.getByRole('status').filter({ hasText: new RegExp(`^\\s*${count}\\s*$`) })

/** What stands at the top of a page. */
export const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
/** The page of a product: all of its card but the buttons leads there, here the picture. */
export async function openCard(page: Page, card: Locator, name: string) {
  await card.click({ position: { x: 40, y: 40 } })
  await expect(title(page, name)).toBeVisible()
}
/** Back to all the products, by the link at the top of the page of one. */
export async function toProducts(page: Page) {
  await page.getByRole('link', { name: 'Produkty', exact: true }).click()
  await expect(title(page, 'Produkty')).toBeVisible()
}

/** The chains to choose from: the row on the page, and the window with all of them. */
export const chainRow = (page: Page) => page.getByRole('group', { name: 'Z których sklepów' })
export const chainWindow = (page: Page) => page.getByRole('dialog', { name: 'Z których sklepów' })
/** Ticks chains in the window. They stand in the row then. */
export async function chooseChains(page: Page, ...chains: string[]) {
  await chainRow(page).getByRole('button', { name: 'Inne sklepy' }).click()
  for (const chain of chains) await chainWindow(page).getByRole('checkbox', { name: chain }).check()
  await chainWindow(page).getByRole('button', { name: 'Gotowe' }).click()
  await expect(chainWindow(page)).toHaveCount(0)
  for (const chain of chains) await expect(chainRow(page).getByRole('button', { name: chain, exact: true })).toHaveAttribute('aria-pressed', 'true')
}

/** Nothing sticks out to the side of the screen. */
export const fitsTheScreen = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

/** What was looked at is written down on the device a moment later. */
export const written = (page: Page) => page.waitForTimeout(1_500)
/** The app opens without a connection from now on. */
export const installed = (page: Page) => page.evaluate(async () => {
  await navigator.serviceWorker.ready
})
