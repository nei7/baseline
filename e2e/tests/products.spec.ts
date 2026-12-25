/**
 * The products of all the chains, of which only the server has the whole list: found by words in every chain at once,
 * narrowed down to chains out of a long list, each thing there once however many chains sell it, a product at its address
 * that no list has shown yet, what of this is left without a signal, and the same things as food to eat.
 * Runs after offers.spec.ts, as the account first-day.spec.ts set up. Twenty chains have fifteen things each, one of them
 * the same in all: apps/api/scripts/e2e-shelf.ts.
 */
import { expect, test } from './fixtures'
import { cards, chainRow, chainWindow, chooseChains, fitsTheScreen, installed, logIn, openCard, title, toProducts, total, written } from './shelf'

const DRINK = 'Napój gruszkowy tłoczony 1 l'

test('words find a thing in every chain, and the chains are chosen from a long list', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  const words = page.getByLabel('Szukaj produktu')
  await words.fill('zefirki')
  await expect(total(page, '20 produktów')).toBeVisible()
  await expect(cards(page)).toHaveCount(20)
  // Without the Polish letters, and those whose price is known first.
  await words.fill('zelki sliwkowe')
  await expect(cards(page)).toHaveCount(3)
  await expect(cards(page).last()).toContainText('Bez ceny')
  // Nor does it have to be the form the shops use.
  await words.fill('zefirków')
  await expect(cards(page)).toHaveCount(20)
  await words.fill('zelki')

  // Those the person goes to stand in the row, and the others are a tap away.
  await expect(chainRow(page).getByRole('button', { name: 'Lidl' })).toBeVisible()
  await expect(chainRow(page).getByRole('button', { name: 'Kaufland' })).toHaveCount(0)
  await chainRow(page).getByRole('button', { name: 'Inne sklepy' }).click()
  const window = chainWindow(page)
  await expect(window.getByRole('checkbox', { name: /^Lidl/ })).toBeVisible()
  await expect(window.getByRole('checkbox', { name: '15 produktów' })).toHaveCount(20)
  await page.screenshot({ path: 'test-results/screens/products-chains.png' })
  // However its name is written.
  const chain = window.getByLabel('Szukaj sklepu')
  await chain.fill('e leclerc')
  await expect(window.getByRole('checkbox')).toHaveCount(1)
  await window.getByRole('checkbox', { name: 'E.Leclerc 15 produktów' }).check()
  await chain.fill('sklep z niczym')
  await expect(window.getByText('Nie mamy produktów z takiego sklepu.')).toBeVisible()
  await chain.fill('POLO')
  await window.getByRole('checkbox', { name: 'POLOmarket' }).check()
  await window.getByRole('button', { name: 'Gotowe' }).click()
  await expect(cards(page)).toHaveCount(2)
  await expect(cards(page, 'E.Leclerc')).toHaveCount(1)
  await fitsTheScreen(page)

  // One is taken off in the row, and the rest at once in the window.
  await chainRow(page).getByRole('button', { name: 'POLOmarket' }).click()
  await expect(cards(page)).toHaveCount(1)
  await chooseChains(page, 'Topaz', 'Netto')
  await expect(cards(page)).toHaveCount(3)
  await chainRow(page).getByRole('button', { name: 'Inne sklepy' }).click()
  await window.getByRole('button', { name: 'Odznacz wszystkie' }).click()
  await window.getByRole('button', { name: 'Gotowe' }).click()
  await expect(cards(page)).toHaveCount(20)

  // What nothing fits says so, and what is typed is what counts, not what was asked before it.
  await words.fill('zelki z marsa')
  await expect(page.getByText('Nic nie pasuje. Zmień słowo albo filtry.')).toBeVisible()
})

test('a thing that all the chains sell is there once, and its page says what each of them asks', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition/products')
  await page.getByLabel('Szukaj produktu').fill('sadownik')
  // What many chains have comes first, and of the twenty the one that costs the least.
  await expect(cards(page)).toHaveCount(2)
  const drink = cards(page).first()
  await expect(drink).toContainText('Aldi')
  await expect(drink).toContainText('Także w 19 sieciach')
  await expect(drink).toContainText(/4,99\szł/)
  await expect(cards(page).last()).not.toContainText('Także')
  await chooseChains(page, 'Kaufland', 'Carrefour')
  await expect(cards(page)).toHaveCount(1)
  // Kaufland says itself what it costs, and Carrefour has it only from those who deliver.
  await expect(cards(page)).toContainText('Kaufland')
  await openCard(page, cards(page), DRINK)
  const shops = page.getByRole('region', { name: 'Gdzie kupić' })
  await expect(shops).toContainText('Kaufland pokazuje to na swojej stronie.')
  // The very same thing by the pack, and a larger bottle of that name, which stands apart, by the litre.
  const [others, namesakes] = [shops.getByRole('list').first().getByRole('listitem'), shops.getByRole('list').last().getByRole('listitem')]
  await expect(shops.getByRole('heading', { level: 3 })).toHaveText(['To samo w innych sieciach', 'Inne o tej samej nazwie'])
  await expect(others).toHaveCount(3)
  await expect(others.first()).toContainText(/Aldi[\s\S]*4,99\szł[\s\S]*Taniej o 1,00\szł(?!\/)/)
  await expect(namesakes).toHaveCount(1)
  await expect(namesakes).toContainText(/Selgros[\s\S]*7,99\szł[\s\S]*Taniej o 1,99\szł\/l/)
  await shops.getByRole('button', { name: 'Pokaż wszystkie (19)' }).click()
  await expect(others).toHaveCount(19)
  await fitsTheScreen(page)
  await page.screenshot({ path: 'test-results/screens/product-elsewhere.png', fullPage: true })

  // Of some chains whoever delivers asks what the shop does.
  await others.filter({ hasText: 'Carrefour' }).getByRole('link').click()
  const main = page.getByRole('main')
  await expect(shops).toContainText('Carrefour sprzedaje to przez Glovo.')
  await expect(main).toContainText(/5,19\szł/)
  await expect(main).toContainText('cena w Glovo, 20.12')
  await expect(main).not.toContainText('W sklepie może być taniej.')
  await expect(others.first()).toContainText(/Aldi[\s\S]*Taniej o 0,20\szł/)
  // Of the others they mostly ask more: the page says whose price it is, and calls nothing cheaper because of it.
  await shops.getByRole('button', { name: 'Pokaż wszystkie (19)' }).click()
  await others.filter({ hasText: 'Lewiatan' }).getByRole('link').click()
  await expect(shops).toContainText('Lewiatan sprzedaje to przez Pyszne.pl.')
  await expect(main).toContainText('cena przy dostawie przez Pyszne.pl, 20.12')
  await expect(main).toContainText('W sklepie może być taniej.')
  await expect(others.first()).toContainText('Aldi')
  await expect(shops).not.toContainText('Taniej o')

  // Of a chain where each shop has prices of its own, it says of which one it is.
  await shops.getByRole('button', { name: 'Pokaż wszystkie (19)' }).click()
  await others.filter({ hasText: 'E.Leclerc' }).getByRole('link').click()
  await expect(shops).toContainText('E.Leclerc pokazuje to na swojej stronie.')
  await expect(main).toContainText('cena ze sklepu: Warszawa, Bielany')
  await expect(main).toContainText('W innych sklepach tej sieci cena może być inna.')
  await toProducts(page)
  await expect(cards(page)).toHaveCount(1)
  await expect(page.getByLabel('Szukaj produktu')).toHaveValue('sadownik')
})

test('a product no list has shown is at its address, and without a signal the device has what was looked at', async ({ page, context }) => {
  await logIn(page)
  const name = 'Zlepki śliwkowe 200 g'
  await page.goto('/nutrition/products/kaufland-1013')
  await expect(title(page, name)).toBeVisible()
  await installed(page)
  await page.reload()
  await expect(title(page, name)).toBeVisible()
  await written(page)

  await context.setOffline(true)
  await page.reload()
  await expect(title(page, name)).toBeVisible()
  await toProducts(page)
  // The list is made of what the device has.
  await expect(page.getByText('Brak połączenia z serwerem.')).toBeVisible()
  const words = page.getByLabel('Szukaj produktu')
  await words.fill('zlepki')
  await expect(cards(page)).toHaveCount(1)
  await openCard(page, cards(page), name)
  await toProducts(page)
  await words.fill('zefirki')
  await expect(page.getByText('Nic nie pasuje. Zmień słowo albo filtry.')).toBeVisible()
  // The rest comes by itself when there is a signal again.
  await context.setOffline(false)
  await expect(cards(page)).toHaveCount(20)
})

test('what the shops sell is found as food, each thing once', async ({ page }) => {
  await logIn(page)
  await page.goto('/nutrition')
  await page.getByRole('button', { name: 'Dodaj do śniadania' }).click()
  const dialog = page.getByRole('dialog')
  const shops = dialog.getByRole('region', { name: 'Ze sklepów i gazetek' })
  await dialog.getByLabel('Szukaj produktu').fill('sadownik')
  await expect(shops.getByRole('listitem')).toHaveCount(2)
  await expect(shops.getByRole('listitem').first()).toContainText(/ i 19 innych sieci · Sadownik/)
  // More than fits is there: another word finds the rest sooner.
  await dialog.getByLabel('Szukaj produktu').fill('zygzaki')
  await expect(shops.getByRole('listitem')).toHaveCount(8)
  await shops.getByRole('button', { name: 'Pokaż więcej ze sklepów' }).click()
  await expect(shops.getByRole('listitem')).toHaveCount(20)
  await page.screenshot({ path: 'test-results/screens/food-chains.png' })
  await dialog.getByLabel('Szukaj produktu').fill('zygzaki malinowe')
  await expect(shops.getByRole('listitem').first()).toContainText('Zygzaki malinowe')
})
