import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  decodeSnapshot,
  digest,
  download,
  isNewer
} from '../src/main/shards/hextech/data-source.ts'

function bytes(data) {
  return Buffer.from(JSON.stringify(data))
}

async function priorFile(base, file) {
  if (!base) return
  try {
    return await readFile(join(base, file))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

function project(rows, map) {
  return Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, map(row, id)]))
}

function compareCatalog(data, previous) {
  const changes = {}
  for (const key of ['heroes', 'augments', 'items']) {
    const now = data[key]
    const old = previous?.[key] ?? {}
    const added = Object.keys(now).filter((id) => !old[id])
    const removed = Object.keys(old).filter((id) => !now[id])
    const renamed = Object.keys(now).filter((id) => old[id] && old[id].name !== now[id].name)
    const changed = Object.keys(now).filter(
      (id) =>
        old[id] &&
        (old[id].internal !== now[id].internal ||
          old[id].tier !== now[id].tier ||
          old[id].alias !== now[id].alias)
    )
    changes[key] = { added, removed, renamed, changed }
  }
  return changes
}

async function checkIcons(data, local, prior) {
  const images = {}
  const queue = ['heroes', 'augments', 'items'].flatMap((key) =>
    Object.entries(data[key]).map(([id, row]) => [key[0] + id, row.icon])
  )
  const work = async () => {
    while (queue.length) {
      const [name, icon] = queue.shift()
      if (!icon) throw Error('No icon for ' + name)
      const cached = prior?.[name]
      if (!local && cached?.path === icon && /^[a-f0-9]{64}$/.test(cached.sha256)) {
        images[name] = cached
        continue
      }
      const buf = local
        ? await readFile(join(local, 'icons', name + '.png'))
        : await download('https://game.gtimg.cn/images/lol/act/img/' + icon, 256 * 1024)
      const png =
        buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
        buf.subarray(-12).toString('hex') === '0000000049454e44ae426082' &&
        buf.length > 32 &&
        buf.readUInt32BE(16) > 0 &&
        buf.readUInt32BE(16) <= 512 &&
        buf.readUInt32BE(20) > 0 &&
        buf.readUInt32BE(20) <= 512
      const jpeg =
        buf.length > 32 &&
        buf.readUInt16BE(0) === 0xffd8 &&
        buf.readUInt16BE(buf.length - 2) === 0xffd9
      if (!png && !jpeg) throw Error('Invalid icon ' + name)
      images[name] = { path: icon, sha256: digest(buf) }
    }
  }
  await Promise.all(Array.from({ length: 5 }, work))
  return Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b, 'en')))
}

// Keep the older manifest format consumable without including private guides, screenshots or artwork.
// Release directories are immutable. Both pointers and the paired Akari snapshot land in one commit.
export async function stageFeeds({ data, output, local, previous, sourceBytes, parts }) {
  const oldBytes = await priorFile(previous, 'statistics.gz')
  const old = oldBytes ? decodeSnapshot(oldBytes) : undefined
  if (old) isNewer(data, old)
  const previousIcons = await priorFile(previous, 'icons.json')
  const icons = await checkIcons(
    data,
    local,
    old?.patch === data.patch && previousIcons ? JSON.parse(previousIcons) : null
  )
  const changes = compareCatalog(data, old)
  const ids = Object.entries(data.augments)
  const internal = new Set(ids.map(([, a]) => a.internal.toLowerCase()))
  if (internal.size !== ids.length || ids.some(([, a]) => !/^[A-Za-z0-9_]{1,96}$/.test(a.internal)))
    throw Error('Ambiguous augment identity')
  const resources = bytes({
    schema: 1,
    patch: data.patch,
    seq: data.seq,
    heroes: project(data.heroes, (h) => ({ name: h.name, alias: h.alias })),
    augments: project(data.augments, (a) => ({
      name: a.name,
      internal: a.internal,
      tier: a.tier,
      enabled: true,
      description: a.effect.replace(/[<>\p{C}]/gu, ' ').slice(0, 1024)
    })),
    items: project(data.items, (item) => ({ name: item.name })),
    icons: {}
  })
  const resource = { file: 'resources.json', size: resources.length, sha256: digest(resources) }
  const source = JSON.parse(sourceBytes)
  const revision = digest(bytes(['akari-v1', data.digest, resource.sha256]))
  const folder = join(output, 'releases', revision)
  const raw = join(folder, source.path)
  await mkdir(raw, { recursive: true })
  const files = {}
  for (const name of [...parts.keys()].sort()) {
    const part = parts.get(name)
    const expected = source.files[name]
    if (!expected || expected.sha256 !== digest(part) || expected.size !== part.length)
      throw Error('Invalid upstream file ' + name)
    files[name] = expected
    await writeFile(join(raw, name), part)
  }
  const meta = JSON.parse(parts.get('meta.json'))
  const count = Object.values(data.counts).reduce(
    (total, rows) => total + Object.keys(rows).length,
    0
  )
  const kb = {
    revision,
    upstream_manifest_sha256: data.digest,
    validated_rows: count,
    builds: meta.builds
  }
  const base = { ...source, files }
  const current = bytes({ ...base, knowledge_base: { ...kb, resources: resource } })
  await writeFile(join(folder, 'resources.json'), resources)
  await writeFile(join(folder, 'manifest.json'), current)
  await writeFile(join(output, 'latest-v2.json'), current)
  await writeFile(join(output, 'icons.json'), bytes(icons))
  const previousLegacy = await priorFile(previous, 'latest.json')
  const legacy = previousLegacy ? JSON.parse(previousLegacy) : null
  const cards = ids.map(([id, a]) => [
    id,
    id === '2062' && a.internal === 'Ability_SelfAOE_DoubleCast' ? 'EchoCast' : a.internal,
    a.tier
  ])
  const proof = { schema: 1, cards, sha256: digest(bytes(cards)) }
  // Compare against the pinned legacy catalog, even after several incompatible v2 releases.
  const catalogIdentity = digest(
    bytes([
      project(data.heroes, (h) => [h.name, h.alias]),
      project(data.augments, (a) => [a.name, a.internal, a.tier]),
      project(data.items, (i) => i.name)
    ])
  )
  const compatible =
    !legacy ||
    (legacy.patch === data.patch &&
      legacy.knowledge_base?.observedCardIdentity?.sha256 === proof.sha256 &&
      legacy.knowledge_base?.catalogIdentity === catalogIdentity)
  if (compatible && Object.keys(data.items).length) {
    const v1 = digest(bytes(['akari-legacy-v1', revision, proof.sha256, catalogIdentity]))
    const header = bytes({
      ...base,
      knowledge_base: { ...kb, revision: v1, observedCardIdentity: proof, catalogIdentity }
    })
    const target = join(output, 'releases', v1)
    await mkdir(join(target, source.path), { recursive: true })
    for (const [name, part] of parts) await writeFile(join(target, source.path, name), part)
    await writeFile(join(target, 'manifest.json'), header)
    await writeFile(join(output, 'latest.json'), header)
  } else if (previousLegacy) {
    await writeFile(join(output, 'latest.json'), previousLegacy)
  }
  console.log(
    'Reviewed icon references',
    Object.keys(icons).length,
    'Legacy pointer',
    compatible ? 'compatible' : 'retained'
  )
  console.log('Changes to catalog IDs', JSON.stringify(changes))
}
