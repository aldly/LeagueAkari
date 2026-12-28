<template>
  <NScrollbar class="h-full">
    <div class="mx-auto flex max-w-200 flex-col gap-6 px-6 pt-4 pb-6">
      <SettingsSection :title="t('hextech.overlay')" :footer="t('hextech.local')">
        <template #headerSuffix>
          <NTag
            :type="
              state.status === 'active'
                ? 'success'
                : warnings.includes(state.status)
                  ? 'warning'
                  : 'default'
            "
            size="small"
            :bordered="false"
          >
            {{ t('hextech.status.' + state.status) }}
          </NTag>
        </template>
        <SettingsRow
          :label="t('hextech.switches.enabled')"
          :label-description="t('hextech.hints.enabled')"
          :label-width="310"
        >
          <NSwitch
            size="small"
            :value="prefs.enabled"
            @update:value="(enabled) => api.configure({ enabled })"
          />
        </SettingsRow>
        <SettingsRow
          v-if="warnings.includes(state.status)"
          :label="t('hextech.status.' + state.status)"
          :label-description="t('hextech.hints.' + state.status)"
        />
      </SettingsSection>
      <SettingsSection v-if="app.isWindows && prefs.enabled" :title="t('hextech.controls.title')">
        <SettingsRow
          :label="t(app.isElevated ? 'hextech.controls.elevated' : 'hextech.controls.standard')"
          :label-description="
            t(app.isElevated ? 'hextech.controls.elevatedHelp' : 'hextech.controls.standardHelp')
          "
          :label-width="385"
        >
          <NButton v-if="!app.isElevated" size="small" secondary @click="restartAsAdmin">
            <template #icon><NIcon :component="Shield24Regular" /></template>
            {{ t('hextech.controls.restart') }}
          </NButton>
        </SettingsRow>
        <SettingsRow
          :label="t('hextech.controls.paging')"
          :label-description="t('hextech.controls.pagingHelp')"
          :label-width="385"
        >
          <NSwitch
            size="small"
            :value="prefs.shiftPaging"
            @update:value="(shiftPaging) => api.configure({ shiftPaging })"
          />
        </SettingsRow>
        <SettingsRow
          :label="t('hextech.controls.activity')"
          :label-description="t('hextech.controls.activityHelp')"
          :label-width="260"
        >
          <div class="flex flex-wrap items-center gap-2">
            <NTag
              size="small"
              :bordered="false"
              :type="state.controls.scoreboard === 'none' ? 'default' : 'success'"
            >
              {{ t('hextech.controls.scoreboard.' + state.controls.scoreboard) }}
            </NTag>
            <NTag
              size="small"
              :bordered="false"
              :type="
                state.controls.switching === 'none'
                  ? 'default'
                  : state.controls.switching === 'single'
                    ? 'info'
                    : 'success'
              "
            >
              {{ t('hextech.controls.switching.' + state.controls.switching) }}
            </NTag>
          </div>
        </SettingsRow>
        <SettingsRow
          v-if="prefs.shiftPaging && state.controls.registration === 'busy'"
          :label="t('hextech.controls.busy')"
          :label-description="t('hextech.controls.busyHelp')"
        />
      </SettingsSection>
      <SettingsSection :title="t('hextech.appearance.name')" :footer="t('hextech.appearance.help')">
        <SettingsRow
          :label="t('hextech.appearance.layout')"
          :label-description="t('hextech.appearance.layoutHint')"
        >
          <LayoutPicker />
        </SettingsRow>
        <SettingsRow :label="t('hextech.appearance.effects')">
          <NRadioGroup
            size="small"
            :theme-overrides="{
              buttonColorActive: 'var(--la-color-accent)',
              buttonTextColorActive: 'var(--la-color-on-accent)'
            }"
            :value="prefs.effects"
            @update:value="effect"
          >
            <NRadioButton v-for="mode in modes" :key="mode" :value="mode">{{
              t('hextech.appearance.' + mode)
            }}</NRadioButton>
          </NRadioGroup>
        </SettingsRow>
        <SettingsRow v-for="key in styles" :key="key" :label="t('hextech.switches.' + key)">
          <NSwitch
            size="small"
            :value="prefs[key]"
            @update:value="(value) => api.configure({ [key]: value })"
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection :title="t('hextech.appearance.audio')">
        <SettingsRow
          :label="t('hextech.switches.sound')"
          :label-description="t('hextech.hints.sound')"
        >
          <NSwitch
            size="small"
            :value="prefs.sound"
            @update:value="(sound) => api.configure({ sound })"
          />
        </SettingsRow>
        <SettingsRow :label="t('hextech.appearance.volume')">
          <div class="flex items-center gap-3">
            <NSlider
              v-model:value="volume"
              class="w-36!"
              :min="0"
              :max="100"
              :step="1"
              @update:value="persistVolume"
            />
            <span class="w-9 text-right text-xs tabular-nums">{{ volume }}%</span>
            <NButton size="small" secondary @click="audition">{{
              t('hextech.appearance.audition')
            }}</NButton>
          </div>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection :title="t('hextech.panels')">
        <SettingsRow
          v-for="key in panels"
          :key="key"
          :label="t('hextech.switches.' + key)"
          :label-description="t('hextech.hints.' + key)"
          :label-width="320"
        >
          <NSwitch
            size="small"
            :value="prefs[key]"
            @update:value="(value) => api.configure({ [key]: value })"
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  </NScrollbar>
</template>
<script setup lang="ts">
import { playCue } from '@renderer-shared/components/hextech/cue'
import SettingsRow from '@renderer-shared/components/settings-navigation/SettingsRow.vue'
import SettingsSection from '@renderer-shared/components/settings-navigation/SettingsSection.vue'
import { useInstance } from '@renderer-shared/shards'
import { useAdministratorRelaunch } from '@renderer-shared/shards/app-common/administrator-relaunch-controller'
import { useAppCommonStore } from '@renderer-shared/shards/app-common/store'
import { HextechRenderer } from '@renderer-shared/shards/hextech'
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { Shield24Regular } from '@vicons/fluent'
import { useDebounceFn } from '@vueuse/core'
import { useTranslation } from 'i18next-vue'
import {
  NButton,
  NIcon,
  NRadioButton,
  NRadioGroup,
  NScrollbar,
  NSlider,
  NSwitch,
  NTag,
  useMessage
} from 'naive-ui'
import { computed, ref, watch } from 'vue'

import LayoutPicker from './LayoutPicker.vue'

const { t } = useTranslation()
const app = useAppCommonStore()
const restartAsAdmin = useAdministratorRelaunch()
const api = useInstance(HextechRenderer)
const { state } = useHextechStore()
const message = useMessage()
const panels = ['cards', 'banner', 'tab', 'shop', 'manual', 'badge', 'events', 'death'] as const
const modes = ['full', 'static', 'off'] as const
const styles = ['portrait', 'hover'] as const
const warnings = ['noOcr', 'unsupported', 'error']
const prefs = computed(() => state.preferences)
const volume = ref(prefs.value.volume)
const persistVolume = useDebounceFn((v: number) => api.configure({ volume: v }), 160)
const audition = () => playCue(volume.value).catch(() => message.warning(t('hextech.error.audio')))
const effect = (value: string | number | boolean) => {
  const effects = modes.find((v) => v === value)
  if (effects) void api.configure({ effects })
}

watch(
  () => prefs.value.volume,
  (v) => {
    volume.value = v
  }
)
</script>
