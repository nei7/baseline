/** Tables as text: those other apps give people, and those a person opens in a spreadsheet. */

/**
 * The rows of a table with commas, as programs write it (RFC 4180): a cell with a comma, a quote or
 * a new line in it stands in quotes, and a quote inside one is doubled.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell)
    // An empty line is no row, also the one after the last.
    if (row.length > 1 || cell !== '') rows.push(row)
    row = []
    cell = ''
  }
  // Some programs begin the file with a mark of how it is written.
  for (let at = text.startsWith('\uFEFF') ? 1 : 0; at < text.length; at++) {
    const char = text[at]!
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[at + 1] === '"') {
        cell += '"'
        at++
      } else quoted = false
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') endRow()
    else if (char !== '\r') cell += char
  }
  endRow()
  return rows
}

/**
 * A table for a spreadsheet set to Polish: semicolons between the cells and a comma in a number.
 * With commas and points such a spreadsheet puts a whole row into one cell, and takes 14.1 for the
 * fourteenth of January.
 */
export function spreadsheetText(rows: readonly (readonly (string | number | null)[])[]): string {
  // The mark at the beginning says that the letters are in UTF-8. Without it Excel guesses.
  return `\uFEFF${rows.map((row) => `${row.map(spreadsheetCell).join(';')}\r\n`).join('')}`
}

function spreadsheetCell(value: string | number | null): string {
  if (value === null) return ''
  if (typeof value === 'number') return String(value).replace('.', ',')
  // A name that begins like a formula would be worked out as one.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
