/**
 * Foods of the catalogue whose Polish name says something else to the table of ingredients than
 * what they are. The table was written for lists on packs: there "żytni" is rye flour, and here it
 * is a loaf. By the NDB number of the food.
 *
 * All 478 names were looked through on 2026-12-23, each with the row it fell into. A food that
 * gets a Polish name later is tried by that name: the test in dish-score.test.ts lists those the
 * table does not know.
 */

/** The words to look a food up by. null: made of several things the name does not tell, so nobody knows enough of it. */
export type CatalogueAs = string | null | { words: string, /** Its grain is whole, which the table does not have for a loaf. */ wholeGrain: true }

export const CATALOGUE_WORDS: Record<string, CatalogueAs> = {
  // ---- bread: the flour of the name is not the loaf ---------------------------------------------
  18060: 'chleb', // Chleb żytni
  18353: 'chleb', // Bułka kajzerka
  18363: 'chleb', // Tortilla kukurydziana
  18970: 'chleb', // Tortilla pszenna
  18075: { words: 'chleb', wholeGrain: true }, // Chleb pszenny pełnoziarnisty
  20083: 'maka pszenna', // Mąka pszenna chlebowa
  100352: 'peczak', // Farro: a grain with its bran, like hulled barley

  // ---- flours and butters of things that are no wheat and no milk --------------------------------
  16117: 'platki sojowe', // Mąka sojowa odtłuszczona
  16115: 'platki sojowe', // Mąka sojowa pełnotłusta
  16082: 'skrobia', // Makaron sojowy: threads of the starch of mung beans
  100292: 'kasztany', // Mąka kasztanowa
  100293: 'kokos', // Mąka kokosowa
  100273: 'migdaly', // Mąka migdałowa
  12195: 'migdaly', // Masło migdałowe

  // ---- cured, whatever the name says of roasting --------------------------------------------------
  10136: 'szynka wedzona', // Szynka pieczona, ok. 11% tłuszczu
  7029: 'szynka wedzona', // Szynka w plastrach, ok. 11% tłuszczu
  100422: 'szynka wedzona', // Szynka szwarcwaldzka w plastrach
  100421: 'szynka wedzona', // Wędlina z pieczonego indyka w plastrach
  100423: 'szynka wedzona', // Wędlina z piersi kurczaka w plastrach
  7043: 'szynka wedzona', // Rostbef w plastrach (wędlina)

  // ---- fish and vegetables the table has under the name of another like them ---------------------
  15066: 'dorsz', // Czarniak
  15033: 'dorsz', // Plamiak
  100402: 'halibut', // Miecznik
  100408: 'krewetki', // Przegrzebki
  100411: 'krewetki', // Homar
  11435: 'rzepa', // Brukiew
  11246: 'cebula', // Por
  11492: 'dynia', // Dynia makaronowa: "makaron" is in its name
  11172: 'kukurydza', // Kukurydza z puszki
  11257: 'salata', // Sałata liściasta czerwona: "ciast" is in its name
  11253: 'salata', // Sałata liściasta zielona
  11934: 'ziemniaki', // Ziemniaki tłuczone z mlekiem i masłem
  9533: 'oliwki zielone', // Oliwki zielone nadziewane papryką

  // ---- the rest ---------------------------------------------------------------------------------
  1017: 'ser smietankowy', // Serek śmietankowy pełnotłusty
  1130: 'jajka', // Omlet
  2013: 'kolendra', // Kolendra, nasiona: a spice, not seeds to eat by the handful
  2048: 'ocet', // Ocet jabłkowy
  6172: 'woda', // Bulion drobiowy domowy: what it has is in its row, and it is no meat
  6170: 'woda', // Bulion wołowy domowy
  6931: 'przecier pomidorowy', // Sos pomidorowy do makaronu

  // ---- made of several things, and the name does not say how much of each ------------------------
  18155: null, // Ciastka maślane
  100192: null, // Ciastka owsiane z rodzynkami
  1285: null, // Jogurt grecki truskawkowy 0%: how much of its sugar is added
  1121: null, // Jogurt owocowy niskotłuszczowy
  4114: null, // Sos włoski do sałatek
  16006: null, // Fasola pieczona wegetariańska, z puszki
  16009: null, // Fasola pieczona z wieprzowiną, z puszki
  19411: null, // Chipsy ziemniaczane solone
  6419: null, // Rosół z makaronem (zupa z puszki)
  19095: null, // Lody waniliowe
  11296: null // Krążki cebulowe panierowane, pieczone
}
