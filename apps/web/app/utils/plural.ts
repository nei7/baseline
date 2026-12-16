/**
 * Which form of a Polish message to use for a number.
 *
 * Polish has three: one (1 dzień), few (2, 3, 4, 22, 23, 24 ... dni) and many (0, 5-21, 25-31 ...
 * dni). Numbers ending in 12, 13 and 14 take the "many" form although they end in 2, 3, 4. For
 * nouns whose "few" and "many" forms differ it reads: 1 trening, 2 treningi, 5 treningów.
 *
 * A message with three forms is written "jeden | kilka | wiele". With two forms the second one
 * serves every number but 1.
 */
export function polishPlural(choice: number, choicesLength: number): number {
  const count = Math.abs(Math.trunc(choice))
  if (choicesLength < 3) return count === 1 ? 0 : Math.min(1, choicesLength - 1)
  if (count === 1) return 0
  const lastDigit = count % 10
  const lastTwo = count % 100
  if (lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return 1
  return 2
}
