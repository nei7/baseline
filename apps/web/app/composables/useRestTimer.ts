/**
 * The rest timer between sets. One for the whole app, so it keeps counting while the person looks
 * at another screen. It counts towards a moment in time, not ticks: a phone that put the app to
 * sleep shows the right time when it wakes up.
 */
const endsAt = ref<number | null>(null)
const totalSec = ref(0)
/** Set for a moment after the rest ran out, so the screen can say so. */
const justEnded = ref(false)
let endedTimer: ReturnType<typeof setTimeout> | undefined

function stop() {
  endsAt.value = null
}

/** Rests from now, or from the moment a set ended by its clock while nobody looked. */
function start(seconds: number, from = Date.now()) {
  if (!(seconds > 0) || from + seconds * 1000 <= Date.now()) return stop()
  totalSec.value = seconds
  endsAt.value = from + seconds * 1000
  justEnded.value = false
}

/** Moves the end of the rest; a negative number shortens it. */
function add(seconds: number) {
  if (endsAt.value === null) return
  endsAt.value = Math.max(Date.now(), endsAt.value + seconds * 1000)
  totalSec.value = Math.max(1, totalSec.value + seconds)
}

export function useRestTimer() {
  const now = useTimestamp({ interval: 250 })
  const remaining = computed(() => (endsAt.value === null ? 0 : Math.max(0, Math.ceil((endsAt.value - now.value) / 1000))))
  const running = computed(() => endsAt.value !== null)
  /** 1 at the start of the rest, 0 at its end. */
  const fraction = computed(() => (endsAt.value === null ? 0 : Math.min(1, Math.max(0, (endsAt.value - now.value) / (totalSec.value * 1000)))))

  watch(remaining, (left) => {
    if (endsAt.value === null || left > 0) return
    stop()
    justEnded.value = true
    // Android only; an iPhone has no vibration for web apps.
    if (import.meta.client && 'vibrate' in navigator) navigator.vibrate([180, 90, 180])
    clearTimeout(endedTimer)
    endedTimer = setTimeout(() => (justEnded.value = false), 4000)
  })

  return { remaining, running, fraction, justEnded: readonly(justEnded), start, add, stop }
}
