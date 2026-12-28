import { AppCommonRenderer } from '@renderer-shared/shards/app-common'
import { AkariIpcRenderer } from '@renderer-shared/shards/ipc'
import { LeagueClientRenderer } from '@renderer-shared/shards/league-client'
import { LeagueClientUxRenderer } from '@renderer-shared/shards/league-client-ux'
import { SettingUtilsRenderer } from '@renderer-shared/shards/setting-utils'
import { SetupInAppScopeRenderer } from '@renderer-shared/shards/setup-in-app-scope'
import { Dep, IAkariShardInitDispose, Shard } from '@shared/akari-shard'

import { watchAutoReconnectNotification } from './connection-notifications'
import {
  NEVER_SHOW_BAD_SGP_CONNECTION_SETTING_KEY,
  SIMPLE_NOTIFICATIONS_RENDERER_NAMESPACE,
  type SimpleNotificationsRendererContext
} from './context'
import { registerDeclarationModal } from './declaration-modal'
import { createElevatedStartupNotificationSetup } from './elevated-startup-notification'
import { registerFunnyPricingModal } from './funny-pricing-modal'
import { watchSpecialKeyboardCombo } from './keyboard-combo-controller'
import { registerNoticeModal } from './notice-modal'
import { watchQueueingProgress } from './queueing-progress-task'
import { useSimpleNotificationsStore } from './store'
import {
  watchAskUserToRunAsAdministrator,
  watchBadSgpConnectionWarning,
  watchCannotGetUxCommandLine,
  watchHigherVersionDbWarning,
  watchRunInTempDirWarning
} from './system-warning-dialogs'

/**
 * 主窗口常驻通知中心。
 */
@Shard(SimpleNotificationsRenderer.id)
export class SimpleNotificationsRenderer implements IAkariShardInitDispose {
  static id = SIMPLE_NOTIFICATIONS_RENDERER_NAMESPACE

  static NEVER_SHOW_BAD_SGP_CONNECTION_SETTING_KEY = NEVER_SHOW_BAD_SGP_CONNECTION_SETTING_KEY

  private readonly context: SimpleNotificationsRendererContext

  constructor(
    @Dep(AppCommonRenderer) readonly appCommon: AppCommonRenderer,
    @Dep(SettingUtilsRenderer) private readonly settingUtils: SettingUtilsRenderer,
    @Dep(LeagueClientRenderer) leagueClient: LeagueClientRenderer,
    @Dep(SetupInAppScopeRenderer) private readonly setupInAppScope: SetupInAppScopeRenderer,
    @Dep(LeagueClientUxRenderer) readonly leagueClientUx: LeagueClientUxRenderer,
    @Dep(AkariIpcRenderer) readonly ipc: AkariIpcRenderer
  ) {
    this.context = {
      appCommon,
      settingUtils,
      leagueClient,
      setupInAppScope,
      leagueClientUx,
      ipc
    }
  }

  async onInit() {
    const simpleNotificationsStore = useSimpleNotificationsStore()

    await this.settingUtils.savedPropVue(
      SimpleNotificationsRenderer.id,
      simpleNotificationsStore,
      'lastNoticeRevision'
    )

    registerDeclarationModal(this.context)
    registerNoticeModal(this.context)
    registerFunnyPricingModal(this.context)

    this.setupInAppScope.addSetupFn(createElevatedStartupNotificationSetup())
    this.setupInAppScope.addSetupFn(() => watchSpecialKeyboardCombo())
    this.setupInAppScope.addSetupFn(() => watchQueueingProgress())
    this.setupInAppScope.addSetupFn(() => watchAskUserToRunAsAdministrator())
    this.setupInAppScope.addSetupFn(() => watchCannotGetUxCommandLine())
    this.setupInAppScope.addSetupFn(() => watchHigherVersionDbWarning())
    this.setupInAppScope.addSetupFn(() => watchBadSgpConnectionWarning(this.context))
    this.setupInAppScope.addSetupFn(() => watchAutoReconnectNotification())
    this.setupInAppScope.addSetupFn(() => watchRunInTempDirWarning())
  }

  showNoticeModal() {
    const simpleNotificationsStore = useSimpleNotificationsStore()
    simpleNotificationsStore.showNoticeModal = true
  }
}
