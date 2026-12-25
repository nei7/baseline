/**
 * Reads a file of JSON that is too long to be held as a whole, as the feed of a shop may be (Frisco's had 52 MB
 * on 2026-12-25): one object with long lists in it, of products, of shelves. Each object in a list is handed on as
 * soon as its last byte is there, and then forgotten. The signs that tell where one ends are of one byte each, and no
 * byte of a longer letter looks like one of them, so it does no harm when a piece of the file ends in the middle of a letter.
 */
import type { Ask } from './tiles'

const QUOTE = 0x22
const ESCAPE = 0x5c
const OPEN = 0x7b
const CLOSE = 0x7d
const OPEN_LIST = 0x5b
const CLOSE_LIST = 0x5d

/**
 * Throws when the file breaks off.
 * @param take is given the name of a list and one object of it, in the order of the file.
 */
export async function eachInLists(ask: Ask, url: string, take: (list: string, one: unknown) => void): Promise<void> {
  /** How many brackets are open: in the file itself it is one, in one of its lists two. */
  let depth = 0
  let isText = false
  let isEscaped = false
  /** The last text in the file itself. Before a list that is its name. */
  let name = ''
  let list: string | null = null
  /** What earlier pieces had of the object, or the name, that is being read; null in between. */
  let held: Buffer[] | null = null

  await ask.inPieces(url, (piece) => {
    let from = 0
    const begin = (at: number) => {
      held = []
      from = at
    }
    const end = (at: number): unknown => {
      const whole = Buffer.concat([...(held ?? []), piece.subarray(from, at + 1)])
      held = null
      return JSON.parse(whole.toString('utf8'))
    }
    for (let at = 0; at < piece.length; at++) {
      const sign = piece[at]
      if (isText) {
        if (isEscaped) isEscaped = false
        else if (sign === ESCAPE) isEscaped = true
        else if (sign === QUOTE) {
          isText = false
          if (depth === 1) name = end(at) as string
        }
      } else if (sign === QUOTE) {
        isText = true
        if (depth === 1) begin(at)
      } else if (sign === OPEN || sign === OPEN_LIST) {
        if (depth === 1 && sign === OPEN_LIST) list = name
        if (depth === 2 && list !== null && sign === OPEN) begin(at)
        depth++
      } else if (sign === CLOSE || sign === CLOSE_LIST) {
        depth--
        if (depth === 2 && list !== null && sign === CLOSE) take(list, end(at))
        if (depth === 1) list = null
      }
    }
    held?.push(piece.subarray(from))
  })
  if (depth !== 0) throw new Error(`the file of ${new URL(url).hostname} breaks off`)
}
