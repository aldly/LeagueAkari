import { DEEP_LINK_PROTOCOL_DEV, DEEP_LINK_PROTOCOL_PROD } from '@main/utils/deep-link'
import updateExecutablePath from '@resources/akari-updater.exe?asset'
import { app } from 'electron'
import cp from 'node:child_process'
import ofs from 'node:original-fs'
import path from 'node:path'

import type { AppCommonMainContext } from '../context'
import { createUninstallUpdaterArguments } from './command'
import { shouldUninstallWithUpdater } from './platform'

export async function uninstallApp(context: AppCommonMainContext) {
  if (!app.isPackaged || !shouldUninstallWithUpdater()) {
    context.logger.info('Uninstall unavailable in this build', {
      platform: process.platform
    })
    return { result: 'failed', reason: 'unsupported-build' }
  }

  const appPath = path.dirname(app.getPath('exe'))

  const copiedExecutablePath = path.join(app.getPath('temp'), 'akari-updater.exe')

  await ofs.promises.copyFile(
    updateExecutablePath.replace('app.asar', 'app.asar.unpacked'),
    copiedExecutablePath
  )

  const c = cp.spawn(
    copiedExecutablePath,
    createUninstallUpdaterArguments({
      locale: context.settings.locale,
      appIds: [DEEP_LINK_PROTOCOL_PROD, DEEP_LINK_PROTOCOL_DEV],
      appPath
    }),
    {
      detached: true,
      stdio: 'ignore',
      cwd: app.getPath('temp')
    }
  )

  c.unref()

  app.exit()
  return { result: 'ok' }
}
