/**
 * The journal, the questionnaires and the safety plan. Runs after habits.spec.ts, as the account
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

/** Answers a questionnaire: one answer per item, by the words of the answer. */
async function answer(page: Page, answers: string[]) {
  for (const [index, label] of answers.entries()) {
    await page.getByRole('radiogroup').nth(index).getByRole('radio', { name: label, exact: true }).click()
  }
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
})

test('the PHQ-9 keeps its official wording, says what the score means, and shows where to get help', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await page.getByRole('link', { name: /PHQ-9 · objawy depresji/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'PHQ-9 · objawy depresji' })).toBeVisible()

  // Never filled in: the form is there at once, with the wording of the official Polish version.
  await expect(page.getByText('Jak często w ciągu ostatnich 2 tygodni dokuczały Panu/Pani następujące problemy?')).toBeVisible()
  await expect(page.getByText('1. Niewielkie zainteresowanie lub odczuwanie przyjemności z wykonywania czynności')).toBeVisible()
  await expect(page.getByText('9. Myśli, że lepiej byłoby umrzeć, albo chęć zrobienia sobie jakiejś krzywdy')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pokaż wynik' })).toBeDisabled()

  // 2 + 2 + 1 + 1 + 1 + 1 + 1 + 0 + 1 = 10, with the ninth question answered "several days".
  await answer(page, ['Więcej niż połowę dni', 'Więcej niż połowę dni', 'Kilka dni', 'Kilka dni', 'Kilka dni', 'Kilka dni', 'Kilka dni', 'Wcale nie dokuczały', 'Kilka dni'])
  await expect(page.getByText('Odpowiedzi: 9 z 9')).toBeVisible()
  await page.getByRole('radiogroup').nth(9).getByRole('radio', { name: 'Trochę utrudniły' }).click()
  await page.screenshot({ path: 'test-results/screens/questionnaire-form.png', fullPage: true })
  await page.getByRole('button', { name: 'Pokaż wynik' }).click()

  // The score, its band, and what to make of it. Not a diagnosis, and it says so.
  await expect(page.getByText('z 27')).toBeVisible()
  await expect(page.getByText('Nasilenie objawów: umiarkowane')).toBeVisible()
  await expect(page.getByText(/Przy wyniku 10 lub więcej autorzy kwestionariusza zalecają przyjrzeć się temu ze specjalistą/)).toBeVisible()
  await expect(page.getByText('Kwestionariusz mierzy nasilenie objawów. Diagnozę stawia lekarz po rozmowie.')).toBeVisible()

  // The ninth question was not "not at all": the help lines are on the screen, whatever the score.
  await expect(page.getByRole('heading', { name: 'Nie musisz zostawać z tym w pojedynkę' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zadzwoń 116 123' })).toHaveAttribute('href', 'tel:116123')
  await expect(page.getByRole('link', { name: 'Zadzwoń 112' })).toHaveAttribute('href', 'tel:112')
  await page.screenshot({ path: 'test-results/screens/questionnaire-result.png', fullPage: true })

  // Sources are named, and so is the limit of the translation.
  await expect(page.getByRole('link', { name: /Kroenke K\., Spitzer R\.L\., Williams J\.B\.W\. \(2001\)/ })).toHaveAttribute('href', 'https://doi.org/10.1046/j.1525-1497.2001.016009606.x')
  await expect(page.getByText(/większości tłumaczeń nie sprawdzano tak dokładnie jak wersji angielskiej/)).toBeVisible()

  // The result stays, and the overview knows it.
  await page.reload()
  await expect(page.getByText('Nasilenie objawów: umiarkowane')).toBeVisible()
  await page.getByRole('link', { name: 'Głowa', exact: true }).first().click()
  await expect(page.getByText(/10 z 27 pkt/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/mind.png', fullPage: true })
})

test('the GAD-7 with calm answers shows the lowest band and no alarm', async ({ page }) => {
  await logIn(page)
  await page.goto('/mind/questionnaires/gad7')
  await expect(page.getByText('Jak często w ciągu ostatnich 2 tygodni dokuczały Panu(i) następujące problemy?')).toBeVisible()
  await answer(page, Array.from({ length: 7 }, () => 'Wcale nie dokuczały'))
  await page.getByRole('button', { name: 'Pokaż wynik' }).click()

  await expect(page.getByText('z 21')).toBeVisible()
  await expect(page.getByText('Nasilenie objawów: minimalne')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nie musisz zostawać z tym w pojedynkę' })).toHaveCount(0)
  // Filled in today: no need to come back before two weeks pass.
  await expect(page.getByText(/częściej niż co 14 dni nie ma potrzeby/)).toBeVisible()
})

test('the safety plan is written once and opens on the help page, also without a connection', async ({ page, context }) => {
  await logIn(page)
  await page.goto('/mind/safety-plan')
  await expect(page.getByRole('heading', { level: 1, name: 'Plan bezpieczeństwa' })).toBeVisible()

  await page.getByLabel('Sygnały ostrzegawcze, pozycja 1').fill('Przestaję odpisywać ludziom')
  await page.getByLabel('Co mogę zrobić na własną rękę, pozycja 1').fill('Spacer dookoła osiedla')
  await page.getByLabel('Kogo mogę poprosić o pomoc, osoba 1').fill('Ola')
  await page.getByLabel('Kogo mogę poprosić o pomoc, telefon 1').fill('600 100 200')
  await page.getByLabel('Dla czego warto przetrwać ten moment, pozycja 1').fill('Mój pies')
  await page.screenshot({ path: 'test-results/screens/safety-plan-form.png', fullPage: true })
  await page.getByRole('button', { name: 'Zapisz plan' }).click()
  await expect(page.getByText('Plan zapisany.', { exact: true })).toBeVisible()

  // Read back in order, with the phone as a link that dials. Empty sections are not shown.
  await expect(page.getByRole('heading', { name: '1. Sygnały ostrzegawcze' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '3. Kogo mogę poprosić o pomoc' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zadzwoń: Ola, 600 100 200' })).toHaveAttribute('href', 'tel:600100200')
  await expect(page.getByText('Jak uczynię otoczenie bezpieczniejszym')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/safety-plan.png', fullPage: true })

  // The help page shows the person's own plan first.
  await page.goto('/help')
  await expect(page.getByRole('heading', { name: 'Twój plan bezpieczeństwa' })).toBeVisible()
  await expect(page.getByText('Spacer dookoła osiedla')).toBeVisible()

  // And it is there with no connection at all: the plan is kept on the device on purpose.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await context.setOffline(true)
  await page.goto('/help')
  await expect(page.getByRole('heading', { name: 'Twój plan bezpieczeństwa' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zadzwoń: Ola, 600 100 200' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zadzwoń 116 123' })).toBeVisible()
  await context.setOffline(false)
})
