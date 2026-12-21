/** Headers of the web app's pages: what a page may load, and from where. */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { secureHeaders } from 'hono/secure-headers'
import { config } from '../config'

/** Every script written into the pages of the build, by its hash: those run, and no other inline script does. */
export function inlineScriptHashes(root: string): string[] {
  const hashes = new Set<string>()
  for (const name of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!name.endsWith('.html')) continue
    for (const [, attributes, code] of readFileSync(join(root, name), 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      // Data is not run, so it needs no leave.
      if (!code || /\bsrc=/.test(attributes!) || /type="application\/json"/.test(attributes!)) continue
      hashes.add(`'sha256-${createHash('sha256').update(code).digest('base64')}'`)
    }
  }
  return [...hashes].sort()
}

/**
 * Everything comes from the app's own address: a script that got into a page somehow would have
 * nowhere to come from and nowhere to send what it finds.
 */
export function webHeaders(root: string) {
  return secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", ...inlineScriptHashes(root)],
      // Components set widths and colours through style attributes.
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      workerSrc: ["'self'"],
      manifestSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"]
    },
    xFrameOptions: 'DENY',
    referrerPolicy: 'no-referrer',
    // The camera is for scanning barcodes, later, and the place for finding shops nearby, when the
    // person asks for it; nothing else is ever asked for.
    permissionsPolicy: { camera: ['self'], microphone: [], geolocation: ['self'], payment: [], usb: [] },
    // Only over HTTPS does it mean anything, and only there must it not be missing.
    strictTransportSecurity: config.publicUrl.startsWith('https://') ? 'max-age=31536000; includeSubDomains' : false
  })
}
