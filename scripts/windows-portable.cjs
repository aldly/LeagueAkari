const fs = require('node:fs')
const path = require('node:path')

// electron-builder empties appOutDir before packing. Keep active profiles out of that step.
function assertCleanBuildDirectory(directory) {
  if (!fs.existsSync(directory)) return

  const hasProfile = fs
    .readdirSync(directory)
    .some((name) =>
      /^(LeagueAkari\.db(?:-.*)?|base-config\.json|akari-profile\.json|AkariConfig|AkariCache)$/i.test(
        name
      )
    )
  if (hasProfile) {
    throw new Error(
      `Portable data found in ${directory}. Use yarn build:win with a clean staging directory.`
    )
  }
}

module.exports = function beforePack({ electronPlatformName, appOutDir }) {
  if (electronPlatformName === 'win32') assertCleanBuildDirectory(appOutDir)
}

function deployWindowsBuild(output) {
  const staging = path.join(output, '.win-build')
  const builds = fs.readdirSync(staging).filter((name) => /^win(?:-\w+)?-unpacked$/.test(name))
  if (builds.length === 0) throw new Error('Missing unpacked Windows application')

  for (const name of builds) {
    const source = path.join(staging, name)
    assertCleanBuildDirectory(source)
    fs.accessSync(path.join(source, 'LeagueAkari.exe'))
    fs.accessSync(path.join(source, 'resources', 'app.asar'))
    // Merge the clean package into the live directory, preserving files created at runtime.
    fs.cpSync(source, path.join(output, name), { recursive: true })
  }

  for (const name of fs.readdirSync(staging)) {
    if (name.endsWith('.7z')) {
      fs.copyFileSync(path.join(staging, name), path.join(output, name))
    }
  }
}

if (require.main === module) {
  deployWindowsBuild(path.resolve(__dirname, '..', 'dist'))
}
