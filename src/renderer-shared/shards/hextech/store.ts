import {
  type Catalog,
  DEFAULT_PREFERENCES,
  type Match,
  type ObservationStatus,
  type PersonalPlan,
  type SyncEntry,
  newShortcutStatus
} from '@shared/shards/hextech'
import { defineStore } from 'pinia'
import { ref, shallowReactive } from 'vue'

export const useHextechStore = defineStore('shard:hextech-renderer', () => {
  const state = shallowReactive({
    catalog: null as Catalog | null,
    status: 'off' as ObservationStatus,
    controls: newShortcutStatus(),
    preferences: { ...DEFAULT_PREFERENCES },
    plans: [] as PersonalPlan[],
    plansProtected: false,
    authorCount: 0,
    history: [] as SyncEntry[],
    syncing: false,
    match: null as Match | null
  })
  const chosenHero = ref<number | null>(null)
  return { state, chosenHero }
})
