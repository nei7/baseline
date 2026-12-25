/** Shops whose shelves have to be read one after another, page by page, as a person would leaf through them. */
import { unlessGone } from '../../http/asking'
import { type Element, attributeOf, textIn } from '../html'
import { again } from '../patience'
import type { Ask } from '../tiles'

/** A shelf in a menu: its address as it stands there, and its name behind those of the shelves it is on. */
export interface Place {
  address: string
  path: string[]
}

/** From a menu of lists one in another. The narrow shelves come before the wide ones. */
export function shelvesIn(menu: Element, above: readonly string[] = []): Place[] {
  return menu.children.flatMap((item) => {
    if (typeof item === 'string' || item.tag !== 'li') return []
    const [link, below] = ['a', 'ul'].map((tag) => item.children.find((child): child is Element => typeof child !== 'string' && child.tag === tag))
    if (!link) return []
    const path = [...above, textIn(link)]
    return [...(below ? shelvesIn(below, path) : []), { address: attributeOf(link, 'href')!, path }]
  })
}

export interface Shelf<Thing> {
  /** Pages are counted from 1. */
  addressOf: (page: number) => string
  /** What stands on any list of this shop, also on one with nothing in it. */
  mark: string
  /** What is on a page, and the last page it knows of. */
  read: (html: string, page: number) => { things: Thing[], last: number }
}

/** All that stands on a shelf; nothing where the shelf is gone. Of half a shelf the rest would look as if it were not sold any more, so that ends the reading. */
export async function thingsOn<Thing>(ask: Ask, { addressOf, mark, read }: Shelf<Thing>): Promise<Thing[]> {
  const all: Thing[] = []
  for (let page = 1, end = 1; page <= end; page++) {
    const html = await again(ask, addressOf(page)).catch(page === 1 ? unlessGone : undefined)
    if (html === '') return []
    const { things, last } = read(html, page)
    if (!html.includes(mark) || (things.length === 0 && page > 1)) throw new Error(`${addressOf(page)} has nothing on it`)
    // Words cut out of a page keep all of that page in memory, copies of them do not.
    all.push(...structuredClone(things))
    end = Math.max(end, last)
  }
  return all
}
