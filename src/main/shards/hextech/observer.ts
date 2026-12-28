import type { Observation } from '@shared/shards/hextech'
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

import type { AkariLogger } from '../logger-factory'

export class GameObserver {
  private _child?: ChildProcessWithoutNullStreams
  private _flags = -1
  private _target = '0'
  private _retryAt = 0

  constructor(
    private readonly _logger: AkariLogger,
    private readonly _receive: (event: Observation) => void,
    private readonly _onError: () => void,
    private readonly _getControls: () => string
  ) {}

  update(flags: number) {
    if (process.platform !== 'win32' || Date.now() < this._retryAt) return
    if (!this._child) {
      const exe = join(__dirname, 'hextech-observer.exe').replace(
        /app\.asar([\\/])/,
        'app.asar.unpacked$1'
      )
      const child = spawn(exe, [], { windowsHide: true, stdio: 'pipe' })
      this._child = child
      const lines = createInterface({ input: child.stdout })
      const failed = () => {
        if (this._child !== child) return
        this._logger.warn('Hextech screen observer unavailable')
        this.stop()
        this._retryAt = Date.now() + 15_000
        this._onError()
      }
      lines.on('line', (line) => {
        if (this._child !== child) return
        try {
          if (line.length > 65536) throw new Error('Oversized observation')
          this._receive(JSON.parse(line) as Observation)
        } catch {
          failed()
        }
      })
      child.stderr.resume()
      child.stdin.on('error', failed)
      child.once('error', failed)
      child.once('exit', failed)
    }
    if (flags !== this._flags) {
      this._flags = flags
      this._child.stdin.write(flags + String.fromCharCode(10))
    }
    const target = this._getControls()
    if (target !== this._target) {
      this._target = target
      this._child.stdin.write('controls=' + target + '\n')
    }
  }

  stop() {
    const child = this._child
    this._child = undefined
    this._flags = -1
    this._target = '0'
    if (child) {
      child.stdin.end()
      child.kill()
    }
  }
}
