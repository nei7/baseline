import type { MaybeRefOrGetter } from 'vue'

/**
 * After so long a picture that did not come is asked for again: the server gets some from the shops one by one and says
 * no before their turn comes, one that starts anew needs seconds, and a lift lets no signal in for half a minute.
 */
const AGAIN_AFTER_MS = [5_000, 25_000]

/**
 * Of the places a picture may come from, the best one that gives it. One that does not is asked once more a few seconds
 * later, and the last of them twice, for behind it there is nothing. When the connection is back they are all asked anew.
 */
export function usePicture(sources: MaybeRefOrGetter<readonly string[]>) {
  /** Which of the places is asked. */
  const at = ref(0)
  /** How many times that one has failed. */
  let failures = 0
  /** Between two questions there is no picture, and no sign of a broken one. */
  const isWaiting = ref(false)
  const round = ref(0)
  let waiting: ReturnType<typeof setTimeout> | undefined

  const source = computed(() => toValue(sources)[at.value] ?? null)
  const src = computed(() => {
    if (source.value === null || isWaiting.value) return null
    // The mark after # is not sent: it only tells the browser that this is another picture than the one that failed.
    return round.value === 0 ? source.value : `${source.value}#${round.value}`
  })

  function ask(place: number, times: number) {
    clearTimeout(waiting)
    isWaiting.value = false
    at.value = place
    failures = times
    round.value++
  }

  function onError() {
    if (src.value === null) return
    failures++
    const wait = AGAIN_AFTER_MS[failures - 1]
    const isLast = at.value === toValue(sources).length - 1
    if (wait === undefined || (failures > 1 && !isLast)) return ask(at.value + 1, 0)
    isWaiting.value = true
    waiting = setTimeout(() => ask(at.value, failures), wait)
  }

  /** One that is here stays. */
  function again() {
    if (src.value === null && toValue(sources).length > 0) ask(0, 0)
  }

  /** Other places: another product, or the same with a new picture. */
  watch(() => toValue(sources).join(' '), () => {
    ask(0, 0)
    round.value = 0
  })
  onMounted(() => window.addEventListener('online', again))
  onBeforeUnmount(() => {
    clearTimeout(waiting)
    window.removeEventListener('online', again)
  })

  return { src, onError }
}
