import type { SecondaryWindowAutoShowStage } from '@shared/shards/window-manager'

import { BaseAkariWindowRenderer } from './base-akari-window'
import {
  MAIN_WINDOW_MAIN_NAMESPACE,
  SECONDARY_WINDOW_MAIN_NAMESPACE,
  type WindowManagerRendererContext
} from './context'
import { useMainWindowStore, useSecondaryWindowStore } from './store'

export class AkariMainWindow extends BaseAkariWindowRenderer<
  ReturnType<typeof useMainWindowStore>,
  ReturnType<typeof useMainWindowStore>['settings']
> {
  constructor(_context: WindowManagerRendererContext) {
    super(
      _context,
      MAIN_WINDOW_MAIN_NAMESPACE,
      () => useMainWindowStore(),
      () => useMainWindowStore().settings
    )
  }

  onAskClose(fn: (...args: any[]) => void) {
    return this._context.ipc.onEventVue(MAIN_WINDOW_MAIN_NAMESPACE, 'close-asking', fn)
  }

  setCloseAction(value: string) {
    return this._context.setting.set(MAIN_WINDOW_MAIN_NAMESPACE, 'closeAction', value)
  }

  override close(strategy?: string) {
    return this._context.ipc.call(MAIN_WINDOW_MAIN_NAMESPACE, 'closeMainWindow', strategy)
  }

  closeForce() {
    return this._context.ipc.call(MAIN_WINDOW_MAIN_NAMESPACE, 'closeMainWindowForce')
  }

  setTrafficLightPosition(x: number, y: number) {
    return this._context.ipc.call(MAIN_WINDOW_MAIN_NAMESPACE, 'setTrafficLightPosition', x, y)
  }
}

export class AkariSecondaryWindow extends BaseAkariWindowRenderer<
  ReturnType<typeof useSecondaryWindowStore>,
  ReturnType<typeof useSecondaryWindowStore>['settings']
> {
  static SHOW_WINDOW_SHORTCUT_TARGET_ID = `${SECONDARY_WINDOW_MAIN_NAMESPACE}/show`

  constructor(_context: WindowManagerRendererContext) {
    super(
      _context,
      SECONDARY_WINDOW_MAIN_NAMESPACE,
      () => useSecondaryWindowStore(),
      () => useSecondaryWindowStore().settings
    )
  }

  setAutoShowStages(stages: SecondaryWindowAutoShowStage[]) {
    return this._context.setting.set(SECONDARY_WINDOW_MAIN_NAMESPACE, 'autoShowStages', stages)
  }

  setEnabled(value: boolean) {
    return this._context.setting.set(SECONDARY_WINDOW_MAIN_NAMESPACE, 'enabled', value)
  }

  setShowShortcut(value: string | null) {
    return this._context.setting.set(SECONDARY_WINDOW_MAIN_NAMESPACE, 'showShortcut', value)
  }

  repositionToAlignLeagueClientUx() {
    return this._context.ipc.call(
      SECONDARY_WINDOW_MAIN_NAMESPACE,
      'repositionToAlignLeagueClientUx',
      'top-left'
    )
  }
}
