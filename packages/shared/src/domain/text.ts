/** Lower case and without diacritics, so "sciaganie" finds "Ściąganie". */
export function normaliseText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    // The one Polish letter that is not a base letter plus a mark.
    .replace(/ł/g, 'l')
}
