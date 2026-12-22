import type { Ref } from 'vue'

/** The focus is there without scrolling: whoever uses a mouse stays where they were. */
function focusOn(element: HTMLElement) {
  element.tabIndex = -1
  element.focus({ preventScroll: true })
}
const isNowhere = () => document.activeElement === null || document.activeElement === document.body
const titleOfPage = () => document.querySelector<HTMLElement>('main h1')

/**
 * A button may go away with what it did, as that of a removed row does, or be disabled while it
 * works. The browser then forgets where the person was, and a keyboard or a screen reader begins at
 * the top of the app again. Instead a button that is back gets the focus back; when it is gone, the
 * row it was in has it, else the row that took its place, else the heading of that part of the page.
 */
export function useKeptFocus(root: Readonly<Ref<HTMLElement | null>>) {
  let last: HTMLElement | null = null
  let row: Element | null = null
  let rows: Element | null = null
  let place = 0
  /** The parts of the page it was in, the smallest first. */
  let parts: Element[] = []
  let wasDisabled = false

  useEventListener(root, 'focusin', ({ target }) => {
    last = target as HTMLElement
    wasDisabled = false
    row = last.closest('li')
    rows = row?.parentElement ?? null
    place = row && rows ? [...rows.children].indexOf(row) : 0
    parts = []
    for (let part = last.closest('section'); part; part = part.parentElement?.closest('section') ?? null) parts.push(part)
  })

  function nearest(): HTMLElement | null {
    if (row?.isConnected) return row as HTMLElement
    if (rows?.isConnected && rows.children.length > 0) return rows.children[Math.min(place, rows.children.length - 1)] as HTMLElement
    return parts.filter(part => part.isConnected).map(part => part.querySelector<HTMLElement>('h2, h3')).find(heading => heading !== null) ?? titleOfPage()
  }

  // A form that is open over the page has the focus, and gives it back to a button that may be gone by then: so the whole document is watched.
  useMutationObserver(document.body, () => {
    if (!last) return
    if (last.isConnected && last.matches(':disabled')) wasDisabled = true
    else if (!isNowhere()) return
    else if (!last.isConnected) {
      const home = nearest()
      if (home) focusOn(home)
    } else if (wasDisabled) last.focus({ preventScroll: true })
  }, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
}

/** For a page that opens by itself once something was removed: it begins at its title. */
export async function focusTitle() {
  await nextTick()
  const title = titleOfPage()
  if (title && isNowhere()) focusOn(title)
}
