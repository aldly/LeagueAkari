import type { App } from 'electron'
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

function portableProfile(executable: string) {
  const folder = dirname(executable)
  const pointer = join(folder, 'akari-profile.json')
  if (!existsSync(pointer)) return folder

  // An explicitly linked portable build must never create a blank profile
  // when the original installation has been moved or is unavailable.
  const directory: unknown = JSON.parse(
    readFileSync(pointer, 'utf8').replace(/^\uFEFF/, '')
  ).directory
  if (
    typeof directory !== 'string' ||
    !directory.trim() ||
    isAbsolute(directory) ||
    directory.includes(':')
  ) {
    throw new Error('Invalid relative path in akari-profile.json')
  }
  const profile = realpathSync.native(resolve(folder, directory))
  if (!statSync(join(profile, 'LeagueAkari.db')).isFile())
    throw new Error('Missing linked LeagueAkari.db')
  return profile
}

// Configure this before requesting the single-instance lock or reading any settings.
export function configureWindowsDataPaths(
  app: Pick<App, 'isPackaged' | 'getPath' | 'getAppPath' | 'setPath'>
) {
  const dataDir = app.isPackaged
    ? portableProfile(app.getPath('exe'))
    : join(app.getAppPath(), '.akari-dev')
  const cacheDir = join(dataDir, 'AkariCache')

  mkdirSync(cacheDir, { recursive: true })
  app.setPath('userData', dataDir)
  app.setPath('sessionData', cacheDir)
}
