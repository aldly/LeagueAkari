<template>
  <NScrollbar class="h-full">
    <div class="flex flex-col gap-6">
      <SettingsSection
        setting-id="multi-window.secondary"
        :title="t('settings.multiWindow.secondaryWindow.title')"
      >
        <SettingsRow
          setting-id="multi-window.secondary.enabled"
          :label="t('settings.multiWindow.secondaryWindow.enabled.label')"
          :label-width="400"
        >
          <template #labelDescription>
            <div>{{ t('settings.multiWindow.secondaryWindow.enabled.description') }}</div>
            <div>
              <TranslationComponent
                :translation="t('settings.multiWindow.secondaryWindow.enabled.descriptionWithIcon')"
              >
                <template #icon>
                  <Window24FilledIcon class="text-la-fg inline-block size-4 align-middle" />
                </template>
              </TranslationComponent>
            </div>
          </template>
          <NSwitch
            size="small"
            :value="secondaryWindowStore.settings.enabled"
            @update:value="(val) => wm.secondaryWindow.setEnabled(val)"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="multi-window.secondary.auto-show-stages"
          :label="t('settings.multiWindow.secondaryWindow.autoShowStages.label')"
          :label-description="t('settings.multiWindow.secondaryWindow.autoShowStages.description')"
          :gap="16"
        >
          <NCheckboxGroup
            :value="secondaryWindowStore.settings.autoShowStages"
            @update:value="setAutoShowStages"
          >
            <div class="flex flex-wrap justify-end gap-x-4 gap-y-1">
              <NCheckbox
                v-for="stage in SECONDARY_WINDOW_AUTO_SHOW_STAGES"
                :key="stage"
                :value="stage"
              >
                {{ t(`settings.multiWindow.secondaryWindow.autoShowStages.${stage}`) }}
              </NCheckbox>
            </div>
          </NCheckboxGroup>
        </SettingsRow>
        <SettingsRow
          setting-id="multi-window.secondary.shortcut"
          :disabled="!as.nativeSupport.nativeInput.available"
          :label-width="400"
          :label="t('settings.multiWindow.secondaryWindow.showShortcut.label')"
          :label-description="t('settings.multiWindow.secondaryWindow.showShortcut.description')"
        >
          <ShortcutSelector
            :target-id="AkariSecondaryWindow.SHOW_WINDOW_SHORTCUT_TARGET_ID"
            :shortcut-id="secondaryWindowStore.settings.showShortcut"
            @update:shortcut-id="(id) => wm.secondaryWindow.setShowShortcut(id)"
          />
        </SettingsRow>
        <SettingsRow
          setting-id="multi-window.secondary.opacity"
          :label="t('settings.multiWindow.secondaryWindow.opacity.label')"
          :label-description="t('settings.multiWindow.secondaryWindow.opacity.description')"
          :label-width="400"
        >
          <NSlider
            class="w-48!"
            size=""
            :min="0.3"
            :max="1"
            :step="0.01"
            :format-tooltip="(v) => `${(v * 100).toFixed()}%`"
            @update:value="(val) => wm.secondaryWindow.setOpacity(val)"
            :value="secondaryWindowStore.settings.opacity"
          ></NSlider>
        </SettingsRow>
        <SettingsRow
          setting-id="multi-window.secondary.reset-position"
          :label="t('settings.multiWindow.secondaryWindow.resetWindowPosition.label')"
          :label-description="
            t('settings.multiWindow.secondaryWindow.resetWindowPosition.description')
          "
          :label-width="400"
        >
          <NButton
            size="small"
            type="warning"
            secondary
            @click="() => wm.secondaryWindow.resetPosition()"
            >{{ t('settings.multiWindow.secondaryWindow.resetWindowPosition.button') }}</NButton
          >
        </SettingsRow>
      </SettingsSection>
    </div>
  </NScrollbar>
</template>

<script setup lang="ts">
import SettingsRow from '@renderer-shared/components/settings-navigation/SettingsRow.vue'
import SettingsSection from '@renderer-shared/components/settings-navigation/SettingsSection.vue'
import { useInstance } from '@renderer-shared/shards'
import { useAppCommonStore } from '@renderer-shared/shards/app-common/store'
import { AkariSecondaryWindow, WindowManagerRenderer } from '@renderer-shared/shards/window-manager'
import { useSecondaryWindowStore } from '@renderer-shared/shards/window-manager/store'
import { Window24Filled as Window24FilledIcon } from '@vicons/fluent'
import { SECONDARY_WINDOW_AUTO_SHOW_STAGES } from '@shared/shards/window-manager'
import { TranslationComponent, useTranslation } from 'i18next-vue'
import { NButton, NCheckbox, NCheckboxGroup, NScrollbar, NSlider, NSwitch } from 'naive-ui'

import ShortcutSelector from '@main-window/components/ShortcutSelector.vue'

const { t } = useTranslation()

const as = useAppCommonStore()
const secondaryWindowStore = useSecondaryWindowStore()

const wm = useInstance(WindowManagerRenderer)

const setAutoShowStages = (values: (string | number)[]) => {
  return wm.secondaryWindow.setAutoShowStages(
    SECONDARY_WINDOW_AUTO_SHOW_STAGES.filter((stage) => values.includes(stage))
  )
}
</script>
