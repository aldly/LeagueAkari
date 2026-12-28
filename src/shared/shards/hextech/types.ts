export const HEXTECH_NAMESPACE = 'hextech-main'

export type Tier = 'silver' | 'gold' | 'prismatic'
export const TIERS: Tier[] = ['prismatic', 'gold', 'silver']
export interface Entry {
  name: string
  icon: string
}
export interface Champion extends Entry {
  title: string
  alias: string
  keywords: string
  wins: number
  games: number
}
export interface Augment extends Entry {
  tier: Tier
  effect: string
  internal: string
}

export interface Edition {
  patch: string
  seq: number
  asOf: string
  start: string
  matches: number
  digest: string
}
export interface Catalog extends Edition {
  heroes: Record<number, Champion>
  augments: Record<number, Augment>
  items: Record<number, Entry>
}

export type Counts = [games: number, wins: number]
export interface Popularity {
  patch: string
  asOf: string
  rows: Record<number, { pickRate: number; rank: number }>
}
export interface Snapshot extends Catalog {
  schema: 1
  scope?: string
  popularity?: Popularity
  counts: Record<number, Record<number, Counts>>
  equipment: Record<number, { main: number[]; alternatives: number[]; conditional: number[] }>
}

export interface Plan {
  id: string
  heroId: number
  title: string
  core: number[]
  backup: number[]
  items: number[]
  alternatives: number[]
  how: string
}

export interface PersonalPlan extends Plan {
  enabled: boolean
  isDefault: boolean
  revision: number
}

export interface Guide extends Plan {
  kind: 'author' | 'stats' | 'personal'
  author?: string
  video?: string
  avoid?: string
  isDefault?: boolean
  substitutions?: { augment: number; from: number; to: number; first?: boolean }[]
}

export interface AugmentStat {
  id: number
  games: number
  win: number
  rank: number
  pool: number
  tierDiff: number | null
  heroDiff: number | null
  globalHold: number
  pick?: { pickRate: number; rank: number }
  prior?: { games: number; win: number }
}

export interface HeroBook {
  heroId: number
  rank: number
  rows: Record<number, AugmentStat>
  guides: Guide[]
  previous?: string
  popularity?: Pick<Popularity, 'patch' | 'asOf'>
}

export interface Festival {
  name: string
  rule: string
  inferred?: boolean
}
export interface Archive {
  guides: Guide[]
  festivals: (Festival & { cues: string[] })[]
  events: Record<number, string>
}

export const LAYOUTS = ['standard', 'compact', 'samples', 'meter', 'minimal'] as const
export const repositoryPattern =
  /^(?:[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99})?$/
export interface Preferences {
  enabled: boolean
  cards: boolean
  banner: boolean
  tab: boolean
  shiftPaging: boolean
  shop: boolean
  manual: boolean
  badge: boolean
  death: boolean
  events: boolean
  layout: (typeof LAYOUTS)[number]
  portrait: boolean
  hover: boolean
  effects: 'full' | 'static' | 'off'
  sound: boolean
  volume: number
  autoSync: boolean
  repository: string
}
export const DEFAULT_PREFERENCES: Preferences = {
  enabled: false,
  cards: true,
  banner: true,
  tab: true,
  shiftPaging: true,
  shop: true,
  manual: true,
  badge: true,
  death: true,
  events: true,
  layout: 'standard',
  portrait: true,
  hover: true,
  effects: 'full',
  sound: true,
  volume: 35,
  autoSync: true,
  repository: ''
}

export type SyncStatus = 'updated' | 'current' | 'busy' | 'failed'
export interface SyncEntry {
  at: number
  patch: string
  seq: number
  status: SyncStatus
  reason?: 'transport' | 'integrity' | 'storage' | 'outdated'
  source?: 'github' | 'mirror' | 'release'
}

// Coordinates are relative to the foreground game's client area, independent of DPI.
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}
export interface Card extends Rect {
  id: number | null
  label?: string
  footer: number
}
export interface Match {
  heroId: number
  planId: string | null
  confirmed: number[]
  marked: number[]
  inventory: number[] | null
  dead: boolean
  deathDismissed: boolean
  level: number
  festival: Festival | null
  bonus: boolean
  cards: Card[]
  lastHand: number[]
  shop: Rect | null
  tab: boolean
  book: 'hold' | 'pinned' | null
  deal: number
}

export function newMatch(heroId: number): Match {
  return {
    heroId,
    planId: null,
    confirmed: [],
    marked: [],
    inventory: null,
    dead: false,
    deathDismissed: false,
    level: 1,
    festival: null,
    bonus: false,
    cards: [],
    lastHand: [],
    shop: null,
    tab: false,
    book: null,
    deal: 0
  }
}

export type ObservationStatus = 'off' | 'waiting' | 'active' | 'noOcr' | 'unsupported' | 'error'
export interface ShortcutStatus {
  scoreboard: 'none' | 'keyboard' | 'image'
  switching: 'none' | 'keyboard' | 'registered' | 'single'
  registration: 'inactive' | 'ready' | 'busy'
}

export function newShortcutStatus(): ShortcutStatus {
  return { scoreboard: 'none', switching: 'none', registration: 'inactive' }
}

export type OverlayCommand =
  | { type: 'pin' | 'close' | 'dismissDeath' | 'auto' | 'previous' | 'next' }
  | { type: 'choose'; id: string }
  | { type: 'mark'; id: number }
