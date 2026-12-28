import {
  type Archive,
  type Catalog,
  type Counts,
  type Guide,
  type HeroBook,
  type Snapshot,
  TIERS
} from '@shared/shards/hextech'

export interface PriorPeriod {
  patch: string
  asOf: string
  scope?: string
  heroes: Record<number, Pick<Catalog['heroes'][number], 'name'>>
  counts: Snapshot['counts']
  augments: Record<number, Pick<Catalog['augments'][number], 'name' | 'tier'>>
}

export function catalogOf(snapshot: Snapshot): Catalog {
  const { patch, seq, asOf, start, matches, digest, heroes, items, augments } = snapshot
  return { patch, seq, asOf, start, matches, digest, heroes, items, augments }
}

function statisticalGuide(heroId: number, book: HeroBook, snapshot: Snapshot): Guide {
  const ordered = Object.values(book.rows)
    .filter((row) => row.games >= 3000)
    .sort((a, b) => b.win - a.win || b.games - a.games)
    .map((row) => row.id)
  const { main, alternatives, conditional } = snapshot.equipment[heroId]
  const branch = conditional[0]
  return {
    id: 'stats-' + heroId,
    kind: 'stats',
    heroId,
    title: '',
    how: '',
    core: ordered.slice(0, 4),
    backup: ordered.slice(4, 12),
    items: main,
    alternatives,
    substitutions:
      branch && main.length && branch !== main[0]
        ? [{ augment: 3081, from: main[0], to: branch, first: true }]
        : []
  }
}

export class HextechLibrary {
  private readonly _totals = new Map<number, Counts>()
  private readonly _books = new Map<number, HeroBook>()
  private readonly _previous?: PriorPeriod
  readonly catalog: Catalog

  constructor(
    readonly snapshot: Snapshot,
    readonly archive: Archive,
    previous?: PriorPeriod
  ) {
    this.catalog = catalogOf(snapshot)
    // Consecutive updates within a patch often overlap. Never count them twice.
    if (
      previous &&
      previous.scope === snapshot.scope &&
      previous.patch !== snapshot.patch &&
      Date.parse(previous.asOf) <= Date.parse(snapshot.start)
    )
      this._previous = previous
    for (const rows of Object.values(snapshot.counts)) {
      for (const [id, [games, wins]] of Object.entries(rows)) {
        const [n, w] = this._totals.get(+id) ?? [0, 0]
        this._totals.set(+id, [n + games, w + wins])
      }
    }
  }

  get prior() {
    return this._previous
  }

  book(heroId: number): HeroBook | null {
    const cached = this._books.get(heroId)
    if (cached) return cached
    const data = this.snapshot
    const hero = data.heroes[heroId]
    if (!hero) return null
    const rank =
      1 + Object.values(data.heroes).filter((h) => h.wins / h.games > hero.wins / hero.games).length
    const book: HeroBook = {
      heroId,
      rank,
      rows: {},
      guides: this.archive.guides.filter((g) => g.heroId === heroId),
      previous: this._previous?.patch
    }
    if (data.popularity)
      book.popularity = { patch: data.popularity.patch, asOf: data.popularity.asOf }

    for (const [id, [games, wins]] of Object.entries(data.counts[heroId])) {
      const [n, w] = this._totals.get(+id)!
      const aug = data.augments[+id]
      const ref = this._previous?.augments[+id]
      const prior =
        ref?.name === aug.name &&
        ref.tier === aug.tier &&
        this._previous?.heroes[heroId]?.name === hero.name
          ? this._previous.counts[heroId]?.[+id]
          : undefined
      const win = wins / games
      book.rows[+id] = {
        id: +id,
        games,
        win,
        rank: 0,
        pool: 0,
        tierDiff: null,
        heroDiff: n > games ? win - (w - wins) / (n - games) : null,
        globalHold: n / (data.matches * 10),
        pick: data.popularity?.rows[+id],
        prior: prior ? { games: prior[0], win: prior[1] / prior[0] } : undefined
      }
    }
    for (const tier of TIERS) {
      const all = Object.values(book.rows)
        .filter((r) => data.augments[r.id].tier === tier)
        .sort((a, b) => b.win - a.win || b.games - a.games)
      const common = all.filter((row) => row.games >= 3000)
      const sum = common.reduce((total, row) => total + row.win, 0)
      for (const row of all) {
        const low = row.games < 3000
        const pool = low ? all : common
        row.rank = 1 + pool.filter((r) => r.win > row.win).length
        row.pool = pool.length
        if (!low && common.length > 1)
          row.tierDiff = row.win - (sum - row.win) / (common.length - 1)
      }
    }
    const guide = statisticalGuide(heroId, book, data)
    if (guide.core.length) book.guides.push(guide)
    this._books.set(heroId, book)
    return book
  }
}
