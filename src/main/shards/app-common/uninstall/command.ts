export interface UninstallUpdaterArgumentsOptions {
  locale: string
  appIds: readonly string[]
  appPath: string
}

export function createUninstallUpdaterArguments(options: UninstallUpdaterArgumentsOptions) {
  return [
    '--lang',
    options.locale,
    '--executable',
    'LeagueAkari.exe',
    'uninstall',
    ...options.appIds.flatMap((appId) => ['--app-id', appId]),
    '--dirs-to-remove',
    options.appPath
  ]
}
