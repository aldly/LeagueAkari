import type { AkariIpcRenderer } from '../ipc'
import type { PiniaMobxUtilsRenderer } from '../pinia-mobx-utils'
import type { SettingUtilsRenderer } from '../setting-utils'

export const WINDOW_MANAGER_RENDERER_NAMESPACE = 'window-manager-renderer'
export const WINDOW_MANAGER_MAIN_NAMESPACE = 'window-manager-main'
export const MAIN_WINDOW_MAIN_NAMESPACE = 'window-manager-main/main-window'
export const SECONDARY_WINDOW_MAIN_NAMESPACE = 'window-manager-main/secondary-window'

export interface WindowManagerRendererContext {
  ipc: AkariIpcRenderer
  setting: SettingUtilsRenderer
  pm: PiniaMobxUtilsRenderer
}
