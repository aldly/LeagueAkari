import { compareShallow } from 'mobx'

import type { TrayMainContext } from './context'
import type { TrayMenuController } from './tray-menu-controller'

export class TrayStateWatcher {
  constructor(
    private readonly context: TrayMainContext,
    private readonly menuController: TrayMenuController
  ) {}

  watch() {
    this._watchSecondaryWindow()
    this._watchLocale()
  }

  private _watchSecondaryWindow() {
    const { mobxUtils, windowManager } = this.context

    mobxUtils.reaction(
      () => [
        windowManager.secondaryWindow.settings.enabled,
        windowManager.secondaryWindow.state.ready
      ],
      ([enabled, ready]) => {
        if (enabled && ready) {
          this.menuController.secondaryWindowDevTrayItem.enabled = true
          this.menuController.secondaryWindowTrayItem.enabled = true
        } else {
          this.menuController.secondaryWindowDevTrayItem.enabled = false
          this.menuController.secondaryWindowTrayItem.enabled = false
        }
      },
      { fireImmediately: true, equals: compareShallow }
    )
  }

  private _watchLocale() {
    this.context.mobxUtils.reaction(
      () => this.context.appCommon.settings.locale,
      () => {
        this.menuController.rebuild()
      }
    )
  }
}
