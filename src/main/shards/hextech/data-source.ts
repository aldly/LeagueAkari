// This module is also run by scripts/hextech-data.mjs in Node. Keep it independent of Electron.
import type { Catalog, Counts, Popularity, Snapshot } from '@shared/shards/hextech'
import { createHash } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { z } from 'zod'

export const ORIGINS = {
  github: 'https://raw.githubusercontent.com/czgreat/aramhex-data/main/',
  mirror: 'https://cdn.jsdmirror.com/gh/czgreat/aramhex-data@main/'
}
const assetBase = 'https://game.gtimg.cn/images/lol/act/img/'
const endpoints = {
  champions: assetBase + 'js/heroList/hero_list.js',
  kiwi: assetBase + 'js/kiwi/kiwi_augments.json'
}
const sha = z.string().regex(/^[a-f0-9]{64}$/)
const patch = z.string().regex(/^\d{1,3}\.\d{1,3}$/)
const timestamp = z.iso.datetime({ offset: true })
const count = z.int().positive()
const name = z.string().trim().min(1).max(120)
const key = z.string().regex(/^[1-9]\d{0,7}$/)
const tier = z.enum(['prismatic', 'gold', 'silver'])
const icon = z.string().regex(/^(champion|rune|item)\/[a-zA-Z0-9_.-]+\.png$|^$/)
const total = z.object({ games: count, wins: z.int().nonnegative() })
const observed = total
  .extend({ win_rate: z.number().min(0).max(1), low_sample: z.boolean() })
  .refine(
    (row) =>
      row.wins <= row.games &&
      Math.abs(row.win_rate - row.wins / row.games) <= 0.000001 &&
      row.low_sample === row.games < 3000
  )
const table = z.record(key, z.record(key, observed))
const files = z.record(z.string(), z.object({ sha256: sha, size: count.max(12_000_000) }))
const manifest = z.object({
  schema_version: z.literal(1),
  mode: z.literal('normal'),
  patch,
  seq: count,
  snapshot_at: timestamp,
  path: z.string(),
  matches: count,
  files,
  window: z.object({ start: timestamp, end_exclusive: timestamp, periods: z.null().optional() })
})
const metaSchema = z.object({
  mode: z.literal('normal'),
  patch,
  snapshot_at: timestamp,
  license: z.literal('CC BY-NC 4.0'),
  schema_version: z.literal(1),
  low_sample_threshold: z.literal(3000),
  regions: z.array(name).min(1),
  augment_exposure: z.string().min(1),
  builds: z.array(z.string().regex(/^\d+\.\d+\.\d+\.\d+$/)).min(1),
  rarity_check: z.object({ checked_ids: count, mismatches: z.literal(0) }),
  window: z.object({ start: timestamp, end_exclusive: timestamp, periods: z.null().optional() }),
  matches: z.object({ valid: count }),
  files: z.record(z.string(), sha),
  components: z.object({
    equipment_holdings: z
      .object({ updated_this_release: z.boolean(), patch, end_exclusive: timestamp })
      .optional()
  })
})
const gtimgHeroes = z.object({
  version: patch,
  hero: z.array(
    z.object({
      heroId: key,
      alias: z.string().regex(/^[a-zA-Z0-9]+$/),
      keywords: z.string().max(800)
    })
  )
})
const gtimgAugments = z.array(
  z.object({
    augmentID: count,
    name_en: z.string().max(140),
    name_cn: name,
    small_Icon: z.string(),
    tooltip: z
      .string()
      .max(4096)
      .nullish()
      .transform((value) => value ?? '')
  })
)
const snapshotSchema = z.object({
  schema: z.literal(1),
  patch,
  seq: count,
  asOf: timestamp,
  start: timestamp,
  matches: count,
  digest: sha,
  scope: sha.optional(),
  heroes: z.record(
    key,
    total.extend({
      name,
      title: name,
      alias: z.string().max(80),
      keywords: z.string().max(800),
      icon
    })
  ),
  augments: z.record(
    key,
    z.object({ name, icon, tier, effect: z.string().max(4096), internal: z.string().max(140) })
  ),
  items: z.record(key, z.object({ name, icon })),
  popularity: z
    .object({
      patch,
      asOf: z.iso.date(),
      rows: z.record(
        key,
        z.object({
          pickRate: z.number().min(0).max(100),
          rank: count
        })
      )
    })
    .optional(),
  counts: z.record(key, z.record(key, z.tuple([count, z.int().nonnegative()]))),
  equipment: z.record(
    key,
    z.object({
      main: z.array(count).max(6),
      alternatives: z.array(count).max(6),
      conditional: z.array(count).max(6)
    })
  )
})

type Manifest = z.infer<typeof manifest>
export type GetBytes = (url: string, maxSize: number) => Promise<Uint8Array>
type RawRow = z.infer<typeof total>
const decoder = new TextDecoder('utf-8', { fatal: true })
function check(valid: unknown): asserts valid {
  if (!valid) throw new Error('integrity')
}

export function digest(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex')
}

function json(bytes: Uint8Array): unknown {
  return JSON.parse(decoder.decode(bytes))
}

export function readManifest(bytes: Uint8Array) {
  const data = manifest.parse(json(bytes))
  check(
    data.path === 'patches/' + data.patch + '/normal' &&
      data.snapshot_at === data.window.end_exclusive &&
      Date.parse(data.window.start) < Date.parse(data.snapshot_at) &&
      Date.parse(data.snapshot_at) < Date.now() + 86_400_000
  )
  return { ...data, digest: digest(bytes) }
}

type Revision = Pick<Catalog, 'digest' | 'patch' | 'asOf' | 'seq'> & {
  popularity?: Pick<Popularity, 'asOf'>
}

export function isNewer(source: Revision, current: Revision) {
  if (source.digest === current.digest) {
    check(
      source.patch === current.patch && source.seq === current.seq && source.asOf === current.asOf
    )
    return (source.popularity?.asOf ?? '') > (current.popularity?.asOf ?? '')
  }
  const [major, minor] = source.patch.split('.').map(Number)
  const [a, b] = current.patch.split('.').map(Number)
  const delta = major - a || minor - b
  if (
    delta < 0 ||
    Date.parse(source.asOf) < Date.parse(current.asOf) ||
    (delta === 0 && source.seq < current.seq) ||
    (delta > 0 && Date.parse(source.asOf) === Date.parse(current.asOf))
  ) {
    throw new Error('outdated')
  }
  return true
}

// Daily pick rates and CN match batches refresh independently. Only carry rows
// forward when the patch, augment ID, name and tier still agree.
export function keepPopularity(data: Snapshot, previous: Snapshot) {
  const last = previous.popularity
  if (
    !last ||
    data.patch !== previous.patch ||
    (data.popularity && data.popularity.asOf >= last.asOf)
  )
    return data
  const rows = Object.fromEntries(
    Object.entries(last.rows).filter(([id]) => {
      const current = data.augments[+id]
      const old = previous.augments[+id]
      return current && old && current.name === old.name && current.tier === old.tier
    })
  )
  return Object.keys(rows).length ? { ...data, popularity: { ...last, rows } } : data
}

function validateSnapshot(data: Snapshot) {
  let games = 0,
    wins = 0
  const active = new Set<number>()
  check(
    Date.parse(data.asOf) > Date.parse(data.start) &&
      Date.parse(data.asOf) < Date.now() + 86_400_000 &&
      Object.keys(data.heroes).length === Object.keys(data.counts).length
  )
  for (const [id, hero] of Object.entries(data.heroes)) {
    check(hero.wins <= hero.games)
    games += hero.games
    wins += hero.wins
    const rows = data.counts[+id]
    const gear = data.equipment[+id]
    check(rows && Object.keys(rows).length && gear)
    check(
      [...gear.main, ...gear.alternatives, ...gear.conditional].every((item) => data.items[item])
    )
    for (const [a, [n, w]] of Object.entries(rows)) {
      check(
        data.augments[+a] &&
          n <= hero.games &&
          w <= n &&
          w <= hero.wins &&
          n - w <= hero.games - hero.wins
      )
      active.add(+a)
    }
  }
  check(
    active.size === Object.keys(data.augments).length &&
      games === data.matches * 10 &&
      wins === data.matches * 5
  )
  if (data.popularity) {
    check(data.popularity.patch === websitePatch(data.patch))
    check(Object.keys(data.popularity.rows).every((id) => data.augments[+id]))
  }
  return data
}

// The client uses the technical version (16.24) and the site the season number (26.24).
function websitePatch(version: string) {
  const [cycle, minor] = version.split('.')
  return Number(cycle) + 10 + '.' + minor
}

export function pickRateURL(version: string) {
  return (
    'https://arammayhem.com/data/v1/' + websitePatch(version).replace('.', '-') + '/augments.json'
  )
}

const popularitySchema = z.object({
  schemaVersion: z.literal(1),
  source: z.literal('https://arammayhem.com/data/'),
  licenseUrl: z.literal('https://creativecommons.org/licenses/by/4.0/'),
  meta: z.object({ patch, statsDate: z.iso.date() }),
  rows: z
    .array(
      z.object({
        name: z.object({ 'zh-CN': z.string().nullable().optional() }),
        rarity: z.string(),
        pickRate: z.number().min(0).max(100).nullable(),
        pickRateRank: count.nullable(),
        retiredPatch: z.string().nullable()
      })
    )
    .max(2000)
})

export function readPopularity(bytes: Uint8Array, catalog: Catalog): Popularity {
  const feed = popularitySchema.parse(json(bytes))
  check(
    feed.meta.patch === websitePatch(catalog.patch) &&
      Date.parse(feed.meta.statsDate) < Date.now() + 86_400_000
  )
  const byName = new Map<string, number | null>()
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
  for (const [id, aug] of Object.entries(catalog.augments)) {
    const key = normalize(aug.name)
    byName.set(key, byName.has(key) ? null : +id)
  }
  const output: Popularity = { patch: feed.meta.patch, asOf: feed.meta.statsDate, rows: {} }
  const seen = new Set<number>()
  for (const entry of feed.rows) {
    const id = byName.get(normalize(entry.name['zh-CN'] ?? ''))
    if (
      !id ||
      entry.retiredPatch ||
      entry.pickRate === null ||
      !entry.pickRateRank ||
      catalog.augments[id].tier !== entry.rarity
    )
      continue
    if (seen.has(id)) {
      delete output.rows[id]
      continue
    }
    seen.add(id)
    output.rows[id] = { pickRate: entry.pickRate, rank: entry.pickRateRank }
  }
  check(Object.keys(output.rows).length > 0)
  return output
}

export function decodeSnapshot(bytes: Uint8Array) {
  return validateSnapshot(
    snapshotSchema.parse(json(gunzipSync(bytes, { maxOutputLength: 16_000_000 })))
  )
}

export function encodeSnapshot(snapshot: Snapshot) {
  return gzipSync(JSON.stringify(validateSnapshot(snapshot)))
}

const incompatible = [
  [3033, 3036, 3071, 3302, 6694],
  [3135, 3137],
  [3003, 3004, 3119],
  [3053, 6673],
  [3074, 3748, 6631, 6698],
  [3068, 6664],
  [3078, 3100, 6662]
]

function equipmentFor(
  rows: Record<string, RawRow>,
  items: Catalog['items'],
  build: number[],
  conditional: number[]
) {
  const candidates = Object.keys(rows)
    .map(Number)
    .filter((id) => items[id] && rows[id].games >= 3000)
  const score = (id: number) => {
    const { games, wins } = rows[id]
    // Shrink noisy item rates towards 50% and favour common purchases.
    return (wins + 1500) / (games + 3000) + Math.log(games) * 0.015
  }
  candidates.sort((a, b) => score(b) - score(a))
  const main: number[] = []
  for (const id of [...build, ...candidates]) {
    if (!items[id] || !rows[id] || main.includes(id)) continue
    if (incompatible.some((set) => set.includes(id) && main.some((i) => set.includes(i)))) continue
    main.push(id)
    if (main.length === 6) break
  }
  return {
    main,
    alternatives: candidates.filter((id) => !main.includes(id)).slice(0, 6),
    conditional: conditional.filter((id) => items[id]).slice(0, 6)
  }
}

async function readFile(base: string, source: Manifest, get: GetBytes, file: string) {
  const info = source.files[file]
  check(info)
  const bytes = await get(base + source.path + '/' + file, info.size)
  check(bytes.length === info.size && digest(bytes) === info.sha256)
  return json(bytes)
}

async function gameResources(get: GetBytes, expected: string) {
  const [heroes, augments] = await Promise.all([
    get(endpoints.champions, 2_000_000),
    get(endpoints.kiwi, 2_000_000)
  ])
  const champions = gtimgHeroes.parse(json(heroes))
  check(champions.version === expected)
  return {
    aliases: new Map(champions.hero.map((h) => [+h.heroId, h])),
    descriptions: new Map(gtimgAugments.parse(json(augments)).map((a) => [a.augmentID, a]))
  }
}

export async function buildSnapshot(
  base: string,
  source: ReturnType<typeof readManifest>,
  get: GetBytes
): Promise<Snapshot> {
  const load = (file: string) => readFile(base, source, get, file)
  const [meta, heroes, augments, rows, game] = await Promise.all([
    load('meta.json').then((v) => metaSchema.parse(v)),
    load('heroes.json').then((v) =>
      z.record(key, observed.safeExtend({ name, title: name })).parse(v)
    ),
    load('augments.json').then((v) => z.record(key, z.object({ name, rarity: tier })).parse(v)),
    load('hero_augments.json').then((v) => table.parse(v)),
    gameResources(get, source.patch)
  ])
  check(
    meta.patch === source.patch &&
      meta.snapshot_at === source.snapshot_at &&
      meta.matches.valid === source.matches &&
      meta.window.start === source.window.start &&
      meta.window.end_exclusive === source.snapshot_at &&
      meta.rarity_check.checked_ids === Object.keys(augments).length &&
      meta.builds.every((build) => build.startsWith(source.patch + '.'))
  )
  for (const file of ['heroes.json', 'augments.json', 'hero_augments.json'])
    check(meta.files[file] === source.files[file].sha256)

  const data: Snapshot = {
    schema: 1,
    patch: source.patch,
    seq: source.seq,
    asOf: source.snapshot_at,
    start: source.window.start,
    digest: source.digest,
    matches: source.matches,
    heroes: {},
    augments: {},
    items: {},
    counts: {},
    equipment: {},
    scope: digest(
      Buffer.from(
        JSON.stringify([
          meta.schema_version,
          meta.mode,
          meta.augment_exposure,
          meta.low_sample_threshold,
          meta.regions.slice().sort()
        ])
      )
    )
  }
  for (const [id, hero] of Object.entries(heroes)) {
    const alias = game.aliases.get(+id)
    check(alias)
    data.heroes[+id] = {
      name: hero.name,
      title: hero.title,
      games: hero.games,
      wins: hero.wins,
      alias: alias.alias,
      keywords: alias.keywords,
      icon: 'champion/' + alias.alias + '.png'
    }
    data.equipment[+id] = { main: [], alternatives: [], conditional: [] }
  }
  for (const [hero, entries] of Object.entries(rows)) {
    const totals: Record<number, Counts> = {}
    for (const [id, row] of Object.entries(entries)) {
      const aug = augments[id]
      check(aug)
      totals[+id] = [row.games, row.wins]
      if (data.augments[+id]) continue
      const entry = game.descriptions.get(+id)
      check(entry && entry.name_cn === aug.name && entry.small_Icon.startsWith(assetBase + 'rune/'))
      data.augments[+id] = {
        name: aug.name,
        tier: aug.rarity,
        internal: entry.name_en,
        effect: entry.tooltip.replace(/<[^>]*>/g, ''),
        icon: entry.small_Icon.slice(assetBase.length)
      }
    }
    data.counts[+hero] = totals
  }

  const coverage = meta.components.equipment_holdings
  if (
    coverage?.updated_this_release &&
    coverage.patch === data.patch &&
    coverage.end_exclusive === data.asOf
  ) {
    const [metadata, gear, builds, extras] = await Promise.all([
      load('item_metadata.json').then((v) =>
        z.record(key, z.object({ name, category: z.string() })).parse(v)
      ),
      load('hero_item_recommendations.json').then((v) => table.parse(v)),
      source.files['core_builds.json']
        ? load('core_builds.json').then((v) =>
            z
              .record(key, z.array(total.extend({ items: z.array(key), ordered: z.boolean() })))
              .parse(v)
          )
        : undefined,
      source.files['hero_augment_items.json']
        ? load('hero_augment_items.json').then((v) =>
            z
              .record(
                key,
                z.record(
                  key,
                  z.object({ items: z.array(total.extend({ item: key, low_sample: z.boolean() })) })
                )
              )
              .parse(v)
          )
        : undefined
    ])
    const held = new Set(Object.values(gear).flatMap((list) => Object.keys(list)))
    for (const [id, item] of Object.entries(metadata)) {
      if (item.category === 'complete_equipment' && !held.has(id)) continue
      if (
        item.category !== 'complete_equipment' &&
        ![
          3006, 3008, 3020, 3040, 3042, 3047, 3111, 3121, 3158, 3009, 2051, 3070, 3177, 2530, 3803,
          3916, 4003
        ].includes(+id)
      )
        continue
      data.items[+id] = { name: item.name, icon: 'item/' + id + '.png' }
    }
    for (const hero of Object.keys(data.heroes)) {
      const build = builds?.[hero]
        ?.filter((b) => b.ordered && b.games >= 3000 && b.wins <= b.games)
        .sort((a, b) => b.games - a.games)[0]
      const conditional =
        extras?.[hero]?.[3081]?.items
          .filter((i) => !i.low_sample && i.wins <= i.games)
          .map((i) => +i.item) ?? []
      const values = gear[hero] ?? {}
      const sample = data.heroes[+hero]
      check(
        Object.entries(values).every(
          ([id, item]) =>
            metadata[id] &&
            item.wins <= sample.wins &&
            item.games - item.wins <= sample.games - sample.wins
        )
      )
      data.equipment[+hero] = equipmentFor(
        values,
        data.items,
        build?.items.map(Number) ?? [],
        conditional
      )
    }
  }
  // Popularity is a separate feed. A missing feed cannot invalidate official per-hero counts.
  try {
    data.popularity = readPopularity(await get(pickRateURL(data.patch), 600_000), data)
  } catch {
    data.popularity = undefined
  }
  return validateSnapshot(snapshotSchema.parse(data))
}

export async function download(url: string, maxSize: number, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(25_000)
  const response = await fetch(url, {
    redirect: 'error',
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout
  })
  if (!response.ok || !response.body) throw new Error('transport')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.length
      check(length <= maxSize)
      chunks.push(value)
    }
    return Buffer.concat(chunks)
  } finally {
    await reader.cancel().catch(() => {})
  }
}
