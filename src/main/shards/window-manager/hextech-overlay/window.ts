import { is } from '@electron-toolkit/utils'
import { type ControlPress, HEXTECH_NAMESPACE, type Rect } from '@shared/shards/hextech'
import { BrowserWindow, type Rectangle, screen } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'

import type { WindowManagerMainContext } from '../context'

const rects = z
  .array(
    z.object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      w: z.number().positive().max(1),
      h: z.number().positive().max(1)
    })
  )
  .max(32)

// Keep the drawing surface permanently click-through. A separate non-activating
// window has a native region containing only the visible controls.
export class HextechOverlayWindow {
  private _window: BrowserWindow | null = null
  private _controls: BrowserWindow | null = null
  private _ready = false
  private _area: Rectangle | null = null
  private _registered = false
  private _regions: Rect[] = []
  private readonly _partition = 'hextech-overlay'

  constructor(private readonly _context: WindowManagerMainContext) {}

  get controlsHandle() {
    const controls = this._controls
    if (process.platform !== 'win32' || !this._area || !controls || controls.isDestroyed())
      return '0'
    return controls.getNativeWindowHandle().readBigUInt64LE().toString()
  }

  press(target: string, { x, y, at }: ControlPress) {
    const controls = this._controls
    if (
      !this._ready ||
      !controls ||
      target === '0' ||
      target !== this.controlsHandle ||
      !controls.isVisible()
    )
      return
    if (!this._regions.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) return

    this._context.ipc.sendEventToWebContents(
      controls.webContents,
      HEXTECH_NAMESPACE,
      'control-press',
      { x, y, at }
    )
  }

  private _createLayer(layer: 'surface' | 'controls') {
    const window = new BrowserWindow({
      title: layer === 'surface' ? 'Akari · Hextech' : 'Akari · Hextech Controls',
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      focusable: false,
      skipTaskbar: true,
      fullscreenable: false,
      movable: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      acceptFirstMouse: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        partition: this._partition,
        contextIsolation: true,
        sandbox: false,
        backgroundThrottling: false,
        spellcheck: false,
        additionalArguments: ['--akari-window-type=hextech-overlay']
      }
    })
    if (layer === 'surface') window.setIgnoreMouseEvents(true, { forward: true })
    window.setAlwaysOnTop(true, 'screen-saver')
    window.setContentProtection(this._context.windowManager.settings.contentProtection)
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event) => event.preventDefault())
    const cleanup = () => {
      if (this._window === window || this._controls === window) this.close()
    }
    window.once('closed', cleanup)
    window.webContents.once('render-process-gone', cleanup)
    return window
  }

  private _load(window: BrowserWindow, layer: 'surface' | 'controls') {
    const url = process.env.ELECTRON_RENDERER_URL
    return is.dev && url
      ? window.loadURL(url + '/hextech-overlay.html?layer=' + layer)
      : window.loadFile(join(__dirname, '../renderer/hextech-overlay.html'), { query: { layer } })
  }

  private _create() {
    if (!this._registered) {
      this._context.protocol.registerPartition(this._partition)
      this._registered = true
    }
    const surface = this._createLayer('surface')
    this._window = surface
    const controls = this._createLayer('controls')
    this._controls = controls
    void Promise.all([this._load(surface, 'surface'), this._load(controls, 'controls')])
      .then(() => {
        if (this._window !== surface || this._controls !== controls) return
        this._ready = true
        this._present()
      })
      .catch(() => {
        if (this._window !== surface) return
        this._context.logger.warn('Failed to load Hextech overlay')
        this.close()
      })
  }

  show(area: Rectangle) {
    if (process.platform !== 'win32') return
    const last = this._area
    if (
      this._window &&
      last &&
      area.x === last.x &&
      area.y === last.y &&
      area.width === last.width &&
      area.height === last.height
    )
      return
    this._area = area
    if (!this._window) this._create()
    this._present()
  }

  private _present() {
    const surface = this._window
    const controls = this._controls
    if (!this._ready || !surface || !controls || !this._area) return

    const bounds = screen.screenToDipRect(surface, this._area)
    if (controls.isVisible()) controls.hide()
    surface.setBounds(bounds, false)
    controls.setBounds(bounds, false)
    if (!surface.isVisible()) surface.showInactive()
    this._shapeControls()
  }

  setHitRegions(senderId: number, regions: unknown) {
    if (this._controls?.webContents.id !== senderId) return
    this._regions = rects.safeParse(regions).data ?? []
    this._shapeControls()
  }

  private _shapeControls() {
    const controls = this._controls
    if (!this._ready || !this._area || !controls) return
    const { width, height } = controls.getContentBounds()
    const shape = this._regions
      .map((region) => {
        const x = Math.floor(region.x * width)
        const y = Math.floor(region.y * height)
        const right = Math.min(width, Math.ceil((region.x + region.w) * width))
        const bottom = Math.min(height, Math.ceil((region.y + region.h) * height))
        return { x, y, width: right - x, height: bottom - y }
      })
      .filter((rect) => rect.width > 0 && rect.height > 0)

    // setShape([]) would make the entire window rectangular and block the game.
    if (!shape.length) {
      if (controls.isVisible()) controls.hide()
      return
    }
    try {
      controls.setShape(shape)
      if (!controls.isVisible()) controls.showInactive()
    } catch (error) {
      controls.hide()
      this._context.logger.warn('Failed to position Hextech controls', error)
    }
  }

  setInteractive(senderId: number, interactive: boolean) {
    // A legacy hover hint must never enable input on the full drawing surface.
    if (interactive && this._controls?.webContents.id === senderId) this._shapeControls()
  }

  hide() {
    this._area = null
    this._controls?.hide()
    this._window?.hide()
  }

  close() {
    this._area = null
    this._ready = false
    this._regions = []
    const layers = [this._controls, this._window]
    this._controls = null
    this._window = null
    for (const layer of layers) {
      if (layer && !layer.isDestroyed()) layer.destroy()
    }
  }

  dispose() {
    this.close()
    if (this._registered) {
      this._context.protocol.unregisterPartition(this._partition)
      this._registered = false
    }
  }
}
