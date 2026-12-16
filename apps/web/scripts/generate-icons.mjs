/**
 * Draws the app icons and writes them as PNG files, with nothing but Node: no image library, so it
 * runs the same on NixOS, in Docker and in CI. Run it with `pnpm --filter @baseline/web icons`
 * after changing the mark; the results are committed.
 *
 * The mark: three bars rising from a line. The line is the baseline, the bars are the days.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../public')

const BACKGROUND = [15, 118, 110] // teal-700
const MARK = [255, 255, 255]

/** Signed distance to a rounded rectangle; negative inside. All units are fractions of the icon. */
function roundedRect(x, y, left, top, right, bottom, radius) {
  const cx = (left + right) / 2
  const cy = (top + bottom) / 2
  const dx = Math.abs(x - cx) - ((right - left) / 2 - radius)
  const dy = Math.abs(y - cy) - ((bottom - top) / 2 - radius)
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius
}

/**
 * @param inset how far the mark is pulled in. A maskable icon may be cropped to a circle, so its
 *              mark stays within the middle 80%.
 * @param corner radius of the background; 0 fills the square (the platform rounds it itself).
 */
function markAt(x, y, inset) {
  const scale = 1 - 2 * inset
  const u = (x - inset) / scale
  const v = (y - inset) / scale
  const shapes = [
    // the line
    roundedRect(u, v, 0.2, 0.74, 0.8, 0.8, 0.03),
    // the bars
    roundedRect(u, v, 0.24, 0.5, 0.36, 0.68, 0.035),
    roundedRect(u, v, 0.44, 0.38, 0.56, 0.68, 0.035),
    roundedRect(u, v, 0.64, 0.24, 0.76, 0.68, 0.035)
  ]
  return Math.min(...shapes) * scale
}

function draw(size, { inset = 0, corner = 0.22 } = {}) {
  const pixels = Buffer.alloc(size * size * 4)
  const edge = 1 / size // one pixel, the width of the anti-aliased border
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size
      const y = (py + 0.5) / size
      const coverage = distance => Math.min(1, Math.max(0, 0.5 - distance / edge))
      const background = corner === 0 ? 1 : coverage(roundedRect(x, y, 0, 0, 1, 1, corner))
      const mark = coverage(markAt(x, y, inset))
      const offset = (py * size + px) * 4
      for (let channel = 0; channel < 3; channel++) {
        pixels[offset + channel] = Math.round(BACKGROUND[channel] * (1 - mark) + MARK[channel] * mark)
      }
      pixels[offset + 3] = Math.round(background * 255)
    }
  }
  return pixels
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function png(size, pixels) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // RGBA
  // Each row starts with a filter byte; 0 = none.
  const rows = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const files = [
  ['pwa/icon-192.png', 192, {}],
  ['pwa/icon-512.png', 512, {}],
  // Cropped by the launcher to its own shape: no corners of our own, and the mark kept in the safe zone.
  ['pwa/maskable-512.png', 512, { inset: 0.14, corner: 0 }],
  // iOS rounds the corners itself and shows transparency as black.
  ['pwa/apple-touch-icon.png', 180, { inset: 0.06, corner: 0 }]
]

mkdirSync(resolve(OUT, 'pwa'), { recursive: true })
for (const [name, size, options] of files) {
  writeFileSync(resolve(OUT, name), png(size, draw(size, options)))
  console.log(`${name} (${size}x${size})`)
}

const [r, g, b] = BACKGROUND
writeFileSync(
  resolve(OUT, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="22" fill="rgb(${r} ${g} ${b})"/>
  <g fill="#fff">
    <rect x="20" y="74" width="60" height="6" rx="3"/>
    <rect x="24" y="50" width="12" height="18" rx="3.5"/>
    <rect x="44" y="38" width="12" height="30" rx="3.5"/>
    <rect x="64" y="24" width="12" height="44" rx="3.5"/>
  </g>
</svg>
`
)
console.log('favicon.svg')
