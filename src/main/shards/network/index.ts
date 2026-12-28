import { IAkariShardInitDispose, Shard } from '@shared/akari-shard'
import type { CreateAxiosDefaults } from 'axios'
import { session } from 'electron'

import { type AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { createNetworkAxiosClient } from './axios-client'
import { NETWORK_MAIN_NAMESPACE, NETWORK_SESSION_PARTITION } from './context'

@Shard(NetworkMain.id)
export class NetworkMain implements IAkariShardInitDispose {
  static id = NETWORK_MAIN_NAMESPACE

  private readonly _session = session.fromPartition(NETWORK_SESSION_PARTITION, { cache: false })
  private readonly _logger: AkariLogger

  constructor(loggerFactory: LoggerFactoryMain) {
    this._logger = loggerFactory.create(NetworkMain.id)
  }

  createAxiosClient(defaults: CreateAxiosDefaults = {}) {
    return createNetworkAxiosClient(this._session, defaults)
  }

  async onDispose() {
    try {
      await this._session.closeAllConnections()
    } catch (error) {
      this._logger.warn('Failed to close network connections during disposal', error)
    }
  }
}
