import { type Archive, type Snapshot } from '@shared/shards/hextech'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'

import type { AkariLogger } from '../logger-factory'
import { DataLoader } from './data-loader'
import {
  decodeSnapshot,
  encodeSnapshot,
  isNewer,
  keepPopularity,
  readPopularity
} from './data-source'
import { HextechLibrary } from './library'

const empty: Archive = { guides: [], events: {}, festivals: [] }

function snapshot(): Snapshot {
  const hero = {
    name: '测试',
    title: '测试',
    alias: 'Test',
    keywords: '',
    games: 10000,
    wins: 5000,
    icon: ''
  }
  const augment = { name: '强化', icon: '', tier: 'gold' as const, internal: 'test', effect: '' }
  const gear = { main: [10], alternatives: [], conditional: [] }
  return {
    schema: 1,
    patch: '16.24',
    seq: 2,
    start: '2026-12-10T00:00:00Z',
    asOf: '2026-12-20T00:00:00Z',
    matches: 2000,
    digest: '0'.repeat(64),
    heroes: { 1: hero, 2: { ...hero, alias: 'Other' } },
    augments: {
      1: augment,
      2: { ...augment, name: '强化二', internal: 'second' },
      3: { ...augment, name: '小样本', internal: 'small' }
    },
    counts: {
      1: { 1: [3000, 1800], 2: [4000, 1800], 3: [1, 1] },
      2: { 1: [4000, 2000], 2: [5000, 2600] }
    },
    items: { 10: { name: '物品', icon: '' } },
    equipment: { 1: gear, 2: gear }
  }
}

describe('statistics from disjoint populations', () => {
  it('uses the other same-tier options and other champions as distinct comparison groups', () => {
    const library = new HextechLibrary(snapshot(), empty)
    const book = library.book(1)!
    expect(book.rows[1]).toMatchObject({
      games: 3000,
      win: 0.6,
      rank: 1,
      pool: 2,
      globalHold: 0.35
    })
    expect(book.rows[1].heroDiff).toBeCloseTo(0.1)
    expect(book.rows[1].tierDiff).toBeCloseTo(0.15)
    expect(book.rows[3]).toMatchObject({ heroDiff: null, tierDiff: null, pool: 3 })
    expect(book.guides[0].core).toEqual([1, 2])
    expect(library.book(99)).toBeNull()
  })

  it('keeps prior measurements separate and skips overlapping windows or renamed augments', () => {
    const prior = snapshot()
    prior.patch = '16.23'
    expect(new HextechLibrary(snapshot(), empty, prior).book(1)?.rows[1].prior).toBeUndefined()
    prior.asOf = '2026-12-10T00:00:00Z'
    prior.start = '2026-12-01T00:00:00Z'
    prior.augments[2].name = '过期'
    prior.counts[1][1] = [6000, 3000]
    const book = new HextechLibrary(snapshot(), empty, prior).book(1)!
    expect(book.rows[1]).toMatchObject({ games: 3000, win: 0.6, prior: { games: 6000, win: 0.5 } })
    expect(book.rows[2].prior).toBeUndefined()
  })

  it('matches an independent pick-rate list by patch, name and tier and drops duplicates', () => {
    const feed = {
      schemaVersion: 1,
      source: 'https://arammayhem.com/data/',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      meta: { patch: '26.24', statsDate: '2026-12-22' },
      rows: ['强化', '强化二', '强化二', '小样本'].map((name, i) => ({
        name: { 'zh-CN': name },
        rarity: i === 3 ? 'silver' : 'gold',
        pickRate: 30 - i,
        pickRateRank: i + 1,
        retiredPatch: null
      }))
    }
    const get = () => readPopularity(Buffer.from(JSON.stringify(feed)), snapshot())
    expect(get().rows).toEqual({ 1: { pickRate: 30, rank: 1 } })
    feed.meta.patch = '26.23'
    expect(get).toThrow()
  })
})

describe('update and offline fallback', () => {
  it('refreshes independent pick rates within a batch and only carries them across matching identities', () => {
    const current = snapshot()
    current.popularity = {
      patch: '26.24',
      asOf: '2026-12-22',
      rows: { 1: { pickRate: 12, rank: 1 }, 2: { pickRate: 10, rank: 2 } }
    }
    expect(isNewer({ ...current, popularity: { asOf: '2026-12-23' } }, current)).toBe(true)
    expect(isNewer({ ...current, popularity: { asOf: '2026-12-20' } }, current)).toBe(false)
    const next = snapshot()
    next.augments[2].tier = 'silver'
    expect(keepPopularity(next, current).popularity?.rows).toEqual({ 1: { pickRate: 12, rank: 1 } })
    expect(keepPopularity({ ...next, patch: '17.1' }, current).popularity).toBeUndefined()
    expect(next.popularity).toBeUndefined()
  })

  it('guards totals, wins, item references and ordering across patch rollovers', () => {
    const source = snapshot()
    expect(decodeSnapshot(encodeSnapshot(source))).toEqual(source)
    const changed = { ...source, digest: '2'.repeat(64) }
    expect(isNewer(source, source)).toBe(false)
    expect(
      isNewer({ ...changed, patch: '17.1', seq: 1, asOf: '2027-01-01T00:00:00Z' }, source)
    ).toBe(true)
    expect(() => isNewer({ ...changed, seq: 1 }, source)).toThrow('outdated')
    expect(() => isNewer({ ...changed, patch: '16.23', seq: 3 }, source)).toThrow('outdated')
    expect(() => decodeSnapshot(gzipSync(JSON.stringify({ ...source, matches: 17 })))).toThrow(
      'integrity'
    )
    expect(() => decodeSnapshot(gzipSync(JSON.stringify({ ...source, items: {} })))).toThrow(
      'integrity'
    )
    source.counts[1][2] = [4000, 4510]
    expect(() => decodeSnapshot(gzipSync(JSON.stringify(source)))).toThrow('integrity')
  })

  it('can start with a broken user cache, load local icons and retain the old snapshot on abort', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'akari-hextech-'))
    try {
      const logger = { warn: vi.fn() } as unknown as AkariLogger
      const assets = resolve('resources/hextech')
      await writeFile(join(directory, 'current.gz'), 'damaged')
      const loader = new DataLoader(assets, directory, logger)
      const library = await loader.load()
      expect(logger.warn).toHaveBeenCalled()
      expect(library.archive.guides.length).toBeGreaterThan(0)
      const key = Object.keys(library.catalog.heroes)[0]
      expect((await loader.icon('h' + key + '?v=123')).status).toBe(200)
      expect((await loader.icon('../h' + key)).status).toBe(404)
      const next = { ...library.snapshot, seq: library.catalog.seq + 1, digest: 'e'.repeat(64) }
      await expect(loader.activate(next, AbortSignal.abort())).rejects.toBeDefined()
      expect(loader.library).toBe(library)
      expect(await readFile(join(directory, 'current.gz'), 'utf8')).toBe('damaged')
      await loader.activate(next, new AbortController().signal)
      const loaded = await new DataLoader(assets, directory, logger).load()
      expect(loaded.catalog.digest).toBe(next.digest)
    } finally {
      await rm(directory, { force: true, recursive: true })
    }
  })
})
