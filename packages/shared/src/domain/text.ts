/** Lower case and without diacritics, so "sciaganie" finds "Ściąganie". */
export function normaliseText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    // The one Polish letter that is not a base letter plus a mark.
    .replace(/ł/g, 'l')
}

/** The letters of Polish that come after another one, written so that they stand there for whoever compares plain signs: "łosoś" after "lody" and before "makaron". */
const AFTER: Record<string, string> = { ą: 'a~', ć: 'c~', ę: 'e~', ł: 'l~', ń: 'n~', ó: 'o~', ś: 's~', ź: 'z~', ż: 'z~~' }

/**
 * What a name is put in order by, compared sign by sign. The database has the products in this order without
 * knowing Polish, and the app puts the things of a person between them, so both have to go by the same. What begins
 * with a number comes after all the rest: among tens of thousands of products nobody looks for "0% cukru" first.
 */
export function sortNameOf(name: string): string {
  const plain = normaliseText(name.toLowerCase().normalize('NFC').replace(/[ąćęłńóśźż]/g, (letter) => AFTER[letter]!)).replace(/[^a-z0-9~ ]+/g, ' ').replace(/\s+/g, ' ').trim()
  return /^\d/.test(plain) ? `~${plain}` : plain
}
