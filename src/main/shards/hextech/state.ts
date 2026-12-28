import {
  type Catalog,
  DEFAULT_PREFERENCES,
  LAYOUTS,
  type Match,
  type ObservationStatus,
  type PersonalPlan,
  type Preferences,
  type SyncEntry,
  newShortcutStatus,
  repositoryPattern
} from '@shared/shards/hextech'
import { makeAutoObservable, observableRef, observableStruct } from 'mobx'
import { z } from 'zod'

export const preferencesSchema = z.object({
  enabled: z.boolean(),
  cards: z.boolean(),
  banner: z.boolean(),
  tab: z.boolean(),
  shiftPaging: z.boolean().default(DEFAULT_PREFERENCES.shiftPaging),
  shop: z.boolean(),
  manual: z.boolean(),
  badge: z.boolean(),
  death: z.boolean(),
  events: z.boolean(),
  layout: z.enum(LAYOUTS),
  portrait: z.boolean(),
  hover: z.boolean(),
  effects: z.enum(['full', 'static', 'off']),
  sound: z.boolean(),
  volume: z.int().min(0).max(100),
  autoSync: z.boolean(),
  repository: z.string().regex(repositoryPattern)
})

const ids = z.array(z.int().positive())
export const personalSchema = z.object({
  id: z.uuid(),
  heroId: z.int().positive(),
  title: z.string().trim().min(1).max(18),
  core: ids.max(4),
  backup: ids.max(8),
  items: ids.max(6),
  alternatives: ids.max(6),
  how: z.string().trim().max(120),
  enabled: z.boolean(),
  isDefault: z.boolean(),
  revision: z.int().nonnegative()
})

export const historySchema = z
  .array(
    z.object({
      at: z.number(),
      patch: z.string(),
      seq: z.int(),
      status: z.enum(['updated', 'current', 'busy', 'failed']),
      reason: z.enum(['transport', 'integrity', 'storage', 'outdated']).optional(),
      source: z.enum(['github', 'mirror', 'release']).optional()
    })
  )
  .max(50)

export class HextechState {
  preferences: Preferences = { ...DEFAULT_PREFERENCES }
  plans: PersonalPlan[] = []
  plansProtected = false
  authorCount = 0
  history: SyncEntry[] = []
  catalog: Catalog | null = null
  syncing = false
  match: Match | null = null
  status: ObservationStatus = 'off'
  controls = newShortcutStatus()

  constructor() {
    makeAutoObservable(this, {
      preferences: observableRef,
      plans: observableRef,
      history: observableRef,
      catalog: observableRef,
      controls: observableStruct,
      match: observableStruct
    })
  }
}
