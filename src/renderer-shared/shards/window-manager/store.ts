import {
  type BackgroundMaterialSetting,
  type DownloadTask,
  type MainWindowCloseAction,
  SECONDARY_WINDOW_AUTO_SHOW_STAGES
} from '@shared/shards/window-manager'
import { defineStore } from 'pinia'
import { ref, shallowReactive, shallowRef } from 'vue'

export function useBasicWindowStates() {
  const status = ref<'normal' | 'maximized' | 'minimized'>('normal')
  const focus = ref<'focused' | 'blurred'>('blurred')
  const show = ref(false)
  const bounds = ref(null)
  const ready = ref(false)

  return {
    status,
    focus,
    bounds,
    show,
    ready
  }
}

export const useWindowManagerStore = defineStore('shard:window-manager-renderer', () => {
  const settings = shallowReactive({
    backgroundMaterial: 'none' as BackgroundMaterialSetting,
    contentProtection: false
  })

  const supportsMica = ref(false)
  const supportsSystemBackgroundMaterial = ref(false)
  const systemBackgroundMaterialActive = ref(false)

  const downloadTasks = shallowRef<DownloadTask[]>([])

  return {
    settings,
    supportsMica,
    supportsSystemBackgroundMaterial,
    systemBackgroundMaterialActive,
    downloadTasks
  }
})

export const useMainWindowStore = defineStore('shard:window-manager-renderer/main-window', () => {
  const settings = shallowReactive({
    closeAction: 'ask' as MainWindowCloseAction,
    opacity: 1,
    pinned: false
  })

  const basicWindowState = useBasicWindowStates()

  return {
    settings,
    ...basicWindowState
  }
})

export const useSecondaryWindowStore = defineStore(
  'shard:window-manager-renderer/secondary-window',
  () => {
    const settings = shallowReactive({
      enabled: true,
      autoShowStages: [...SECONDARY_WINDOW_AUTO_SHOW_STAGES],
      opacity: 0.9,
      pinned: true,
      showShortcut: null as string | null
    })

    const basicWindowState = useBasicWindowStates()

    return {
      settings,
      ...basicWindowState
    }
  }
)
