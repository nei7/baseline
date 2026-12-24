/**
 * Foods of USDA without what American makers add to them. They put iron, vitamins B1, B2 and B3
 * and folic acid into flour, and so into pasta and bread (21 CFR 137.165 and 136.115), and
 * vitamins A and D into milk. The law here has only spreadable fats and salt fortified
 * (Rozporządzenie Ministra Zdrowia z 13 marca 2024 r., Dz.U. 2024 poz. 420, § 2). Both read on
 * 2026-12-24. Left as it was, a plate of pasta would have ten times the vitamin B1 it has here.
 *
 * SR Legacy has most of them without the additions too, and what was added is taken from there.
 * For the rest it is taken away: the folic acid, which no food has by itself, tells how much of the
 * enriched flour there is.
 */

/** Amounts in 100 g by the numbers of FoodData Central. */
export type Amounts = ReadonlyMap<string, number>

const FOLATE = ['417', '435']
const IN_FLOUR = ['303', '404', '405', '406']
const [FOLIC_ACID, FOLATE_OF_FOOD] = ['431', '432'] as const
/** "By difference", or "by summation" in newer analyses. */
const carbsOf = (amounts: Amounts) => (amounts.get('205') ?? amounts.get('205.2'))!
const [ENRICHED_FLOUR, PLAIN_FLOUR] = ['20081', '20481'] as const

/** Flour, pasta and bread: the food here, and the same one of plain flour. */
const PLAIN: Record<string, string> = {
  20081: PLAIN_FLOUR, 20083: '20129', 100251: '20018', 20109: '20409', 20121: '20421', 100419: '20420',
  // Bread, rolls, crumbs, tortillas and crackers: bread of plain flour, as much of it as there is carbohydrate.
  18069: '18413', 18079: '18413', 18228: '18413', 18353: '18413', 18970: '18413',
  18155: '18421'
}
/** Rye bread, pizza and soup have no plain one, and flour is only a part of them. */
const PARTLY = ['18044', '18060', '21224', '6419']

/** What else was added, by its numbers: vitamins A and D to milk and cheese, C to juice. */
const TWINS: [added: string[], pairs: Record<string, string>][] = [
  [['320', '328'], { 1042: '1253', 1077: '1211', 1079: '1174', 1082: '1175', 1085: '1151' }],
  [['401'], { 9130: '9135', 9400: '9016', 9401: '9019', 100266: '9135' }]
]

/** Added, with nothing to tell how much was there before: vitamins A, D and E, calcium and B12 of milk and drinks. */
const UNKNOWN: Record<string, string[]> = { 1096: ['328'], 1106: ['328'], 14091: ['301', '323', '328'], 14639: ['301', '320', '328', '418'] }

/** The amounts without what was added; the same ones for a food nothing is added to. `of`: the amounts of a food of SR Legacy. */
export function withoutAdditions(ndb: string, amounts: Amounts, of: (ndb: string) => Amounts): Amounts {
  const next = new Map(amounts)
  const put = (number: string, amount: number | undefined) => (amount === undefined ? next.delete(number) : next.set(number, amount))

  const plain = PLAIN[ndb]
  if (plain !== undefined) {
    const by = of(plain)
    const part = carbsOf(amounts) / carbsOf(by)
    for (const number of [...IN_FLOUR, ...FOLATE]) put(number, by.get(number)! * part)
  }
  if (PARTLY.includes(ndb)) {
    const [enriched, unenriched] = [of(ENRICHED_FLOUR), of(PLAIN_FLOUR)]
    const flour = amounts.get(FOLIC_ACID)! / enriched.get(FOLIC_ACID)!
    for (const number of IN_FLOUR) {
      const plainly = flour * unenriched.get(number)!
      put(number, Math.max(plainly, amounts.get(number)! - (flour * enriched.get(number)! - plainly)))
    }
    for (const number of FOLATE) put(number, amounts.get(FOLATE_OF_FOOD))
  }
  for (const [added, pairs] of TWINS) {
    const twin = pairs[ndb]
    if (twin !== undefined) for (const number of added) put(number, of(twin).get(number))
  }
  for (const number of UNKNOWN[ndb] ?? []) put(number, undefined)
  return next
}
