/**
 * The `test` every spec of this suite uses. It adds one rule to all of them: the app talks to its
 * own address and to nobody else. A request to any other host would tell a third party when the
 * app is opened, and would be missing without a connection. Fonts, icons, scripts and data all
 * have to come from the app itself.
 */
import { test as base, expect } from '@playwright/test'

export const test = base.extend<{ ownAddressOnly: void }>({
  ownAddressOnly: [
    async ({ context, baseURL }, use) => {
      const own = new URL(baseURL ?? '').origin
      const foreign = new Set<string>()
      // On the context, so requests made by the service worker are seen too.
      context.on('request', (request) => {
        const url = new URL(request.url())
        if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== own) foreign.add(`${url.origin}${url.pathname}`)
      })
      await use()
      expect([...foreign], 'requests that left the app\'s own address').toEqual([])
    },
    { auto: true }
  ]
})

export { expect }
export type { Page } from '@playwright/test'
