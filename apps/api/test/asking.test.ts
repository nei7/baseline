/** A site is believed for its certificate, also where it leaves out a part of what shows that it can be. */
import { type Server, createServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import { getCACertificates, setDefaultCACertificates } from 'node:tls'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asked } from '../src/http/asking'
import { certified } from './setup/certificates'

const root = certified('Made-up root')
const between = certified('Made-up authority', { by: root })
const own = certified('Made-up shop', { by: between, host: 'localhost' })
const trusted = getCACertificates('default')

let server: Server
let address: string
beforeAll(async () => {
  // It sends its own certificate only, as e-spar.com.pl does.
  server = createServer({ key: own.privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: own.certificate }, (_, answer) => answer.end('chleb'))
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve))
  address = `https://localhost:${(server.address() as AddressInfo).port}/`
})
afterAll(() => {
  setDefaultCACertificates(trusted)
  server.closeAllConnections()
  server.close()
})

const asking = (certificate?: string) => asked(['localhost'], 0, certificate)(address)

describe('a site that does not send the certificate its own is signed with', () => {
  it('is not believed when that one leads to nobody this computer trusts', async () => {
    await expect(asking()).rejects.toThrow('unable to verify the first certificate')
    await expect(asking(between.certificate)).rejects.toThrow('unable to get issuer certificate')
  })

  it('is believed with it, and only with it, when it leads to one', async () => {
    setDefaultCACertificates([...trusted, root.certificate])
    expect(await asking(between.certificate)).toBe('chleb')
    await expect(asking()).rejects.toThrow('unable to verify the first certificate')
    // One of the same name, which has signed nothing.
    await expect(asking(certified('Made-up authority', { by: root }).certificate)).rejects.toThrow('certificate signature failure')
  })
})
