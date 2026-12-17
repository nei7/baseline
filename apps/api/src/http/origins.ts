/** Which origins the browser may send changes from: the app's own address and nothing else. */
import { type NetworkInterfaceInfo, networkInterfaces } from 'node:os'
import { config } from '../config'

type Interfaces = NodeJS.Dict<NetworkInterfaceInfo[]>

/**
 * In production that is PUBLIC_URL alone. In development the dev server is also opened from a
 * phone or another computer in the same network, by this computer's address there
 * (http://192.168.1.20:3000), so the same scheme and port on each of its own addresses counts as
 * the app too. Only addresses of this machine: a page elsewhere in the network is still another site.
 */
export function appOrigins(publicUrl: string, production: boolean, interfaces: Interfaces = networkInterfaces()): string[] {
  if (production) return [publicUrl]
  const { protocol, port } = new URL(publicUrl)
  const suffix = port === '' ? '' : `:${port}`
  const own = Object.values(interfaces)
    .flat()
    .filter((address): address is NetworkInterfaceInfo => address !== undefined && !address.internal)
    // Link-local IPv6 needs a zone id, which a browser does not put in an origin.
    .filter((address) => !(address.family === 'IPv6' && address.address.toLowerCase().startsWith('fe80:')))
    .map((address) => `${protocol}//${address.family === 'IPv6' ? `[${address.address}]` : address.address}${suffix}`)
  return [publicUrl, ...new Set(own)]
}

/** Read on every request: the address in the network can change while the dev server runs. */
export const allowedOrigins = (): string[] => appOrigins(config.publicUrl, config.production)

export const isAllowedOrigin = (origin: string): boolean => allowedOrigins().includes(origin)
