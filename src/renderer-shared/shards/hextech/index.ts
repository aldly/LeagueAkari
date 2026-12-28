import { Dep, type IAkariShardInitDispose, Shard } from '@shared/akari-shard'
import {
  type ControlPress,
  HEXTECH_NAMESPACE,
  type HeroBook,
  type OverlayCommand,
  type PersonalPlan,
  type PlanError,
  type Preferences,
  type Rect,
  type SyncEntry
} from '@shared/shards/hextech'
import { toRaw } from 'vue'

import { AkariIpcRenderer } from '../ipc'
import { PiniaMobxUtilsRenderer } from '../pinia-mobx-utils'
import { SettingUtilsRenderer } from '../setting-utils'
import { useHextechStore } from './store'

@Shard(HextechRenderer.id)
export class HextechRenderer implements IAkariShardInitDispose {
  static id = 'hextech-renderer'

  constructor(
    @Dep(AkariIpcRenderer) private readonly _ipc: AkariIpcRenderer,
    @Dep(PiniaMobxUtilsRenderer) private readonly _mobx: PiniaMobxUtilsRenderer,
    @Dep(SettingUtilsRenderer) private readonly _settings: SettingUtilsRenderer
  ) {}

  async onInit() {
    await this._mobx.sync(HEXTECH_NAMESPACE, 'state', useHextechStore().state)
  }

  book(heroId: number) {
    return this._ipc.call<HeroBook | null>(HEXTECH_NAMESPACE, 'book', heroId)
  }

  save(plan: PersonalPlan) {
    return this._ipc.call<PlanError | 'storage' | 'protected' | null>(
      HEXTECH_NAMESPACE,
      'save',
      toRaw(plan)
    )
  }

  remove(plan: PersonalPlan) {
    return this._ipc.call<PlanError | 'storage' | 'protected' | null>(
      HEXTECH_NAMESPACE,
      'remove',
      plan.id,
      plan.revision
    )
  }

  configure(values: Partial<Preferences>) {
    return this._settings.set(HEXTECH_NAMESPACE, 'preferences', {
      ...useHextechStore().state.preferences,
      ...values
    })
  }

  sync() {
    return this._ipc.call<SyncEntry | undefined>(HEXTECH_NAMESPACE, 'sync')
  }

  openSource(target: string) {
    return this._ipc.call(HEXTECH_NAMESPACE, 'openSource', target)
  }

  command(command: OverlayCommand) {
    return this._ipc.call<boolean>(HEXTECH_NAMESPACE, 'overlayCommand', command)
  }

  setInteractive(enabled: boolean) {
    return this._ipc.call(HEXTECH_NAMESPACE, 'setInteractive', enabled)
  }

  setHitRegions(regions: Rect[]) {
    return this._ipc.call(HEXTECH_NAMESPACE, 'setHitRegions', regions)
  }

  onControlPress(callback: (press: ControlPress) => void) {
    return this._ipc.onEventVue(HEXTECH_NAMESPACE, 'control-press', callback)
  }
}
