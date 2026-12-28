import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import {
  ORIGINS,
  buildSnapshot,
  decodeSnapshot,
  digest,
  download,
  encodeSnapshot,
  keepPopularity,
  readManifest
} from '../src/main/shards/hextech/data-source.ts'
import { stageFeeds } from './hextech-publication.mjs'

// Only public data from aramhex-data and GTIMG is included in a published revision.
const output = resolve(process.argv[2] ?? 'dist/hextech-data')
const local = process.argv[3]
const origin = ORIGINS.github
const parts = new Map()
async function get(url, limit) {
  const file = url.startsWith(origin)
    ? url.slice(origin.length)
    : url.endsWith('hero_list.js')
      ? 'champions.json'
      : url.endsWith('/augments.json')
        ? 'new-picks.json'
        : 'kiwi.json'
  const bytes = local ? await readFile(join(local, file)) : await download(url, limit)
  if (file.startsWith('patches/')) parts.set(file.split('/').at(-1), bytes)
  return bytes
}
const current = () => get(origin + 'latest.json', 250000)
const sourceBytes = await current()
const source = readManifest(sourceBytes)
let data = await buildSnapshot(origin, source, get)
const previous = process.env.HEXTECH_PRIOR_FEED
if (previous) {
  try {
    data = keepPopularity(data, decodeSnapshot(await readFile(join(previous, 'statistics.gz'))))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}
const archive = encodeSnapshot(data)
decodeSnapshot(archive)
if (process.env.HEXTECH_COMPAT_FEEDS === 'true') {
  await stageFeeds({ data, output, local, previous, sourceBytes, parts })
}
if (digest(await current()) !== source.digest) throw new Error('Source changed during processing')
const descriptor = {
  patch: data.patch,
  seq: data.seq,
  asOf: data.asOf,
  digest: data.digest,
  bytes: archive.length,
  sha256: digest(archive),
  license: 'CC BY-NC 4.0',
  source: 'https://github.com/czgreat/aramhex-data',
  terms: 'https://creativecommons.org/licenses/by-nc/4.0/',
  popularity: data.popularity
    ? {
        attribution: 'Data: arammayhem.com',
        source: 'https://arammayhem.com/data/',
        license: 'CC BY 4.0',
        terms: 'https://creativecommons.org/licenses/by/4.0/',
        asOf: data.popularity.asOf,
        patch: data.popularity.patch,
        changes: 'Matched active augment names and rarities to CN IDs. Independent limited sample.'
      }
    : undefined,
  changes:
    'Reduced normal-mode win and holding counts, ranked item suggestions, GTIMG catalog labels and paths.'
}
await mkdir(output, { recursive: true })
await writeFile(join(output, 'statistics.gz'), archive)
await writeFile(join(output, 'revision.json'), JSON.stringify(descriptor, null, 2))
console.log(descriptor, Object.keys(data.heroes).length, Object.keys(data.augments).length)
