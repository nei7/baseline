/**
 * The `test` every spec of this suite uses. It adds two rules to all of them.
 *
 * The app talks to its own address and to nobody else. A request to any other host would tell a
 * third party when the app is opened, and would be missing without a connection. Fonts, icons,
 * scripts and data all have to come from the app itself.
 *
 * And no screen does anything its own security policy forbids: the browser would leave that part
 * out without a word to the person.
 */
import { type Page, test as base, expect } from '@playwright/test'

export const test = base.extend<{ breaksPolicyOnPurpose: boolean, ownAddressOnly: void }>({
  breaksPolicyOnPurpose: [false, { option: true }],
  ownAddressOnly: [
    async ({ context, baseURL, breaksPolicyOnPurpose }, use) => {
      const own = new URL(baseURL ?? '').origin
      const foreign = new Set<string>()
      const refused = new Set<string>()
      // On the context, so requests made by the service worker are seen too.
      context.on('request', (request) => {
        const url = new URL(request.url())
        if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== own) foreign.add(`${url.origin}${url.pathname}`)
      })
      context.on('console', (message) => {
        if (message.type() === 'error' && message.text().includes('Content Security Policy')) refused.add(message.text())
      })
      await use()
      expect([...foreign], 'requests that left the app\'s own address').toEqual([])
      if (!breaksPolicyOnPurpose) expect([...refused], 'what the security policy of the app refused').toEqual([])
    },
    { auto: true }
  ]
})

/**
 * The server's answer to one change. Start waiting before the click that makes the change and
 * await it before a reload: a change is on the screen at once, a moment before it is stored, and a
 * reload in that moment would lose it. No person is that quick, but a test is.
 */
export const confirmed = (page: Page, method: 'PUT' | 'DELETE', path: string, body = '') =>
  page.waitForResponse(response => response.ok()
    && response.request().method() === method
    && response.url().includes(path)
    && (response.request().postData() ?? '').includes(body))

/** The hour the person's day begins, as the first day leaves it: before it, it is still yesterday. */
const DAY_STARTS = 3

/** A day of the person in Warsaw, some days from now. */
export const personDay = (from = 0) => new Date(Date.now() - DAY_STARTS * 3_600_000 + from * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })

export { expect }
export type { Locator, Page } from '@playwright/test'
