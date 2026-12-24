import { SET_LAST_SEC, SET_PREPARE_SEC } from '@baseline/shared'

/**
 * The clock of one set that is counted by time: a few seconds to get into position, then down to
 * its goal, or up from zero when it has none. One for the whole app, like the rest, and like the
 * rest it counts towards a moment in time.
 *
 * Whoever starts it says what is to be done when it ends: write the set down. It ends by itself at
 * the goal, or when it is stopped, and then with the time that really passed.
 */
export interface SetClock {
  setId: string
  /** What it is a set of, for the bar at the bottom. */
  name: string
  /** When the set itself begins, after the time to get ready. */
  startsAt: number
  /** Seconds to hold; null counts up until it is stopped. */
  targetSec: number | null
  onDone: (seconds: number, endedAt: Date) => void
}

const clock = shallowRef<SetClock | null>(null)
const now = ref(0)
let ticking: ReturnType<typeof setInterval> | undefined
/** The last whole second that was heard, so that none sounds twice. */
let heard = 0

function drop() {
  clearInterval(ticking)
  clock.value = null
}

function end(running: SetClock, seconds: number, endedAt: number) {
  drop()
  running.onDone(seconds, new Date(endedAt))
}

function tick() {
  const running = clock.value
  if (!running) return
  now.value = Date.now()
  const passed = now.value - running.startsAt
  if (running.targetSec !== null && passed >= running.targetSec * 1000) {
    playTone(0, 0.8, 1175)
    if ('vibrate' in navigator) navigator.vibrate([400])
    // Found out late, the page was asleep: the set still ended when it did.
    return end(running, running.targetSec, running.startsAt + running.targetSec * 1000)
  }
  // The last seconds before it begins, and the last before it ends.
  const left = Math.ceil((passed < 0 ? -passed : (running.targetSec ?? Infinity) * 1000 - passed) / 1000)
  const mark = passed < 0 ? -left : left
  if (left <= SET_LAST_SEC && mark !== heard) {
    heard = mark
    playTone(0, 0.18)
  }
}

function start(set: Omit<SetClock, 'startsAt'>) {
  allowSound()
  clearInterval(ticking)
  heard = 0
  now.value = Date.now()
  clock.value = { ...set, startsAt: now.value + SET_PREPARE_SEC * 1000 }
  ticking = setInterval(tick, 200)
}

/** Stopped while getting ready it was no set at all; later it lasted as long as it did. */
function stop() {
  const running = clock.value
  if (!running) return
  const at = Date.now()
  const seconds = Math.floor((at - running.startsAt) / 1000)
  if (seconds < 1) return drop()
  end(running, seconds, at)
}

export function useSetTimer() {
  const preparing = computed(() => clock.value !== null && now.value < clock.value.startsAt)
  /** What the clock shows: seconds to the beginning, seconds left, or seconds so far. */
  const shown = computed(() => {
    const running = clock.value
    if (!running) return 0
    const passed = (now.value - running.startsAt) / 1000
    if (passed < 0) return Math.ceil(-passed)
    return running.targetSec === null ? Math.floor(passed) : Math.max(0, Math.ceil(running.targetSec - passed))
  })
  /** 1 at the start of the set, 0 at its goal. */
  const fraction = computed(() => {
    const running = clock.value
    if (!running || running.targetSec === null) return 1
    return Math.min(1, Math.max(0, 1 - (now.value - running.startsAt) / (running.targetSec * 1000)))
  })
  return { clock: readonly(clock), preparing, shown, fraction, start, stop, drop }
}
