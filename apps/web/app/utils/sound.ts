/** The sounds of timers, made here: there is no file to fetch in a gym or a kitchen without a signal. */
let audio: AudioContext | null = null

/** A browser lets a page make a sound only after a tap: the one that starts a timer. */
export function allowSound() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    audio = null
  }
}

/** One tone, `after` seconds from now. Silent where the browser does not let it sound. */
export function playTone(after: number, seconds: number, frequency = 880) {
  if (!audio || audio.state !== 'running') return
  const at = audio.currentTime + after
  const oscillator = audio.createOscillator()
  const volume = audio.createGain()
  oscillator.frequency.value = frequency
  volume.gain.setValueAtTime(0.0001, at)
  volume.gain.exponentialRampToValueAtTime(0.3, at + 0.02)
  volume.gain.exponentialRampToValueAtTime(0.0001, at + seconds - 0.05)
  oscillator.connect(volume).connect(audio.destination)
  oscillator.start(at)
  oscillator.stop(at + seconds)
}
