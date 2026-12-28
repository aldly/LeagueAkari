const { execFileSync } = require('node:child_process')
const { join, resolve } = require('node:path')
const { mkdirSync } = require('node:fs')

function buildObserver(output) {
  if (process.platform !== 'win32') return
  const root = process.env.SystemRoot
  const framework = join(root, 'Microsoft.NET', 'Framework64', 'v4.0.30319')
  const metadata = join(root, 'System32', 'WinMetadata')
  const source = resolve(__dirname, '../native/win32-x64/hextech')
  mkdirSync(output, { recursive: true })
  execFileSync(
    join(framework, 'csc.exe'),
    [
      '/nologo',
      '/platform:x64',
      '/target:exe',
      '/optimize+',
      '/codepage:65001',
      '/out:' + join(output, 'hextech-observer.exe'),
      '/r:System.Drawing.dll',
      '/r:System.Windows.Forms.dll',
      '/r:System.Web.Extensions.dll',
      ...[
        'System.Runtime',
        'System.Runtime.WindowsRuntime',
        'System.Runtime.InteropServices.WindowsRuntime'
      ].map((name) => '/r:' + join(framework, name + '.dll')),
      ...['Foundation', 'Globalization', 'Media', 'Graphics', 'Storage'].map(
        (name) => '/r:' + join(metadata, 'Windows.' + name + '.winmd')
      ),
      '/resource:' + join(source, 'festival-badge.png') + ',festival-badge.png',
      ...[
        'Recognition',
        'Vision',
        'Observer',
        'GameInput',
        'ControlPointer',
        'ScoreboardProbe',
        'FestivalBadge'
      ].map((file) => join(source, file + '.cs'))
    ],
    { stdio: 'inherit', windowsHide: true }
  )
}

if (require.main === module) buildObserver(resolve(__dirname, '../out/main'))
module.exports = buildObserver
