<template>
  <NScrollbar class="h-full">
    <div class="flex flex-col gap-6">
      <SettingsSection setting-id="app.basic" :title="t('settings.app.basic.title')">
        <SettingsRow
          setting-id="app.basic.close-action"
          :label="t('settings.app.basic.mainWindowCloseAction.label')"
          :label-description="t('settings.app.basic.mainWindowCloseAction.description')"
          :label-width="400"
        >
          <NSelect
            class="w-40!"
            size="small"
            :value="mws.settings.closeAction"
            @update:value="(val) => wm.mainWindow.setCloseAction(val)"
            :options="closeActions"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="app.basic.locale"
          :label="t('settings.app.basic.locale.label')"
          :label-description="t('settings.app.basic.locale.description')"
          :label-width="400"
        >
          <NSelect
            class="w-40!"
            size="small"
            :value="as.settings.locale"
            @update:value="(val) => app.setLocale(val)"
            :options="locales"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="app.basic.preferred-lol-source"
          :label="t('settings.app.basic.preferredLolSource.label')"
          :label-description="t('settings.app.basic.preferredLolSource.description')"
          :label-width="400"
          align="start"
        >
          <div class="flex max-w-full flex-col items-end gap-2">
            <NSelect
              class="w-40!"
              size="small"
              :value="as.settings.preferredLolSource"
              @update:value="(val) => app.setPreferredLolSource(val)"
              :options="lolSourceOptions"
            />
            <NPopover>
              <template #trigger>
                <div class="hover-text">
                  {{ t('settings.app.basic.preferredLolSource.howToChoose') }}
                </div>
              </template>
              <div class="max-w-[320px]">
                <div class="mb-2">
                  <div class="flex h-5.5 items-center">
                    <span class="text-xs font-bold">{{
                      t('settings.app.basic.preferredLolSource.tip.sgp.title')
                    }}</span>
                  </div>
                  <div class="text-[11px] leading-relaxed">
                    <div class="text-la-fg/70 dark:text-la-fg/85">
                      · {{ t('settings.app.basic.preferredLolSource.tip.sgp.feature1') }}
                    </div>
                    <div class="text-la-fg/70 dark:text-la-fg/85">
                      · {{ t('settings.app.basic.preferredLolSource.tip.sgp.feature2') }}
                    </div>
                    <div class="text-la-fg/70 dark:text-la-fg/85">
                      · {{ t('settings.app.basic.preferredLolSource.tip.sgp.feature3') }}
                    </div>
                  </div>
                  <div class="mt-1 text-[11px] text-orange-600 dark:text-orange-400">
                    ⚠️ {{ t('settings.app.basic.preferredLolSource.tip.sgp.warning') }}
                  </div>
                </div>
                <div>
                  <div class="mb-1 flex h-5.5 items-center">
                    <span class="text-xs font-bold">{{
                      t('settings.app.basic.preferredLolSource.tip.lcu.title')
                    }}</span>
                  </div>
                  <div class="text-[11px] leading-relaxed">
                    <div class="text-la-fg/70 dark:text-la-fg/85">
                      · {{ t('settings.app.basic.preferredLolSource.tip.lcu.feature1') }}
                    </div>
                    <div class="text-la-fg/70 dark:text-la-fg/85">
                      · {{ t('settings.app.basic.preferredLolSource.tip.lcu.feature2') }}
                    </div>
                  </div>
                  <div class="mt-1 text-[11px] text-orange-500 dark:text-orange-400">
                    ⚠️ {{ t('settings.app.basic.preferredLolSource.tip.lcu.warning') }}
                  </div>
                </div>
              </div>
            </NPopover>
            <div
              v-if="
                sgps.availability.sgpServerId &&
                as.settings.preferredLolSource === 'sgp' &&
                !sgps.availability.serversSupported.matchHistory
              "
              class="max-w-[320px] text-right text-sm font-bold text-orange-500 dark:text-orange-300"
            >
              {{
                t('settings.app.basic.preferredLolSource.unsupported', {
                  server: sgps.availability.sgpServerId
                })
              }}
            </div>
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection setting-id="app.basic.theme" :title="t('settings.app.basic.theme.label')">
        <ThemePicker large class="p-3" />
      </SettingsSection>

      <SettingsSection
        setting-id="app.main-window-ui"
        :title="t('settings.app.mainWindowUi.title')"
      >
        <SettingsRow
          setting-id="app.main-window-ui.background"
          :label="t('settings.app.mainWindowUi.background.label')"
          :label-description="t('settings.app.mainWindowUi.background.description')"
          :label-width="400"
        >
          <NRadioGroup
            size="small"
            :value="mainWindowBackgroundMode"
            @update:value="handleMainWindowBackgroundModeUpdate"
          >
            <NFlex :size="12">
              <NTooltip
                v-for="option in mainWindowBackgroundModeOptions"
                :key="option.value"
                placement="top"
                :disabled="!option.tooltip"
              >
                <template #trigger>
                  <span class="inline-flex">
                    <NRadio :value="option.value" :disabled="option.disabled">{{
                      option.label
                    }}</NRadio>
                  </span>
                </template>
                <div v-if="option.tooltip" class="max-w-64 text-xs">
                  {{ option.tooltip }}
                </div>
              </NTooltip>
            </NFlex>
          </NRadioGroup>
        </SettingsRow>
        <NCollapseTransition :show="mainWindowBackgroundMode === 'custom-image'">
          <SettingsRow
            setting-id="app.main-window-ui.custom-background"
            :label="t('settings.app.mainWindowUi.customBackground.label')"
            :label-description="t('settings.app.mainWindowUi.customBackground.description')"
            control-full-line
            align="start"
          >
            <div class="flex w-full flex-col gap-3">
              <div>
                <div class="text-la-fg/60 mb-1 text-xs">
                  {{ t('settings.app.mainWindowUi.customBackground.filePath') }}
                </div>
                <div class="flex gap-2">
                  <NInput
                    class="min-w-0 flex-1"
                    size="small"
                    readonly
                    :value="customBackgroundFilePath"
                    :placeholder="t('settings.app.mainWindowUi.customBackground.filePlaceholder')"
                  />
                  <NButton size="small" secondary @click="() => mui.selectCustomBackgroundFile()">
                    {{ t('settings.app.mainWindowUi.customBackground.browse') }}
                  </NButton>
                </div>
              </div>
              <div>
                <div class="text-la-fg/60 mb-1 text-xs">
                  {{ t('settings.app.mainWindowUi.customBackground.overlayStrength') }}
                </div>
                <NSlider
                  :min="0"
                  :max="1"
                  :step="0.01"
                  :value="customBackgroundOverlayStrength"
                  :format-tooltip="(value) => `${Math.round(value * 100)}%`"
                  @update:value="(value) => mui.setCustomBackgroundOverlayStrength(value)"
                />
              </div>
            </div>
          </SettingsRow>
        </NCollapseTransition>
      </SettingsSection>
      <SettingsSection
        setting-id="app.lcu-connection"
        :title="t('settings.app.lcConnection.title')"
      >
        <SettingsRow
          setting-id="app.lcu-connection.auto-connect"
          :label="t('settings.app.lcConnection.autoConnect.label')"
          :label-description="t('settings.app.lcConnection.autoConnect.description')"
          :label-width="400"
        >
          <NSwitch
            size="small"
            :value="lcs.settings.autoConnect"
            @update:value="(val: boolean) => lc.setAutoConnect(val)"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="app.lcu-connection.use-wmi"
          v-if="as.isWindows"
          :label="t('settings.app.lcConnection.useWmi.label')"
          :label-description="t('settings.app.lcConnection.useWmi.description')"
          :label-width="400"
        >
          <NSwitch
            size="small"
            :value="lcus.settings.useWmi"
            @update:value="(val: boolean) => lcu.setUseWmi(val)"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="app.lcu-connection.rebuild-wmi"
          v-if="as.isWindows"
          :label="t('settings.app.lcConnection.rebuildWmi.label')"
          :label-description="t('settings.app.lcConnection.rebuildWmi.description')"
          :label-width="400"
        >
          <NButton size="small" @click="() => lcu.rebuildWmi()" type="warning">
            {{ t('settings.app.lcConnection.rebuildWmi.rebuildButton') }}
          </NButton>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection setting-id="app.misc" :title="t('settings.app.misc.title')">
        <SettingsRow
          setting-id="app.misc.log-level"
          :label="t('settings.app.misc.logLevel.label')"
          :label-description="t('settings.app.misc.logLevel.description')"
          :label-width="400"
        >
          <NSelect
            class="w-40!"
            size="small"
            :value="ls.logLevel"
            @update:value="(val) => lg.setLogLevel(val)"
            :options="logLevels"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="app.misc.disable-hardware-acceleration"
          :label="t('settings.app.misc.disableHardwareAcceleration.label')"
          :label-description="t('settings.app.misc.disableHardwareAcceleration.description')"
          :label-width="400"
        >
          <NSwitch
            size="small"
            :value="as.baseConfig?.disableHardwareAcceleration ?? false"
            @update:value="(val: boolean) => handleDisableHardwareAcceleration(val)"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="app.misc.uninstall"
          :label="t('settings.app.misc.uninstallApp.label')"
          :label-description="t('settings.app.misc.uninstallApp.description')"
          :label-width="400"
        >
          <NButton size="small" type="error" @click="() => handleUninstallApp()">
            {{ t('settings.app.misc.uninstallApp.button') }}
          </NButton>
        </SettingsRow>
      </SettingsSection>
    </div>
  </NScrollbar>
</template>

<script setup lang="ts">
import SettingsRow from '@renderer-shared/components/settings-navigation/SettingsRow.vue'
import SettingsSection from '@renderer-shared/components/settings-navigation/SettingsSection.vue'
import { useInstance } from '@renderer-shared/shards'
import { useAkariNavigationStep } from '@renderer-shared/shards/akari-navigation'
import { AppCommonRenderer } from '@renderer-shared/shards/app-common'
import { useAppCommonStore } from '@renderer-shared/shards/app-common/store'
import { LeagueClientRenderer } from '@renderer-shared/shards/league-client'
import { LeagueClientUxRenderer } from '@renderer-shared/shards/league-client-ux'
import { useLeagueClientUxStore } from '@renderer-shared/shards/league-client-ux/store'
import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'
import { LoggerRenderer } from '@renderer-shared/shards/logger'
import { useLoggerStore } from '@renderer-shared/shards/logger/store'
import { useSgpStore } from '@renderer-shared/shards/sgp/store'
import { WindowManagerRenderer } from '@renderer-shared/shards/window-manager'
import {
  useMainWindowStore,
  useWindowManagerStore
} from '@renderer-shared/shards/window-manager/store'
import ThemePicker from '@main-window/components/theme-picker/ThemePicker.vue'
import { useTranslation } from 'i18next-vue'
import {
  NButton,
  NCollapseTransition,
  NFlex,
  NInput,
  NPopover,
  NRadio,
  NRadioGroup,
  NScrollbar,
  NSelect,
  NSlider,
  NSwitch,
  NTooltip,
  useDialog
} from 'naive-ui'
import { computed } from 'vue'

import {
  MainWindowUiRenderer,
  type MainWindowBackgroundMode
} from '@main-window/shards/main-window-ui'

import { APP_SETTINGS_NAVIGATION_STEP_KEY, type AppSettingsNavigationPayload } from './navigation'

const { t } = useTranslation()

const lcus = useLeagueClientUxStore()
const lcs = useLeagueClientStore()
const sgps = useSgpStore()
const wms = useWindowManagerStore()
const as = useAppCommonStore()
const mws = useMainWindowStore()
const ls = useLoggerStore()
const wm = useInstance(WindowManagerRenderer)
const mui = useInstance(MainWindowUiRenderer)
const app = useInstance(AppCommonRenderer)
const lcu = useInstance(LeagueClientUxRenderer)
const lc = useInstance(LeagueClientRenderer)
const lg = useInstance(LoggerRenderer)

useAkariNavigationStep<AppSettingsNavigationPayload>({
  key: APP_SETTINGS_NAVIGATION_STEP_KEY,
  activate: (payload) => {
    if (payload === 'windows-only' && !as.isWindows) {
      return { status: 'unavailable', reason: 'windows-only-setting' }
    }

    return undefined
  }
})

const closeActions = computed(() => {
  return [
    {
      label: t('settings.app.basic.mainWindowCloseAction.options.minimize-to-tray'),
      value: 'minimize-to-tray'
    },
    { label: t('settings.app.basic.mainWindowCloseAction.options.quit'), value: 'quit' },
    { label: t('settings.app.basic.mainWindowCloseAction.options.ask'), value: 'ask' }
  ]
})

const locales = [
  { label: '中文', value: 'zh-CN' },
  { label: 'English', value: 'en' }
]

const lolSourceOptions = [
  { label: 'SGP', value: 'sgp' },
  { label: 'LCU', value: 'lcu' }
]

const logLevels = [
  { label: 'Info', value: 'info' },
  { label: 'Warn', value: 'warn' },
  { label: 'Error', value: 'error' },
  { label: 'Debug', value: 'debug' }
]

const mainWindowBackgroundMode = mui.useBackgroundMode()
const { filePath: customBackgroundFilePath, overlayStrength: customBackgroundOverlayStrength } =
  mui.useCustomBackgroundSettings()

const mainWindowBackgroundModeOptions = computed(() => {
  return [
    {
      label: t('settings.app.mainWindowUi.background.options.profileSkin'),
      value: 'profile-skin',
      tooltip: t('settings.app.mainWindowUi.background.tooltips.profileSkin')
    },
    {
      label: t('settings.app.mainWindowUi.background.options.customImage'),
      value: 'custom-image'
    },
    {
      label: t('settings.app.mainWindowUi.background.options.none'),
      value: 'none'
    },
    {
      label: t('settings.app.mainWindowUi.background.options.system'),
      value: 'system',
      tooltip: t('settings.app.mainWindowUi.background.tooltips.system'),
      disabled: !wms.supportsSystemBackgroundMaterial
    }
  ]
})

const handleMainWindowBackgroundModeUpdate = (value: string | number | boolean) => {
  void mui.setBackgroundMode(value as MainWindowBackgroundMode)
}

const dialog = useDialog()
const handleDisableHardwareAcceleration = (val: boolean) => {
  dialog.warning({
    title: () =>
      val
        ? t('settings.app.misc.disableHardwareAccelerationDialog.disableText')
        : t('settings.app.misc.disableHardwareAccelerationDialog.enableText'),
    content: () =>
      val
        ? t('settings.app.misc.disableHardwareAccelerationDialog.disableConfirmation')
        : t('settings.app.misc.disableHardwareAccelerationDialog.enableConfirmation'),
    positiveText: t('settings.app.misc.disableHardwareAccelerationDialog.positiveText'),
    negativeText: t('settings.app.misc.disableHardwareAccelerationDialog.negativeText'),
    onPositiveClick: async () => {
      await app.setDisableHardwareAcceleration(val)
    }
  })
}

const handleUninstallApp = () => {
  dialog.warning({
    title: () => t('settings.app.misc.uninstallApp.title'),
    content: () => t('settings.app.misc.uninstallApp.content'),
    positiveText: t('settings.app.misc.uninstallApp.positiveText'),
    negativeText: t('settings.app.misc.uninstallApp.negativeText'),
    onPositiveClick: async () => {
      if (!import.meta.env.DEV) {
        await app.uninstallApp()
      }
    }
  })
}
</script>

<style scoped>
@reference '@renderer-shared/assets/css/tailwind.css';

@layer components {
  .hover-text {
    @apply text-la-fg/60 hover:text-la-fg cursor-pointer text-xs transition-[color] duration-300;
  }
}
</style>
