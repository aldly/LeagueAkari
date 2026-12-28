<template>
  <div
    class="border-la-line/8 box-border flex h-(--la-titlebar-height) shrink-0 items-stretch border-b [-webkit-app-region:drag]"
  >
    <div
      v-if="appCommon.isMacOS"
      class="w-(--la-mac-titlebar-safe-left) shrink-0 [-webkit-app-region:no-drag]"
    />
    <div class="flex min-w-0 flex-1 items-stretch gap-4 px-2">
      <div class="text-la-secondary-titlebar-active-tab flex items-center gap-1.5 text-xs">
        <HorizontalExpand :show="lcs.gameflow.phase === 'ChampSelect'">
          <span
            role="img"
            :aria-label="t('activity.champSelect.operations.title')"
            class="bg-la-secondary-tab-status-dot block size-1.5 rounded-full"
          />
        </HorizontalExpand>
        <NIcon :size="16"><Pulse /></NIcon>
        <span>{{ t('activity.title') }}</span>
      </div>
    </div>

    <div
      class="flex h-full shrink-0 items-center justify-end transition-all duration-300 ease-in-out"
      :class="{ 'brightness-80': windowStore.focus === 'blurred' }"
    >
      <div
        class="flex items-center gap-1 px-2 [-webkit-app-region:no-drag]"
        @mousedown.left.prevent
      >
        <NTooltip placement="bottom">
          <template #trigger>
            <NButton
              size="tiny"
              quaternary
              :type="windowStore.settings.pinned ? 'primary' : 'default'"
              :aria-pressed="windowStore.settings.pinned"
              :aria-label="pinLabel"
              class="h-7! w-7! p-0!"
              @click="windowManager.secondaryWindow.setPinned(!windowStore.settings.pinned)"
            >
              <template #icon>
                <NIcon :size="16"
                  ><PinFilled v-if="windowStore.settings.pinned" /><Pin v-else
                /></NIcon>
              </template>
            </NButton>
          </template>
          {{ pinLabel }}
        </NTooltip>
        <NTooltip placement="bottom">
          <template #trigger>
            <NButton
              size="tiny"
              quaternary
              :aria-label="t('secondaryWindow.settings')"
              class="h-7! w-7! p-0!"
              @click="navigateToTarget('multi-window.secondary.enabled')"
            >
              <template #icon
                ><NIcon :size="16"><Settings /></NIcon
              ></template>
            </NButton>
          </template>
          {{ t('secondaryWindow.settings') }}
        </NTooltip>
      </div>
      <NTooltip v-if="!appCommon.isMacOS" placement="bottom">
        <template #trigger>
          <button
            type="button"
            tabindex="-1"
            :aria-label="t('secondaryWindow.minimize')"
            class="hover:bg-la-tint/10 m-0 flex h-full w-11.25 cursor-pointer appearance-none items-center justify-center border-0 bg-transparent p-0 font-[inherit] text-xs text-inherit transition-colors duration-300 [-webkit-app-region:no-drag] active:brightness-80"
            @mousedown.left.prevent
            @click="windowManager.secondaryWindow.minimize()"
          >
            <NIcon style="transform: rotate(90deg)"><DividerShort20Regular /></NIcon>
          </button>
        </template>
        {{ t('secondaryWindow.minimize') }}
      </NTooltip>
      <NTooltip v-if="!appCommon.isMacOS" placement="bottom">
        <template #trigger>
          <button
            type="button"
            tabindex="-1"
            :aria-label="t('secondaryWindow.close')"
            class="m-0 flex h-full w-11.25 cursor-pointer appearance-none items-center justify-center border-0 bg-transparent p-0 font-[inherit] text-xs text-inherit transition-colors duration-300 [-webkit-app-region:no-drag] hover:bg-red-600 hover:text-white active:brightness-80 dark:hover:bg-red-500"
            @mousedown.left.prevent
            @click="windowManager.secondaryWindow.hide()"
          >
            <NIcon><Close /></NIcon>
          </button>
        </template>
        {{ t('secondaryWindow.close') }}
      </NTooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MainWindowTarget } from '@renderer-shared/components/settings-navigation/targets'
import { useNavigateToTarget } from '@renderer-shared/composables/useNavigateToTarget'
import HorizontalExpand from '@renderer-shared/components/HorizontalExpand.vue'
import { useInstance } from '@renderer-shared/shards'
import { useAppCommonStore } from '@renderer-shared/shards/app-common/store'
import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'
import { WindowManagerRenderer } from '@renderer-shared/shards/window-manager'
import { useSecondaryWindowStore } from '@renderer-shared/shards/window-manager/store'
import { Pin, PinFilled } from '@vicons/carbon'
import { DividerShort20Regular } from '@vicons/fluent'
import { Close, Pulse, Settings } from '@vicons/ionicons5'
import { useTranslation } from 'i18next-vue'
import { NButton, NIcon, NTooltip } from 'naive-ui'
import { computed } from 'vue'

const { t } = useTranslation()
const navigateToTarget = useNavigateToTarget<MainWindowTarget>('main-window')
const appCommon = useAppCommonStore()
const lcs = useLeagueClientStore()
const windowStore = useSecondaryWindowStore()
const windowManager = useInstance(WindowManagerRenderer)

const pinLabel = computed(() =>
  windowStore.settings.pinned ? t('secondaryWindow.unpin') : t('secondaryWindow.pin')
)
</script>
