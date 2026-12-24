import { newId } from '@baseline/shared'

/**
 * Timers of a kitchen: several at once, because the pasta and the sauce do not wait for each
 * other. They belong to the whole app and count towards a moment in time, and they are kept on
 * the device, so they survive another screen, a locked phone and a reload.
 */
export interface KitchenTimer {
  id: string
  label: string
  /** The step it belongs to. */
  to: string
  endsAt: number
  totalSec: number
}

const STORAGE_KEY = 'baseline:kitchen-timers'

const isTimer = (value: unknown): value is KitchenTimer => {
  const timer = value as KitchenTimer
  return typeof timer?.id === 'string' && typeof timer.label === 'string' && typeof timer.to === 'string' && Number.isFinite(timer.endsAt) && Number.isFinite(timer.totalSec)
}

function read(): KitchenTimer[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    // A timer that ran out long ago is of no use to anybody.
    return Array.isArray(stored) ? stored.filter(isTimer).filter(timer => timer.endsAt > Date.now() - 3_600_000) : []
  } catch {
    return []
  }
}

const timers = ref<KitchenTimer[]>(read())

function keep() {
  try {
    if (timers.value.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(timers.value))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Without storage the timers live as long as the page.
  }
}

/** Three short tones, and a buzz where the phone can (an iPhone cannot, from a web app). */
function ring() {
  if ('vibrate' in navigator) navigator.vibrate([250, 120, 250, 120, 250])
  for (let tone = 0; tone < 3; tone++) playTone(tone * 0.35, 0.3)
}

function start(timer: { label: string, to: string, seconds: number }) {
  allowSound()
  const totalSec = Math.max(1, Math.round(timer.seconds))
  timers.value = [...timers.value.filter(other => other.to !== timer.to), { id: newId(), label: timer.label, to: timer.to, totalSec, endsAt: Date.now() + totalSec * 1000 }]
  keep()
}

/** A bit longer: from now when the time is already up, from the planned end otherwise. */
function add(id: string, seconds: number) {
  timers.value = timers.value.map(timer => (timer.id === id ? { ...timer, totalSec: timer.totalSec + seconds, endsAt: Math.max(Date.now(), timer.endsAt) + seconds * 1000 } : timer))
  keep()
}

function stop(id: string) {
  timers.value = timers.value.filter(timer => timer.id !== id)
  keep()
}

function stopAll() {
  timers.value = []
  keep()
}

export function useKitchenTimers() {
  return { timers: readonly(timers), start, add, stop, stopAll, ring }
}
