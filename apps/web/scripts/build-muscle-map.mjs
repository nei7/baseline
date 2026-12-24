/**
 * Draws public/muscles: a body from the front and from the back, and each muscle of the app on it as a
 * layer of the same size, and so is each part of the muscles that have parts. Every file says only where the ink is; the app gives it a colour.
 * Needs ImageMagick 7 (`magick`).
 *
 *   git clone --depth 1 https://github.com/melihcolpan/MuscleMap /tmp/musclemap
 *   node scripts/build-muscle-map.mjs /tmp/musclemap
 *
 * The outlines are from MuscleMap (MIT), which took most of them from react-native-body-highlighter (MIT).
 * Both notices are in public/muscles/LICENSE.txt and have to stay next to the files.
 * Which muscle is seen from which side is written in packages/shared/src/content/muscle-map.ts.
 * The result is committed; `pnpm mobile:sync` copies it to the mobile app.
 */
import { execFile } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const [clone] = process.argv.slice(2)
if (!clone) {
  console.error('usage: build-muscle-map.mjs <clone of melihcolpan/MuscleMap>')
  process.exit(2)
}
const out = resolve(import.meta.dirname, '../public/muscles')

/** Twice the size it is drawn in, so that edges stay smooth when it is made smaller. */
const VIEW = { front: '0 95 727 1280', back: '718 95 727 1280' }
const WIDTH = 400
const HEIGHT = 704

/** The outlines of one side by name, first those of the left half of the body, then those of the right. */
async function outlines(side) {
  const text = await readFile(resolve(clone, `Sources/MuscleMap/Data/Male${side === 'front' ? 'Front' : 'Back'}Paths.swift`), 'utf8')
  return Object.fromEntries(text.split(/slug: \./).slice(1).map((part) => {
    const name = part.match(/^\w+/)[0]
    const list = key => [...(part.match(new RegExp(`${key}: \\[([^\\]]*)\\]`))?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(match => match[1])
    return [name, { common: list('common'), left: list('left'), right: list('right') }]
  }))
}

const all = shape => [...shape.common, ...shape.left, ...shape.right]
/** One outline of each half of the body. */
const pair = (shape, at) => [shape.left[at], shape.right[at]]

const LAYERS = {
  front: body => ({
    chest: all(body.chest),
    shoulders: all(body.deltoids),
    triceps: all(body.triceps),
    traps: all(body.trapezius),
    biceps: all(body.biceps),
    forearms: all(body.forearm),
    abdominals: [...all(body.abs), ...all(body.obliques)],
    quadriceps: all(body.quadriceps),
    adductors: all(body.adductors),
    calves: all(body.calves),
    neck: all(body.neck)
  }),
  back: body => ({
    shoulders: all(body.deltoids),
    triceps: all(body.triceps),
    lats: all(body.upperBack),
    middle_back: [...all(body.rhomboids), ...all(body.lowerTrapezius)],
    traps: all(body.upperTrapezius),
    forearms: all(body.forearm),
    lower_back: all(body.lowerBack),
    glutes: pair(body.gluteal, 1),
    abductors: pair(body.gluteal, 0),
    hamstrings: all(body.hamstring),
    adductors: all(body.adductors),
    calves: all(body.calves),
    neck: all(body.neck)
  })
}
/**
 * The parts of the large muscles (domain/muscles.ts). Most have an outline of their own; the rest are cut
 * out of the whole muscle, `within` being rectangles [x, y, width, height] of the drawing.
 */
const PARTS = {
  front: body => ({
    upper_chest: { paths: all(body.chest), within: [[160, 300, 420, 52]] },
    mid_chest: { paths: all(body.chest), within: [[160, 352, 420, 43]] },
    lower_chest: { paths: all(body.chest), within: [[160, 395, 420, 60]] },
    front_delts: { paths: all(body.frontDeltoid) },
    side_delts: { paths: all(body.deltoids), within: [[160, 280, 71, 140], [497, 280, 80, 140]] },
    upper_traps: { paths: all(body.upperTrapezius) },
    upper_abs: { paths: all(body.upperAbs) },
    lower_abs: { paths: all(body.lowerAbs) },
    obliques: { paths: all(body.obliques) }
  }),
  back: body => ({
    rear_delts: { paths: all(body.rearDeltoid) },
    upper_traps: { paths: all(body.upperTrapezius) },
    lower_traps: { paths: all(body.lowerTrapezius) }
  })
}
/** Parts drawn again in more detail, over the one they belong to. */
const DETAILS = ['rhomboids', 'upperTrapezius', 'lowerTrapezius', 'rearDeltoid', 'frontDeltoid', 'upperChest', 'lowerChest', 'innerQuad', 'outerQuad', 'upperAbs', 'lowerAbs', 'hipFlexors', 'serratus']

async function draw(name, side, paths, within) {
  const clip = within ? `<clipPath id="within">${within.map(([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`).join('')}</clipPath>` : ''
  const shape = `<g${within ? ' clip-path="url(#within)"' : ''}>${paths.map(d => `<path d="${d}"/>`).join('')}</g>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH * 2}" height="${HEIGHT * 2}" viewBox="${VIEW[side]}">${clip}${shape}</svg>`
  const magick = run('magick', [
    '-background', 'none', 'svg:-', '-resize', `${WIDTH}x${HEIGHT}!`, '-alpha', 'extract', '+dither', '-posterize', '8',
    '-background', 'black', '-alpha', 'shape', '-strip', '-define', 'webp:lossless=true', '-define', 'webp:method=6', resolve(out, `${name}-${side}.webp`)
  ], { env: { ...process.env, MAGICK_THREAD_LIMIT: '1' } })
  magick.child.stdin.end(svg)
  await magick
}

await mkdir(out, { recursive: true })
for (const side of ['front', 'back']) {
  const body = await outlines(side)
  await draw('body', side, Object.entries(body).filter(([name]) => !DETAILS.includes(name)).flatMap(([, shape]) => all(shape)))
  for (const [muscle, paths] of Object.entries(LAYERS[side](body))) {
    if (paths.length === 0 || paths.includes(undefined)) throw new Error(`${muscle} has no outline from the ${side}`)
    await draw(muscle, side, paths)
  }
  for (const [part, { paths, within }] of Object.entries(PARTS[side](body))) await draw(part, side, paths, within)
}
