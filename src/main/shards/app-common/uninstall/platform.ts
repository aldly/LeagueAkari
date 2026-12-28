export function shouldUninstallWithUpdater(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
) {
  return platform === 'win32' && arch === 'x64'
}
