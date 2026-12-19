/** The first row of the table of nights a person saves for a spreadsheet. The server writes the file, so its words are here. */
export const NIGHT_FILE_COLUMNS = [
  'Dzień',
  'Urządzenie',
  'Zaśnięcie',
  'Pobudka',
  'Sen (min)',
  'Sen głęboki (min)',
  'Sen REM (min)',
  'Sen lekki (min)',
  'Tętno spoczynkowe (/min)',
  'HRV (ms)',
  'Oddechy (/min)'
] as const
