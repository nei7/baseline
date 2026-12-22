/**
 * Just enough of a page as a tree to ask what stands under a heading. Pages of makers are written in
 * a hundred ways, and seldom tidily: what is not closed closes with what it stands in, and a closing
 * tag of something never opened is passed over. Scripts, styles and drawings are left out.
 */
import { plain } from '../leaflets/sources'

export interface Element {
  tag: string
  /** As written, all of them. */
  attributes: string
  parent: Element | null
  children: (Element | string)[]
}

const NEVER_CLOSED = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
/** Marks inside of a word or a sentence. Anything else sets apart what is in it. */
const WITHIN = new Set(['a', 'abbr', 'b', 'em', 'font', 'i', 'mark', 'small', 'strong', 'sub', 'sup', 'u'])
const BESIDE = new Set(['span', 'label', 'time', 'data', 'img', 'wbr'])
/** One of these ends one that is open, up to what holds them both. */
const ENDS: Record<string, { these: string[], within: string[] }> = {
  li: { these: ['li'], within: ['ul', 'ol'] },
  dt: { these: ['dt', 'dd'], within: ['dl'] },
  dd: { these: ['dt', 'dd'], within: ['dl'] },
  tr: { these: ['tr'], within: ['table'] },
  td: { these: ['td', 'th'], within: ['tr', 'table'] },
  th: { these: ['td', 'th'], within: ['tr', 'table'] },
  p: { these: ['p'], within: ['div', 'td', 'li', 'section', 'article'] }
}

const TOKENS = /<!--[\s\S]*?-->|<(script|style|noscript|svg|template|select|textarea|iframe)\b[\s\S]*?<\/\1\s*>|<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi

export function treeOf(html: string): Element {
  const root: Element = { tag: '', attributes: '', parent: null, children: [] }
  let open = root
  let from = 0
  const close = (tag: string, within: readonly string[] = []) => {
    for (let at: Element | null = open; at?.parent && !within.includes(at.tag); at = at.parent) {
      if (at.tag === tag) {
        open = at.parent
        return
      }
    }
  }
  for (const found of html.matchAll(TOKENS)) {
    if (found.index > from) open.children.push(html.slice(from, found.index))
    from = found.index + found[0].length
    const [, , slash, name, attributes = ''] = found
    if (name === undefined) continue
    const tag = name.toLowerCase()
    if (slash) {
      close(tag)
      continue
    }
    const ends = ENDS[tag]
    if (ends) for (const one of ends.these) close(one, ends.within)
    const element: Element = { tag, attributes, parent: open, children: [] }
    open.children.push(element)
    if (!NEVER_CLOSED.has(tag) && !attributes.endsWith('/')) open = element
  }
  if (from < html.length) open.children.push(html.slice(from))
  return root
}

export function* within(element: Element): Generator<Element> {
  for (const child of element.children) {
    if (typeof child === 'string') continue
    yield child
    yield* within(child)
  }
}

function* pieces(element: Pick<Element, 'children'>): Generator<string> {
  for (const child of element.children) {
    if (typeof child === 'string') yield child.replace(/\s+/g, ' ')
    else if (WITHIN.has(child.tag)) yield* pieces(child)
    else {
      const around = BESIDE.has(child.tag) ? ' ' : '\n'
      yield around
      yield* pieces(child)
      yield around
    }
  }
}

/** What a person reads there, a line for everything that stands apart. */
export const linesOf = (element: Pick<Element, 'children'>): string[] =>
  plain([...pieces(element)].join(''))
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').replace(/ (?=[,;.:)\]])/g, '').trim())
    .filter((line) => line !== '')

export const textIn = (element: Pick<Element, 'children'>): string => linesOf(element).join(' ')

const isInline = (child: Element | string) => typeof child === 'string' || child.tag === 'br' || WITHIN.has(child.tag) || BESIDE.has(child.tag)

/** What stands in an element one after another, as lines: running text with the marks in it, or one thing that stands apart. What has no words is left out. */
export function blocksOf(children: (Element | string)[]): { lines: string[], to: number, isText: boolean }[] {
  const blocks: ReturnType<typeof blocksOf> = []
  for (let to = 0; to < children.length;) {
    const from = to++
    const isText = isInline(children[from]!)
    if (isText) while (to < children.length && isInline(children[to]!)) to++
    const lines = linesOf({ children: children.slice(from, to) })
    if (lines.length > 0) blocks.push({ lines, to, isText })
  }
  return blocks
}

/** Whether it only marks a piece of a text. */
export const isMark = ({ tag }: Element): boolean => WITHIN.has(tag) || BESIDE.has(tag)

export const attributeOf = ({ attributes }: Element, name: string): string | null => {
  const [, double, single] = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attributes) ?? []
  const value = double ?? single
  return value === undefined ? null : plain(value)
}
