/**
 * The data folder of this server, which is not in the repository: small photographs of the
 * products of the shops, and what their makers say of them (maker-file.ts). The shops let their
 * content be kept for one's own use, not passed on. The products themselves are in the database (store.ts).
 */
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { config } from '../config'
import { type ShopProduct, keyOf } from './facts'

let folder: string = config.dataDir

/** Tests keep a folder of their own. null: back to the real one. */
export function useDataFolder(path: string | null): void {
  folder = path ?? config.dataDir
}

/** A file of the data folder. */
export const inDataFolder = (name: string): string => resolve(folder, name)
const picturesPath = () => inDataFolder('shop-pictures')

/** Put in place whole, so that nobody reads half of it. */
export function writeWhole(path: string, content: unknown): void {
  mkdirSync(folder, { recursive: true })
  const next = `${path}.new`
  writeFileSync(next, `${JSON.stringify(content)}\n`)
  renameSync(next, path)
}

const pictureFile = (key: string) => resolve(picturesPath(), `${key}.webp`)

export function writePicture(product: Pick<ShopProduct, 'chain' | 'id'>, webp: Buffer): void {
  mkdirSync(picturesPath(), { recursive: true })
  writeFileSync(pictureFile(keyOf(product)), webp)
}

/** By the key of the product. null when it has none, or its file is gone. */
export const readPicture = (key: string): Promise<Buffer | null> => readFile(pictureFile(key)).catch(() => null)

/** Takes away the photographs of these products. */
export const forgetPictures = (keys: readonly string[]): void => keys.forEach((key) => rmSync(pictureFile(key), { force: true }))

/** Takes away the photographs of a chain, by its plain name, that are of none of these products. */
export function forgetPicturesOf(chain: string, kept: ReadonlySet<string>): void {
  if (!existsSync(picturesPath())) return
  for (const name of readdirSync(picturesPath())) {
    const key = /^([a-z0-9]+)-[\w-]+(?=\.webp$)/.exec(name)
    if (key?.[1] === chain && !kept.has(key[0])) rmSync(resolve(picturesPath(), name))
  }
}
