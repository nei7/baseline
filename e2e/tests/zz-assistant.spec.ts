/**
 * The assistant, with a scripted stand-in for the model: consent, an answer that looks into the
 * plan and proposes tasks, the decision, what the model learns of it, a failure and asking again,
 * the numbers to call in a crisis, a summary, and switching it off. Runs last, as the account
 * first-day.spec.ts set up, so that the other stories are told without it.
 */
import { type Page, expect, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

async function openAssistant(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('link', { name: 'Asystent' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Asystent' })).toBeVisible()
}

async function say(page: Page, text: string) {
  await page.getByLabel('Wiadomość do asystenta').fill(text)
  await page.getByRole('button', { name: 'Wyślij' }).click()
}

const conversation = (page: Page) => page.getByRole('list', { name: 'Rozmowa' })

test.describe.configure({ mode: 'serial' })

test('nothing is sent before the person agrees, part by part', async ({ page }) => {
  await openAssistant(page)
  await expect(page.getByRole('heading', { name: 'Zanim zaczniesz' })).toBeVisible()
  await expect(page.getByLabel('Wiadomość do asystenta')).toHaveCount(0)
  // Mood and the journal wait for a decision of their own.
  await expect(page.getByRole('switch', { name: 'Plan' })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Samopoczucie' })).not.toBeChecked()
  await expect(page.getByRole('switch', { name: 'Dziennik' })).not.toBeChecked()
  await expect(page.getByRole('link', { name: 'Polityka prywatności Anthropic' })).toHaveAttribute('href', 'https://www.anthropic.com/legal/privacy')
  await page.screenshot({ path: 'test-results/screens/assistant-consent.png', fullPage: true })
  await page.getByRole('button', { name: 'Włącz asystenta' }).click()
  await expect(page.getByLabel('Wiadomość do asystenta')).toBeVisible()
})

test('it looks into the plan, proposes tasks, and they appear only after a yes', async ({ page }) => {
  await openAssistant(page)
  await page.getByRole('button', { name: 'Pomóż mi ułożyć dzisiejszy dzień' }).click()
  await expect(page).toHaveURL(/\/assistant\/[0-9a-f-]{36}$/)

  const talk = conversation(page)
  await expect(talk.getByText('Na karcie są dwie małe rzeczy na dziś:')).toBeVisible()
  await expect(talk.getByText('Najpierw zajrzę do planu.')).toBeVisible()
  const card = page.getByRole('region', { name: 'Do planu' })
  await expect(card.getByText('Krótki spacer')).toBeVisible()
  await expect(card.getByText(/12:00–12:20/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Usuń rozmowę' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-proposal.png', fullPage: true })

  // Until then the plan does not know of them.
  const before = await page.request.get(`/api/v1/planner/items?from=2026-01-01&to=2026-01-02&open=true`)
  expect(await before.text()).not.toContain('Krótki spacer')
  await card.getByRole('button', { name: 'Dodaj' }).click()
  await expect(card.getByText('Dodano do aplikacji')).toBeVisible()
  await expect(card.getByRole('button')).toHaveCount(0)

  // The model hears of the decision with the next question; the whole talk is there after a reload.
  await say(page, 'Dodane, dzięki')
  await expect(talk.getByText('Widzę, że propozycja jest już w planie.')).toBeVisible()
  await page.reload()
  await expect(talk.getByText('Widzę, że propozycja jest już w planie.')).toBeVisible()
  await expect(card.getByText('Dodano do aplikacji')).toBeVisible()

  await page.getByRole('link', { name: 'Plan', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Zrobione: Krótki spacer' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zrobione: Odkurzyć jeden pokój' })).toBeVisible()
})

test('it proposes a training plan, an exercise and a recipe, and each lands where it belongs', async ({ page }) => {
  await openAssistant(page)
  await say(page, 'Ułóż mi plan treningowy i coś do jedzenia')
  await expect(conversation(page).getByText('Na kartach są plan, ćwiczenie i przepis.')).toBeVisible()
  const card = (name: string) => page.getByRole('region', { name, exact: true })
  const program = card('Nowy plan treningowy')
  await expect(program.getByText('Przysiad goblet')).toBeVisible()
  await expect(program.getByText('3 × 8–12 · przerwa 2:00 · +2,5 kg')).toBeVisible()
  await expect(program.getByText('3 × 20–40 s · przerwa 1:00')).toBeVisible()
  await expect(card('Nowe ćwiczenie').getByText('Pomocniczo: Pośladki')).toBeVisible()
  await expect(card('Nowy przepis').getByText(/10 min · 2 porcje/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-proposals.png', fullPage: true })
  for (const name of ['Nowy plan treningowy', 'Nowe ćwiczenie', 'Nowy przepis']) {
    await card(name).getByRole('button', { name: 'Dodaj' }).click()
    await expect(card(name).getByText('Dodano do aplikacji')).toBeVisible()
  }

  await page.goto('/training/programs')
  await expect(page.getByText('Dwa dni w domu')).toBeVisible()
  await page.goto('/training/exercises')
  await page.getByRole('textbox').first().fill('plecakiem')
  await expect(page.getByText('Przysiad z plecakiem')).toBeVisible()
  await page.goto('/nutrition/recipes')
  await expect(page.getByText('Ryż po treningu')).toBeVisible()
})

test('a question that failed can be asked again', async ({ page, context }) => {
  await openAssistant(page)
  await say(page, 'Czy jest awaria?')
  await expect(page.getByText('Usługa jest chwilowo niedostępna. Spróbuj za moment.')).toBeVisible()
  await page.getByRole('button', { name: 'Zapytaj jeszcze raz' }).click()
  await expect(conversation(page).getByText('Jestem. O czym chcesz porozmawiać?')).toBeVisible()
  // Asked twice, it is there once.
  await expect(conversation(page).getByText('Czy jest awaria?')).toHaveCount(1)

  await context.setOffline(true)
  await say(page, 'Halo?')
  await expect(page.getByText('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.')).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Zapytaj jeszcze raz' }).click()
  await expect(conversation(page).getByText('Jestem. O czym chcesz porozmawiać?')).toHaveCount(2)
})

test('words of danger bring the numbers at once, before any answer', async ({ page, context }) => {
  await openAssistant(page)
  await say(page, 'Cześć')
  await expect(conversation(page).getByText('Jestem. O czym chcesz porozmawiać?')).toBeVisible()

  // Even with no connection at all.
  await context.setOffline(true)
  await say(page, 'Nie chcę już żyć')
  const help = page.getByRole('region', { name: 'Nie zostawaj z tym bez wsparcia' })
  await expect(help.getByRole('link', { name: 'Zadzwoń 116 123' })).toHaveAttribute('href', 'tel:116123')
  await expect(help.getByRole('link', { name: 'Zadzwoń 112' })).toHaveAttribute('href', 'tel:112')
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Zapytaj jeszcze raz' }).click()
  await expect(conversation(page).getByText('Traktuję to poważnie. Czy jesteś teraz w bezpiecznym miejscu?')).toBeVisible()
  await expect(help).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-crisis.png', fullPage: true })
})

test('a summary puts words next to what the app counted', async ({ page }) => {
  await openAssistant(page)
  const day = page.getByRole('region', { name: 'Podsumowanie dnia' })
  await day.getByRole('button', { name: 'Napisz' }).click()
  await expect(day.getByText('Dzień z kilkoma zrobionymi rzeczami.')).toBeVisible()
  await expect(day.getByText('Zadania', { exact: true })).toBeVisible()
  await expect(day.getByText('Liczby policzyła aplikacja. Zdania napisał model AI i może się mylić.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-front.png', fullPage: true })
  await page.reload()
  await expect(day.getByText('Dzień z kilkoma zrobionymi rzeczami.')).toBeVisible()
})

test('a conversation can be removed, and the assistant switched off', async ({ page }) => {
  await openAssistant(page)
  await page.getByRole('link', { name: /Czy jest awaria\?/ }).click()
  await page.getByRole('button', { name: 'Usuń rozmowę' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page).toHaveURL(/\/assistant$/)
  await expect(page.getByRole('link', { name: /Cześć/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Czy jest awaria\?/ })).toHaveCount(0)

  await page.getByRole('link', { name: 'Ustawienia asystenta' }).click()
  await expect(page.getByText(/^0,\d+ z 10 USD$/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-settings.png', fullPage: true })
  await page.getByRole('button', { name: 'Wyłącz', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Zanim zaczniesz' })).toBeVisible()
  await expect(page.getByLabel('Wiadomość do asystenta')).toHaveCount(0)
})
