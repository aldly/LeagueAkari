import { type IAkariShardInitDispose, Shard } from '@shared/akari-shard'
import { HEXTECH_NAMESPACE, type OverlayCommand } from '@shared/shards/hextech'
import { isInActiveGame } from '@shared/types/league-client/gameflow'
import { app, shell } from 'electron'
import { reaction, runInAction } from 'mobx'
import { join } from 'node:path'

import { AkariProtocolMain } from '../akari-protocol'
import { GameClientMain } from '../game-client'
import { AkariIpcMain } from '../ipc'
import { LeagueClientMain } from '../league-client'
import { type AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { MobxUtilsMain } from '../mobx-utils'
import { SettingFactoryMain } from '../setting-factory'
import type { SetterSettingService } from '../setting-factory/setter-setting-service'
import { WindowManagerMain } from '../window-manager'
import { DataLoader } from './data-loader'
import { MatchController } from './match-controller'
import { PlansController } from './plans-controller'
import { HextechState, historySchema, preferencesSchema } from './state'
import { SyncController } from './sync-controller'

@Shard(HextechMain.id)
export class HextechMain implements IAkariShardInitDispose {
  static id = HEXTECH_NAMESPACE
  readonly state = new HextechState()
  private readonly _settings: SetterSettingService<HextechState>
  private readonly _loader: DataLoader
  private readonly _sync: SyncController
  private readonly _match: MatchController
  private readonly _plans: PlansController
  private readonly _logger: AkariLogger
  private _watch?: () => void

  constructor(
    private readonly _ipc: AkariIpcMain,
    private readonly _mobx: MobxUtilsMain,
    private readonly _protocol: AkariProtocolMain,
    private readonly _league: LeagueClientMain,
    private readonly _windows: WindowManagerMain,
    game: GameClientMain,
    settings: SettingFactoryMain,
    logger: LoggerFactoryMain
  ) {
    this._logger = logger.create(HextechMain.id)
    this._settings = settings.register(
      HextechMain.id,
      {
        preferences: { default: this.state.preferences, schema: preferencesSchema },
        history: { default: [], schema: historySchema }
      },
      this.state
    )
    this._loader = new DataLoader(
      join(app.getAppPath(), 'resources', 'hextech'),
      join(app.getPath('userData'), 'AkariConfig', HextechMain.id),
      this._logger
    )
    this._sync = new SyncController(
      this.state,
      this._loader,
      this._settings,
      () => this._busy(),
      this._logger
    )
    this._match = new MatchController(
      this.state,
      this._loader,
      game,
      this._league,
      this._windows.hextechOverlay,
      this._logger
    )
    this._plans = new PlansController(this.state, this._settings, this._logger, this._loader)
  }

  private _busy() {
    const phase = this._league.data.gameflow.phase
    return isInActiveGame(phase) || phase === 'ChampSelect' || phase === 'ReadyCheck'
  }

  async onInit() {
    await this._settings.applyToState()
    await this._plans.load()
    this._protocol.registerDomain('hextech', (uri) => this._loader.icon(uri))
    this._mobx.propSync(HextechMain.id, 'state', this.state, [
      'catalog',
      'status',
      'controls',
      'match',
      'preferences',
      'plans',
      'plansProtected',
      'history',
      'syncing',
      'authorCount'
    ])
    this._registerIpc()
    try {
      const library = await this._loader.load()
      runInAction(() => {
        this.state.catalog = library.catalog
        this.state.authorCount = library.archive.guides.length
      })
    } catch {
      this._logger.warn('Failed to load bundled Hextech resources')
      runInAction(() => {
        this.state.status = 'error'
      })
    }
  }

  async onFinish() {
    if (!this.state.catalog) return
    this._match.start()
    this._watch = reaction(
      () => [this._busy(), this.state.preferences.autoSync, this.state.preferences.repository],
      () => this._sync.schedule(),
      { fireImmediately: true }
    )
  }

  private _registerIpc() {
    this._ipc.onCall(HextechMain.id, 'book', (_, heroId: number) =>
      Number.isSafeInteger(heroId) ? this._loader.library?.book(heroId) : null
    )
    this._ipc.onCall(HextechMain.id, 'save', (_, plan: unknown) => this._plans.save(plan))
    this._ipc.onCall(HextechMain.id, 'remove', (_, id: string, revision: number) =>
      this._plans.remove(id, revision)
    )
    this._ipc.onCall(HextechMain.id, 'sync', () => this._sync.sync())
    this._ipc.onCall(HextechMain.id, 'overlayCommand', (_, command: OverlayCommand) =>
      this._match.command(command)
    )
    this._ipc.onCall(HextechMain.id, 'setInteractive', (event, interactive: boolean) =>
      this._windows.hextechOverlay.setInteractive(event.sender.id, interactive === true)
    )
    this._ipc.onCall(HextechMain.id, 'setHitRegions', (event, regions: unknown) =>
      this._windows.hextechOverlay.setHitRegions(event.sender.id, regions)
    )
    this._ipc.onCall(HextechMain.id, 'openSource', (_, target: string) => {
      if (target === 'source') return shell.openExternal('https://github.com/czgreat/aramhex-data')
      if (target === 'popularity') return shell.openExternal('https://arammayhem.com/data/')
      if (target === 'license')
        return shell.openExternal('https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans')
      if (target === 'guides')
        return shell.openExternal('https://github.com/yuejianli-z/Hextech-ARAM-Cheat-Sheet')
      if (typeof target === 'string' && /^BV[0-9A-Za-z]{10}$/.test(target))
        return shell.openExternal('https://www.bilibili.com/video/' + target + '/')
      return undefined
    })
  }

  async onDispose() {
    this._watch?.()
    this._sync.dispose()
    this._match.dispose()
    this._protocol.unregisterDomain('hextech')
  }
}
