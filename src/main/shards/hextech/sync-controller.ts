import type { SyncEntry } from '@shared/shards/hextech'
import { runInAction } from 'mobx'
import { z } from 'zod'

import type { AkariLogger } from '../logger-factory'
import type { SetterSettingService } from '../setting-factory/setter-setting-service'
import type { DataLoader } from './data-loader'
import { retrieveData } from './data-loader'
import type { HextechState } from './state'

function reason(error: unknown): SyncEntry['reason'] {
  if (error instanceof z.ZodError || error instanceof SyntaxError) return 'integrity'
  if (error instanceof Error && (error.message === 'outdated' || error.message === 'integrity'))
    return error.message
  return 'transport'
}

export class SyncController {
  private _task?: AbortController
  private _timer?: NodeJS.Timeout
  private _disposed = false

  constructor(
    private readonly _state: HextechState,
    private readonly _data: DataLoader,
    private readonly _settings: SetterSettingService<HextechState>,
    private readonly _busy: () => boolean,
    private readonly _logger: AkariLogger
  ) {}

  schedule() {
    clearTimeout(this._timer)
    if (this._busy() || this._disposed || !this._state.preferences.autoSync) {
      this._task?.abort()
      return
    }
    const last = this._state.history.find((h) => h.status !== 'busy')?.at ?? 0
    const delay = Math.max(8000, Math.min(3600000, last + 3600000 - Date.now()))
    this._timer = setTimeout(() => {
      void this.sync()
    }, delay)
  }

  async sync() {
    const state = this._state
    if (this._disposed || !state.catalog || this._task) return
    const event: SyncEntry = {
      at: Date.now(),
      patch: state.catalog.patch,
      seq: state.catalog.seq,
      status: 'busy'
    }
    const task = new AbortController()
    this._task = task
    clearTimeout(this._timer)
    runInAction(() => {
      state.syncing = true
    })
    let saving = false
    try {
      if (!this._busy()) {
        const next = await retrieveData(
          this._data.library.snapshot,
          state.preferences.repository,
          task.signal,
          (source) => {
            event.source = source
          }
        )
        if (!task.signal.aborted && !this._busy()) {
          if (next) {
            saving = true
            const library = await this._data.activate(next, task.signal)
            runInAction(() => {
              state.catalog = library.catalog
            })
            event.patch = next.patch
            event.seq = next.seq
          }
          event.status = next ? 'updated' : 'current'
        }
      }
    } catch (error) {
      if (!task.signal.aborted) {
        event.status = 'failed'
        event.reason = saving ? 'storage' : reason(error)
        this._logger.warn('Hextech statistics refresh failed', event.reason)
      }
    } finally {
      task.abort()
      if (!this._disposed) {
        await this._settings
          .set('history', [event, ...state.history].slice(0, 50))
          .catch(() => this._logger.warn('Failed to store statistics history'))
      }
      this._task = undefined
      runInAction(() => {
        state.syncing = false
      })
      this.schedule()
    }
    return event
  }

  dispose() {
    this._disposed = true
    clearTimeout(this._timer)
    this._task?.abort()
  }
}
