/**
 * A button under a notification, pressed in the worker of the app itself: the push comes in the
 * way the browser hands one over, and the tap does what it would do with the app in the
 * background. Runs after zz-assistant.spec.ts, as the account first-day.spec.ts set up, with a
 * habit of its own that it takes away again.
 *
 * The headless shell the other files run in refuses every notification, whatever it is granted, so
 * this file runs in the whole Chromium. That one would hand notifications on to the desktop of
 * the computer: it is started without a bus to reach the desktop by, and they stay inside it.
 */
import { type Page, expect, personDay, test } from './fixtures'

test.use({ channel: 'chromium', launchOptions: { env: { ...(process.env as Record<string, string>), DBUS_SESSION_BUS_ADDRESS: 'disabled:' } } })

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }
const NAME = 'Rozciąganie po pracy'

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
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

test('"Zrobione" under a notification ticks the habit, and the open app shows it', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['notifications'])
  await logIn(page)
  const id = await addHabit(page)
  await page.reload()
  await expect(page.getByRole('button', { name: `Zalicz: ${NAME}` })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))

  // The push as the server writes it (payloadOf in apps/api/src/reminders/push.ts), handed to the worker by the browser.
  const message = {
    title: 'Pora na nawyk',
    body: 'Odhacz go tutaj albo zajrzyj do aplikacji.',
    url: `/?habit=${id}`,
    tag: `habit:${id}`,
    actions: [{ action: 'done', title: 'Zrobione' }, { action: 'later', title: 'Za godzinę' }, { action: 'skip', title: 'Pomiń dziś' }],
    data: { kind: 'habit', date: personDay(), habitId: id }
  }
  const devtools = await context.newCDPSession(page)
  const registered = new Promise<string>((resolve) => {
    devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const one = registrations.find(registration => !registration.isDeleted)
      if (one) resolve(one.registrationId)
    })
  })
  await devtools.send('ServiceWorker.enable')
  await devtools.send('ServiceWorker.deliverPushMessage', { origin: new URL(baseURL!).origin, registrationId: await registered, data: JSON.stringify(message) })

  const shown = () => page.evaluate(async () => {
    // The buttons of a notification are not among the types of a page.
    const all = (await (await navigator.serviceWorker.ready).getNotifications()) as (Notification & { actions: { title: string }[] })[]
    return all.map(({ title, body, tag, actions, data }) => ({ title, body, tag, actions: actions.map(button => button.title), data: data as unknown }))
  })
  // Chromium has room for two buttons.
  await expect.poll(shown).toEqual([{ title: message.title, body: message.body, tag: message.tag, actions: ['Zrobione', 'Za godzinę'], data: { url: message.url, about: message.data } }])

  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  // The request is the worker's own, with the session of the person: the page does not see it, the browser does.
  const ticked = context.waitForEvent('response', response => response.request().method() === 'PUT' && response.url().endsWith(`/api/v1/habits/${id}/logs/${message.data.date}`))
  await worker.evaluate(async () => {
    // The world of a worker is not among the types of this project: only what is used is named.
    const scope = globalThis as unknown as { registration: ServiceWorkerRegistration, NotificationEvent: new (type: string, init: object) => Event, dispatchEvent: (event: Event) => boolean }
    const [notification] = await scope.registration.getNotifications()
    // Nothing but a person can tap a notification. An event made here is not one the browser
    // waits for, which it says with an error; the worker does its work all the same.
    scope.dispatchEvent(new scope.NotificationEvent('notificationclick', { notification, action: 'done' }))
  })
  const response = await ticked
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toEqual({ status: 'done' })

  // The open screen was told, and read the day again. The notification is gone.
  await expect(page.getByRole('button', { name: `Cofnij: ${NAME}` })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(shown).toEqual([])
  await page.screenshot({ path: 'test-results/screens/habit-ticked-from-notification.png' })

  await removeHabit(page, id)
})
