import 'reflect-metadata'

import { app, dialog } from 'electron'

import { waitForAdministratorRelaunchParent } from './administrator-relaunch'
import { bootstrap } from './bootstrap'
import { configureWindowsDataPaths } from './bootstrap/portable-data'

if (process.platform === 'win32') {
  app.setAppUserModelId('sugar.cocoa.league-akari')
}

function start() {
  try {
    waitForAdministratorRelaunchParent()
  } catch (error) {
    dialog.showErrorBox('League Akari: administrator relaunch failed', String(error))
    app.exit(1)
    return
  }

  if (process.platform === 'win32') {
    try {
      configureWindowsDataPaths(app)
    } catch (error) {
      dialog.showErrorBox(
        'League Akari',
        `无法打开便携版数据目录。请将程序解压到可写入的文件夹。\nUnable to open portable data. Extract the app to a writable folder.\n\n${String(error)}`
      )
      app.exit(1)
      return
    }
  }

  if (app.requestSingleInstanceLock()) {
    bootstrap()
  } else {
    app.quit()
  }
}

start()
