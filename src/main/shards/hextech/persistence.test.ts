import type { Catalog, PersonalPlan, SyncEntry } from '@shared/shards/hextech'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AkariLogger } from '../logger-factory'
import type { SetterSettingService } from '../setting-factory/setter-setting-service'
import { type DataLoader, retrieveData } from './data-loader'
import { PlansController } from './plans-controller'
import { HextechState } from './state'
import { SyncController } from './sync-controller'

vi.mock('./data-loader', () => ({ retrieveData: vi.fn() }))

const logger = { warn: vi.fn() } as unknown as AkariLogger

function initialState() {
  const state = new HextechState()
  const catalog: Catalog = {
    patch: '16.24',
    seq: 29,
    digest: '',
    start: '',
    asOf: '',
    matches: 1,
    heroes: {
      1: {
        name: '安妮',
        alias: 'Annie',
        title: '黑暗之女',
        keywords: '',
        icon: '',
        wins: 1,
        games: 1
      }
    },
    augments: { 10: { name: '核心', icon: '', effect: '', internal: 'Core', tier: 'gold' } },
    items: {}
  }
  state.catalog = catalog
  return state
}

function setup() {
  const state = initialState()
  let persisted: unknown = []
  const save = vi.fn(async (_: string, value: unknown) => {
    persisted = structuredClone(value)
  })
  const settings = {
    _getFromStorage: async () => persisted,
    _saveToStorage: save,
    set: async (_: string, entries: SyncEntry[]) => {
      state.history = entries
    }
  } as unknown as SetterSettingService<HextechState>
  const source = {
    library: { book: () => ({ rows: { 10: { games: 42 } } }) }
  } as unknown as DataLoader
  const plans = new PlansController(state, settings, logger, source)
  const plan: PersonalPlan = {
    id: randomUUID(),
    revision: 0,
    title: '示例',
    heroId: 1,
    enabled: true,
    isDefault: true,
    core: [10],
    backup: [],
    items: [],
    alternatives: [],
    how: ''
  }
  const setStored = (value: unknown) => {
    persisted = value
  }
  return { state, plans, save, plan, setStored, settings, source }
}

afterEach(() => {
  vi.resetAllMocks()
  vi.useRealTimers()
})

describe('personal plan persistence', () => {
  it('round-trips a saved default, serializes writes and protects stale deletions', async () => {
    const { state, plans, plan, source, settings } = setup()
    const pending = plans.save(plan)
    expect(await plans.save(plan)).toBe('conflict')
    expect(await pending).toBeNull()
    expect(state.plans[0]).toMatchObject({ isDefault: true, revision: 1 })
    const reloaded = initialState()
    await new PlansController(reloaded, settings, logger, source).load()
    expect(reloaded.plans).toEqual(state.plans)
    expect(await plans.remove(plan.id, 0)).toBe('conflict')
    expect(await plans.remove(plan.id, 1)).toBeNull()
    expect(state.plans).toHaveLength(0)
  })

  it('keeps invalid records untouched and detects external changes before overwriting a plan', async () => {
    const { state, plans, plan, save, setStored } = setup()
    setStored([{ ...plan, revision: 7 }])
    expect(await plans.save(plan)).toBe('conflict')
    expect(state.plans[0].revision).toBe(7)
    setStored([{ ...plan, heroId: -1 }])
    expect(await plans.remove(plan.id, 7)).toBe('protected')
    expect(state.plansProtected).toBe(true)
    expect(save).not.toHaveBeenCalled()
  })

  it('does not publish the in-memory edit when the underlying write fails', async () => {
    const { state, plans, save, plan } = setup()
    save.mockRejectedValueOnce(new Error('disk full'))
    expect(await plans.save(plan)).toBe('storage')
    expect(state.plans).toEqual([])
  })
})

describe('idle updates', () => {
  it('delays automated network work while busy, checks hourly and keeps exactly 50 recent results', async () => {
    vi.useFakeTimers()
    const { state, settings, source } = setup()
    state.history = Array.from({ length: 50 }, (_, i) => ({
      at: Date.now() - i * 5000,
      patch: '16.24',
      seq: i,
      status: 'current'
    }))
    let busy = true
    const sync = new SyncController(state, source, settings, () => busy, logger)
    vi.mocked(retrieveData).mockResolvedValue(null)
    sync.schedule()
    await vi.advanceTimersByTimeAsync(3600000)
    expect(retrieveData).not.toHaveBeenCalled()
    expect((await sync.sync())?.status).toBe('busy')
    busy = false
    sync.schedule()
    await vi.advanceTimersByTimeAsync(8001)
    expect(retrieveData).toHaveBeenCalledTimes(1)
    expect(state.history).toHaveLength(50)
    expect(state.history.slice(0, 2).map((item) => item.status)).toEqual(['current', 'busy'])
    await vi.advanceTimersByTimeAsync(3599998)
    expect(retrieveData).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3)
    expect(retrieveData).toHaveBeenCalledTimes(2)
    sync.dispose()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('aborts an in-flight request on game entry and distinguishes an integrity failure from a disconnect', async () => {
    vi.useFakeTimers()
    const { state, settings, source } = setup()
    const original = state.catalog
    let busy = false
    const sync = new SyncController(state, source, settings, () => busy, logger)
    vi.mocked(retrieveData).mockImplementationOnce(
      (_, __, signal) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        })
    )
    const pending = sync.sync()
    expect(state.syncing).toBe(true)
    busy = true
    sync.schedule()
    expect((await pending)?.status).toBe('busy')
    busy = false
    vi.mocked(retrieveData)
      .mockRejectedValueOnce(new Error('integrity'))
      .mockRejectedValueOnce(new Error('network'))
    expect(await sync.sync()).toMatchObject({ status: 'failed', reason: 'integrity' })
    expect(await sync.sync()).toMatchObject({ status: 'failed', reason: 'transport' })
    expect(state.catalog).toBe(original)
    sync.dispose()
  })
})
