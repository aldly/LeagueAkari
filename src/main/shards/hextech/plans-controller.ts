import {
  type PersonalPlan,
  type PlanError,
  replacePlan,
  validatePlan
} from '@shared/shards/hextech'
import { runInAction } from 'mobx'
import { isDeepStrictEqual } from 'node:util'

import type { AkariLogger } from '../logger-factory'
import type { SetterSettingService } from '../setting-factory/setter-setting-service'
import type { DataLoader } from './data-loader'
import { HextechState, personalSchema } from './state'

type Outcome = PlanError | 'protected' | 'storage' | null
export class PlansController {
  private _writing = false

  constructor(
    private readonly _state: HextechState,
    private readonly _settings: SetterSettingService<HextechState>,
    private readonly _logger: AkariLogger,
    private readonly _data: DataLoader
  ) {}

  async load() {
    // A bad record must never cause the user's entire collection to be reset.
    const raw = await this._settings._getFromStorage<unknown>('plans', [])
    const parsed = personalSchema.array().safeParse(raw)
    if (!parsed.success || new Set(parsed.data.map((x) => x.id)).size !== parsed.data.length) {
      this._logger.warn('Cannot read personal Hextech plans. Original data protected.')
      runInAction(() => {
        this._state.plansProtected = true
      })
      return
    }
    runInAction(() => {
      this._state.plans = parsed.data
    })
  }

  async save(raw: unknown): Promise<Outcome> {
    const plan = personalSchema.safeParse(raw)
    if (!plan.success || !this._state.catalog) return 'invalid'
    const error = validatePlan(
      plan.data,
      this._state.plans,
      this._state.catalog,
      this._data.library.book(plan.data.heroId)?.rows
    )
    if (error) return error
    return this._commit(replacePlan(this._state.plans, plan.data))
  }

  async remove(id: string, revision: number): Promise<Outcome> {
    const plans = this._state.plans
    if (!plans.some((p) => p.id === id && p.revision === revision)) return 'conflict'
    return this._commit(plans.filter((p) => p.id !== id))
  }

  private async _commit(plans: PersonalPlan[]): Promise<Outcome> {
    if (this._state.plansProtected) return 'protected'
    if (this._writing) return 'conflict'
    this._writing = true
    try {
      const persisted = await this._settings._getFromStorage<unknown>('plans', [])
      if (!isDeepStrictEqual(persisted, this._state.plans)) {
        await this.load()
        return this._state.plansProtected ? 'protected' : 'conflict'
      }
      await this._settings._saveToStorage('plans', plans)
      runInAction(() => {
        this._state.plans = plans
      })
      return null
    } catch {
      this._logger.warn('Could not persist Hextech plans')
      return 'storage'
    } finally {
      this._writing = false
    }
  }
}
