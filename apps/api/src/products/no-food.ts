/**
 * Things for the house, for the bath, for animals or against illness that stand on a shelf of food, or come up in a search
 * for food. The shelves of the app (shelves.ts) know most of them, and these were left on 25 December 2026: a handful among the
 * 70 thousand things that the chains of those who deliver had on their shelves of food, and 25 of the 1,634 that only the search of
 * the shop of Biedronka showed. None of them is food.
 */
import { normaliseText } from '@baseline/shared'

const NO_FOOD = new RegExp(`(?<![\\p{L}\\d])(?:${[
  'activelab(?!.* bar)|agent max|ajax|air wick|aquafresh|be beauty|bevola|canpol|carinura|castrol|centrum (?:o|komp)|cesa |cif |colgate|corega|dolina noteci|durex|eveline|fackelmann|froch|frosch|garnier|gatta|got2b|joanna|johnsons|jordan',
  'kitty pal|kuniboo|lacalut|listerine|londa|marimer|meglio|mr dog|nivea|olimp (?:chela|drinks|labs|shot|vita)|pampers|pantene|pedigree|puffi |rafi |rexona|salvequick|sodastream (?:ekspres|fuse)|str8|strepsils|tropidog|tytan|viscoplast|vitagrip|vitakraft|vita (?:fizz|puls)|zewa',
  '10w40|bezpieczniki|brykiet drzewny|bulionowka|butelk\\w+ (?:antykol|dla|filtr|stal|szklana na|wegl)|chamois|cylinder|dekorator|detergent|druciak|dynia ozdobna|ekspres do|elf evolution|farba|filtry? (?:do|papier)|forma do|foremka',
  'goraczka|grill kulisty|grzechotka|hrana|keksowka|korektor|koszyk z|krem d/|kubek (?:do|tren)|kubki papier|mata bambus|mikrofibarn|nic dentyst|odkamieniacz|odtluszczacz|oliwka dla|omega-3 zelki|oplata za|oswiezacz|paleczki (?:bambus|do ryzu)|patyczki (?!z )',
  'plastelina|plastry dla|podkladki|rekaw do|saturator|shot witamin|siateczki|skarpetki|skurcz|slomki wiel|smoczek sil|spray do kuchni|szot cytr|szufelka|tabletki|tacki alu|torb[ay] |torebki (?:do|na|sniad)|trzepaczka',
  'uszczelniacz|vitamin d3|wklady? (?:do|filtr|ol)|woreczki|zaparzacz|zapach (?:samoch|konf)|zapachowe|zel mycia|zmiotka'
].join('|')})`, 'u')

export const isFoodByName = (name: string): boolean => !NO_FOOD.test(normaliseText(name))
