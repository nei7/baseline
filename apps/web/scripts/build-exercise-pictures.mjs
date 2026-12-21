/**
 * Draws public/exercises: where each exercise starts and where it ends, as black lines on nothing,
 * so that one file serves the light and the dark theme. Needs ImageMagick 7 (`magick`).
 *
 *   git clone --depth 1 https://github.com/everkinetic/data /tmp/everkinetic
 *   git clone --depth 1 https://github.com/bryllim/workout-guide /tmp/workout-guide
 *   node scripts/build-exercise-pictures.mjs /tmp/everkinetic /tmp/workout-guide
 *
 * Both sets are CC BY-SA 4.0, and so is what is made of them here: the app names the authors and the
 * licence under the drawings. Changed here: recoloured, cropped, made smaller.
 *
 * Every pair below was looked at next to the exercise it is used for. A drawing of something similar
 * (a pull-up helped by a machine instead of a band) is left out: no picture is better than a wrong one.
 * Which exercise uses which drawing is written in packages/shared/src/content/exercise-guides.ts.
 * The result is committed; `pnpm mobile:sync` copies it to the mobile app. Nothing is removed here:
 * a test names the files no exercise uses any more.
 */
import { execFile } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const SIZE = 440

/** Everkinetic: the number of the exercise. `up` starts relaxed and ends tense, `down` the other way round. */
const up = number => ({ everkinetic: number, poses: ['relaxation', 'tension'] })
const down = number => ({ everkinetic: number, poses: ['tension', 'relaxation'] })
/** Workout Guide: the name of the exercise there, and its frames in the order of the movement. */
const frames = (name, ...poses) => ({ guide: name, poses })

const DRAWINGS = {
  'bench-press': down('0042'),
  'incline-bench-press': down('0043'),
  'decline-bench-press': down('0051'),
  'wide-bench-press': down('0082'),
  'close-bench-press': down('0049'),
  'dumbbell-bench-press': down('0055'),
  'incline-dumbbell-press': down('0080'),
  'decline-dumbbell-press': down('0052'),
  'machine-chest-press': up('0066'),
  'smith-bench-press': down('0078'),
  'dumbbell-fly': down('0056'),
  'incline-dumbbell-fly': down('0062'),
  'pec-deck': frames('pec-deck', 1, 3),
  'cable-crossover': up('0048'),
  'push-up': down('0077'),
  'wide-push-up': frames('wide-push-up', 1, 3),
  'close-push-up': down('0188'),
  'feet-elevated-push-up': down('0075'),
  'incline-push-up': frames('incline-push-up', 1, 3),
  'dip': down('0054'),
  'bench-dip': down('0162'),
  'machine-dip': up('0171'),
  'pull-up': up('0087'),
  'chin-up': frames('chin-up', 3, 1),
  'weighted-pull-up': frames('weighted-pull-up', 3, 1),
  'wide-pulldown': frames('wide-grip-lat-pulldown', 3, 1),
  'underhand-pulldown': up('0093'),
  'v-bar-pulldown': up('0096'),
  'straight-arm-pulldown': up('0092'),
  'barbell-row': frames('barbell-row', 3, 1),
  'reverse-barbell-row': up('0026'),
  'one-arm-dumbbell-row': frames('one-arm-dumbbell-row', 3, 1),
  'dumbbell-row': frames('dumbbell-bent-over-row', 3, 1),
  'supported-t-bar-row': frames('chest-supported-row', 3, 1),
  'seated-cable-row': up('0025'),
  't-bar-row': up('0029'),
  'inverted-row': up('0086'),
  'face-pull': frames('face-pull', 3, 1),
  'barbell-shrug': up('0030'),
  'dumbbell-shrug': up('0005'),
  'upright-row': up('0014'),
  'back-extension': down('0103'),
  'good-morning': up('0101'),
  'deadlift': frames('deadlift', 3, 1),
  'sumo-deadlift': frames('sumo-deadlift', 1, 3),
  'romanian-deadlift': frames('romanian-deadlift', 1, 3),
  'trap-bar-deadlift': frames('trap-bar-deadlift', 1, 3),
  'rack-pull': frames('rack-pull', 3, 1),
  'overhead-press': frames('overhead-press', 3, 1),
  'seated-barbell-press': up('0004'),
  'push-press': frames('push-press', 3, 1),
  'seated-dumbbell-press': frames('seated-dumbbell-press', 3, 1),
  'standing-dumbbell-press': frames('standing-dumbbell-press', 3, 1),
  'machine-shoulder-press': frames('machine-shoulder-press', 3, 1),
  'lateral-raise': up('0018'),
  'front-raise': up('0033'),
  'plate-raise': frames('plate-front-raise', 3, 1),
  'prone-reverse-fly': up('0023'),
  'reverse-pec-deck': frames('reverse-pec-deck', 3, 1),
  'cable-reverse-fly': frames('cable-rear-delt-fly', 3, 1),
  'handstand-push-up': frames('wall-handstand-push-up', 3, 1),
  'barbell-curl': up('0211'),
  'ez-bar-curl': up('0226'),
  'reverse-curl': frames('reverse-curl', 1, 3),
  'dumbbell-curl': up('0224'),
  'alternate-dumbbell-curl': up('0223'),
  'hammer-curl': up('0227'),
  'incline-curl': frames('incline-dumbbell-curl', 3, 1),
  'concentration-curl': up('0220'),
  'preacher-curl': up('0239'),
  'machine-preacher-curl': up('0236'),
  'machine-curl': up('0253'),
  'cable-curl': up('0212'),
  'rope-hammer-curl': up('0216'),
  'spider-curl': up('0245'),
  'zottman-curl': up('0251'),
  'pushdown': up('0205'),
  'rope-pushdown': up('0206'),
  'v-bar-pushdown': up('0207'),
  'reverse-pushdown': up('0189'),
  'overhead-cable-extension': frames('overhead-tricep-extension', 1, 3),
  'skull-crusher': frames('skull-crusher', 1, 3),
  'lying-triceps-press': down('0183'),
  'standing-triceps-extension': up('0198'),
  'lying-dumbbell-extension': down('0184'),
  'kickback': up('0204'),
  'machine-triceps-extension': up('0210'),
  'squat': frames('squat', 1, 3),
  'front-squat': frames('front-squat', 1, 3),
  'box-squat': down('0133'),
  'goblet-squat': frames('goblet-squat', 3, 1),
  'bodyweight-squat': frames('bodyweight-squat', 3, 1),
  'hack-squat': down('0123'),
  'smith-squat': frames('smith-machine-squat', 1, 3),
  'leg-press': down('0127'),
  'leg-extension': up('0142'),
  'lying-leg-curl': up('0117'),
  'seated-leg-curl': up('0119'),
  'standing-leg-curl': up('0120'),
  'barbell-lunge': up('0114'),
  'dumbbell-lunge': frames('reverse-lunge', 3, 1),
  'bodyweight-lunge': frames('forward-lunge', 3, 1),
  'bulgarian-split-squat': frames('bulgarian-split-squat', 3, 1),
  'step-up': up('0137'),
  'hip-thrust': frames('hip-thrust', 3, 1),
  'pull-through': frames('cable-pull-through', 1, 3),
  'standing-calf-raise': frames('standing-calf-raise', 3, 1),
  'seated-calf-raise': up('0279'),
  'leg-press-calf-raise': up('0273'),
  'hip-abduction': up('0156'),
  'hip-adduction': up('0157'),
  'plank': frames('plank', 1),
  'side-plank': frames('side-plank', 1),
  'crunch': up('0291'),
  'decline-crunch': up('0292'),
  'reverse-crunch': frames('reverse-crunch', 3, 1),
  'cable-crunch': frames('cable-crunch', 3, 1),
  'hanging-leg-raise': frames('hanging-leg-raise', 3, 1),
  'lying-leg-raise': frames('lying-leg-raise', 3, 1),
  'captains-chair': frames('captains-chair-knee-raise', 3, 1),
  'russian-twist': frames('russian-twist', 1, 3),
  'dead-bug': frames('dead-bug', 3, 1),
  'bicycle-crunch': frames('bicycle-crunch', 1, 3)
}

const [everkinetic, guide] = process.argv.slice(2)
if (!everkinetic || !guide) {
  console.error('usage: build-exercise-pictures.mjs <clone of everkinetic/data> <clone of bryllim/workout-guide>')
  process.exit(2)
}
const out = resolve(import.meta.dirname, '../public/exercises')
// Several pictures are made at a time, so each gets one thread.
const magick = args => run('magick', args, { env: { ...process.env, MAGICK_THREAD_LIMIT: '1' } })

/** The frames of Workout Guide share a canvas, so they are cropped to one box and keep their scale. */
async function commonBox(files) {
  const boxes = await Promise.all(files.map(async (file) => {
    const { stdout } = await magick([file, '-alpha', 'extract', '-threshold', '10%', '-format', '%@', 'info:'])
    return stdout.match(/^(\d+)x(\d+)\+(\d+)\+(\d+)/).slice(1).map(Number)
  }))
  const left = Math.min(...boxes.map(box => box[2]))
  const top = Math.min(...boxes.map(box => box[3]))
  const right = Math.max(...boxes.map(box => box[0] + box[2]))
  const bottom = Math.max(...boxes.map(box => box[1] + box[3]))
  return `${right - left}x${bottom - top}+${left}+${top}`
}

async function draw([name, drawing]) {
  const files = drawing.guide
    ? drawing.poses.map(frame => resolve(guide, `packages/workout-guide/assets/${drawing.guide}/frame-${frame}.png`))
    : drawing.poses.map(pose => resolve(everkinetic, `dist/png/${drawing.everkinetic}-${pose}.png`))
  // Either way the lines become white on black, which is then read as how opaque the black ink is.
  const lines = drawing.guide
    ? ['-alpha', 'extract', '-crop', await commonBox(files), '+repage']
    : ['-background', 'white', '-alpha', 'remove', '-colorspace', 'gray', '-negate', '-trim', '+repage']
  await Promise.all(files.map((file, at) => magick([
    file, '-strip', ...lines,
    '-resize', `${SIZE}x${SIZE}`, '-background', 'black', '-gravity', 'center', '-extent', `${SIZE}x${SIZE}`,
    '-auto-level', '-level', '15%,85%', '+dither', '-posterize', '8', '-background', 'black', '-alpha', 'shape',
    '-define', 'webp:lossless=true', '-define', 'webp:method=6', resolve(out, `${name}-${at + 1}.webp`)
  ])))
}

await mkdir(out, { recursive: true })
const waiting = Object.entries(DRAWINGS)
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 2) }, async () => {
  for (let next = waiting.shift(); next; next = waiting.shift()) await draw(next)
}))
console.log(`${Object.keys(DRAWINGS).length} drawings in ${out}`)
