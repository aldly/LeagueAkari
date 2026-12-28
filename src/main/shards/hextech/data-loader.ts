import {
  type Archive,
  type Snapshot,
  type SyncEntry,
  repositoryPattern
} from '@shared/shards/hextech'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { z } from 'zod'

import type { AkariLogger } from '../logger-factory'
import {
  ORIGINS,
  buildSnapshot,
  decodeSnapshot,
  digest,
  download,
  encodeSnapshot,
  isNewer,
  keepPopularity,
  pickRateURL,
  readManifest,
  readPopularity
} from './data-source'
import { HextechLibrary, type PriorPeriod } from './library'

const descriptor = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.int().positive().max(4_000_000),
  license: z.literal('CC BY-NC 4.0'),
  patch: z.string(),
  seq: z.int(),
  digest: z.string(),
  asOf: z.string(),
  popularity: z.object({ asOf: z.iso.date() }).optional()
})

export async function readPack<T>(folder: string, file: string): Promise<T> {
  const raw = await readFile(join(folder, file + '.gz'))
  return JSON.parse(gunzipSync(raw, { maxOutputLength: 16_000_000 }).toString())
}

async function fetchRevision(folder: string, signal: AbortSignal, current: Snapshot) {
  const bytes = await download(folder + 'revision.json', 8192, signal)
  const info = descriptor.parse(JSON.parse(bytes.toString()))
  if (!isNewer(info, current)) return null
  const archive = await download(folder + 'statistics.gz', info.bytes, signal)
  if (archive.length !== info.bytes || digest(archive) !== info.sha256) throw new Error('integrity')
  const data = decodeSnapshot(archive)
  if (
    info.digest !== data.digest ||
    info.asOf !== data.asOf ||
    info.patch !== data.patch ||
    info.seq !== data.seq
  )
    throw new Error('integrity')
  if (info.popularity?.asOf !== data.popularity?.asOf) throw new Error('integrity')
  return keepPopularity(data, current)
}

export async function retrieveData(
  current: Snapshot,
  repository: string,
  signal: AbortSignal,
  report: (source: NonNullable<SyncEntry['source']>) => void
) {
  if (!repositoryPattern.test(repository)) throw new Error('integrity')
  if (repository) {
    report('release')
    return fetchRevision(
      'https://raw.githubusercontent.com/' + repository + '/hextech-data/',
      signal,
      current
    )
  }

  const get = (url: string, limit: number) => download(url, limit, signal)
  for (const source of ['github', 'mirror'] as const) {
    signal.throwIfAborted()
    report(source)
    const base = ORIGINS[source]
    try {
      const manifest = readManifest(await get(base + 'latest.json', 250000))
      if (!isNewer({ ...manifest, asOf: manifest.snapshot_at }, current)) {
        try {
          const popularity = readPopularity(await get(pickRateURL(current.patch), 600_000), current)
          return popularity.asOf > (current.popularity?.asOf ?? '')
            ? { ...current, popularity }
            : null
        } catch {
          signal.throwIfAborted()
          return null
        }
      }
      const data = await buildSnapshot(base, manifest, get)
      if (digest(await get(base + 'latest.json', 250000)) !== manifest.digest)
        throw new Error('integrity')
      return keepPopularity(data, current)
    } catch (error) {
      if (
        source === 'mirror' ||
        error instanceof z.ZodError ||
        error instanceof SyntaxError ||
        (error instanceof Error && ['integrity', 'outdated'].includes(error.message))
      )
        throw error
    }
  }
  throw new Error('transport')
}

export class DataLoader {
  private _archive: Archive
  private _current: HextechLibrary
  private _icons?: Promise<Record<string, [string, string]>>
  constructor(
    private readonly _assets: string,
    private readonly _cache: string,
    private readonly _logger: AkariLogger
  ) {}

  get library() {
    return this._current
  }

  async load() {
    const [pack, guideData, prior, info] = await Promise.all([
      readFile(join(this._assets, 'statistics.gz')),
      readPack<Archive>(this._assets, 'guides'),
      readPack<PriorPeriod>(this._assets, 'previous'),
      readFile(join(this._assets, 'revision.json'), 'utf8')
    ])
    if (descriptor.parse(JSON.parse(info)).sha256 !== digest(pack)) throw new Error('integrity')
    this._archive = guideData
    this._current = new HextechLibrary(decodeSnapshot(pack), guideData, prior)
    for (const name of ['previous', 'current']) {
      try {
        const bytes = await readFile(join(this._cache, name + '.gz'))
        const data = decodeSnapshot(bytes)
        if (isNewer(data, this._current.snapshot))
          this._current = this._withReference(keepPopularity(data, this._current.snapshot))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
          this._logger.warn('Skipping invalid or older Hextech cache', name)
      }
    }
    return this._current
  }

  private _withReference(data: Snapshot) {
    const prior =
      Date.parse(this._current.snapshot.asOf) <= Date.parse(data.start)
        ? this._current.snapshot
        : this._current.prior
    return new HextechLibrary(data, this._archive, prior)
  }

  async activate(data: Snapshot, signal: AbortSignal) {
    const next = this._withReference(data)
    const temporary = join(this._cache, 'pending.gz')
    await mkdir(this._cache, { recursive: true })
    try {
      // The current file stays intact until the complete replacement has been verified.
      const bytes = encodeSnapshot(data)
      await writeFile(temporary, bytes, { signal })
      if (digest(await readFile(temporary)) !== digest(bytes)) throw new Error('storage')
      if (next.prior === this._current.snapshot) {
        await writeFile(join(this._cache, 'previous.gz'), encodeSnapshot(this._current.snapshot), {
          signal
        })
      }
      signal.throwIfAborted()
      await rename(temporary, join(this._cache, 'current.gz'))
      this._current = next
      return next
    } finally {
      await rm(temporary, { force: true }).catch(() => {})
    }
  }

  async icon(uri: string) {
    const match = /^([ahi])([1-9]\d{0,7})(?:\?.*)?$/.exec(uri)
    if (!match || !this._current) return new Response(null, { status: 404 })
    const [, type, key] = match
    const { heroes, augments, items } = this._current.catalog
    const path = (type === 'h' ? heroes : type === 'a' ? augments : items)[+key]?.icon
    if (!path) return new Response(null, { status: 404 })
    this._icons ??= readPack<Record<string, [string, string]>>(this._assets, 'icons').catch(
      () => ({})
    )
    const pair = (await this._icons)[type + key]
    if (!pair || pair[0] !== path) return new Response(null, { status: 404 })
    const bytes = Buffer.from(pair[1], 'base64')
    return new Response(bytes, {
      headers: {
        'Content-Type': bytes[0] === 255 ? 'image/jpeg' : 'image/png',
        'Cache-Control': 'max-age=86400'
      }
    })
  }
}
