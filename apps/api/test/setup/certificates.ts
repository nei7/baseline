/** Certificates made up for one test run, so that no key has to stand in the repository and none runs out. */
import { type KeyObject, generateKeyPairSync, randomBytes, sign } from 'node:crypto'

/** One value of ASN.1, the way certificates are written. */
function value(tag: number, ...parts: Buffer[]): Buffer {
  const content = Buffer.concat(parts)
  const size = content.length < 128 ? [content.length] : content.length < 256 ? [0x81, content.length] : [0x82, content.length >> 8, content.length & 255]
  return Buffer.concat([Buffer.from([tag, ...size]), content])
}
const list = (...parts: Buffer[]) => value(0x30, ...parts)
const named = (hex: string) => value(0x06, Buffer.from(hex, 'hex'))
const [COMMON_NAME, OF_AUTHORITY, OF_HOSTS, ECDSA_WITH_SHA256] = ['550403', '551d13', '551d11', '2a8648ce3d040302'].map(named) as [Buffer, Buffer, Buffer, Buffer]
const TRUE = value(0x01, Buffer.from([0xff]))
const DAY_MS = 86_400_000

const person = (name: string) => list(value(0x31, list(COMMON_NAME, value(0x0c, Buffer.from(name)))))
const moment = (at: number) => value(0x17, Buffer.from(`${new Date(at).toISOString().replace(/\D/g, '').slice(2, 14)}Z`))

export interface Certified {
  name: string
  privateKey: KeyObject
  /** As text (PEM). */
  certificate: string
}

/** One for a host, or for somebody who signs others. Without `by` it is signed by itself. */
export function certified(name: string, { by, host }: { by?: Certified, host?: string } = {}): Certified {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const says = host ? list(OF_HOSTS, value(0x04, list(value(0x82, Buffer.from(host))))) : list(OF_AUTHORITY, TRUE, value(0x04, list(TRUE)))
  const content = list(
    value(0xa0, value(0x02, Buffer.from([2]))),
    value(0x02, Buffer.from([1, ...randomBytes(8)])),
    list(ECDSA_WITH_SHA256),
    person(by?.name ?? name),
    list(moment(Date.now() - DAY_MS), moment(Date.now() + DAY_MS)),
    person(name),
    publicKey.export({ type: 'spki', format: 'der' }),
    value(0xa3, list(says))
  )
  const signature = value(0x03, Buffer.from([0]), sign('sha256', content, by?.privateKey ?? privateKey))
  const lines = list(content, list(ECDSA_WITH_SHA256), signature).toString('base64').match(/.{1,64}/g)!
  return { name, privateKey, certificate: ['-----BEGIN CERTIFICATE-----', ...lines, '-----END CERTIFICATE-----', ''].join('\n') }
}
