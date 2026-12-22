import type { MaybeRefOrGetter } from 'vue'

/** After so long a picture that did not come is asked for again: a server that starts anew needs seconds, a lift no signal gets into half a minute. */
export const AGAIN_AFTER_MS = [2_000, 8_000, 30_000]

/**
 * Of the places a picture may come from, the best one that gives it. When none does, they are all
 * asked again after a while and when the connection is back, so that one failure does not leave
 * the frame empty until the page is opened anew.
 */
export function usePicture(sources: MaybeRefOrGetter<readonly string[]>) {
  const failed = ref<string[]>([])
  const tries = ref(0)
  let waiting: ReturnType<typeof setTimeout> | undefined

  const source = computed(() => toValue(sources).find(url => !failed.value.includes(url)) ?? null)
  /** The mark after # is not sent: it only tells the browser that this is another picture than the one that failed. */
  const src = computed(() => source.value && (tries.value === 0 ? source.value : `${source.value}#${tries.value}`))

  function again() {
    clearTimeout(waiting)
    waiting = undefined
    if (failed.value.length === 0) return
    failed.value = []
    tries.value++
  }

  function onError() {
    if (source.value === null) return
    failed.value = [...failed.value, source.value]
    const wait = AGAIN_AFTER_MS[tries.value]
    if (source.value === null && wait !== undefined) waiting = setTimeout(again, wait)
  }

  /** Other places: another product, or the same with a new picture. */
  watch(() => toValue(sources).join(' '), () => {
    clearTimeout(waiting)
    failed.value = []
    tries.value = 0
  })
  onMounted(() => window.addEventListener('online', again))
  onBeforeUnmount(() => {
    clearTimeout(waiting)
    window.removeEventListener('online', again)
  })

  return { source, src, onError }
}
