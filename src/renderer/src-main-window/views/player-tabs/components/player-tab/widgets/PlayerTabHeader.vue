<template>
  <div class="flex items-center">
    <!-- name & something -->
    <div class="flex h-16 min-w-0 flex-1">
      <!-- profile icon / summoner level -->
      <div class="relative size-16">
        <LcuImage
          class="size-full rounded"
          :src="summoner ? profileIconUri(summoner.profileIconId) : undefined"
        />
        <div
          v-if="summoner"
          class="absolute -right-1 -bottom-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] leading-none font-medium text-white [font-variant-numeric:tabular-nums] ring-1 ring-white/20 backdrop-blur-xs"
        >
          {{ summoner.level }}
        </div>
      </div>

      <!-- name & tag -->
      <div class="ml-3 flex flex-col gap-1 self-center">
        <div class="flex items-center gap-1">
          <CopyableText
            class="text-la-fg font-bold"
            :class="summoner && summoner.gameName.length >= 16 ? 'text-sm' : 'text-xl'"
            :text="summoner ? `${summoner.gameName}#${summoner.tagLine}` : '—'"
          >
            {{ summoner?.gameName || '—' }}
          </CopyableText>
        </div>
        <div class="text-la-fg/60 text-sm">
          {{ summoner ? `#${summoner.tagLine}` : '—' }}
        </div>
      </div>
    </div>

    <!-- ranked -->
    <RankedPane />

    <!-- buttons -->
    <div class="ml-8 flex justify-end gap-2">
      <!-- tag edit -->
      <NPopover
        v-if="!isSelfTab && !isCrossRegion"
        v-model:show="isTagEditPopoverShowing"
        trigger="click"
        placement="bottom-end"
      >
        <template #trigger>
          <NButton secondary class="size-10.5!">
            <template #icon>
              <NIcon><Edit20Filled /></NIcon>
            </template>
          </NButton>
        </template>

        <PlayerTagEditPanel
          :puuid="puuid"
          :summoner="summoner"
          @cancel="isTagEditPopoverShowing = false"
          @saved="handleTagSaved"
        />
      </NPopover>

      <!-- refresh -->
      <NButton secondary class="size-10.5!" :loading="isSomethingLoading" @click="refresh">
        <template #icon>
          <NIcon><RefreshSharp /></NIcon>
        </template>
      </NButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import CopyableText from '@renderer-shared/components/CopyableText.vue'
import LcuImage from '@renderer-shared/components/LcuImage.vue'
import { PlayerTagEditPanel } from '@renderer-shared/components/player-tag-edit'
import { profileIconUri } from '@renderer-shared/shards/league-client/game-data-assets'
import { Edit20Filled } from '@vicons/fluent'
import { RefreshSharp } from '@vicons/ionicons5'
import { NButton, NIcon, NPopover } from 'naive-ui'
import { ref } from 'vue'

import { usePlayerTab } from '../context'
import { useSummoner } from '../data/summoner'
import { useTags } from '../data/tags'
import { useRefresh } from '../utils/refresh'
import RankedPane from './RankedPane.vue'

const { puuid, isSelfTab, isCrossRegion } = usePlayerTab()
const { summoner } = useSummoner()
const { loadTags } = useTags()

const { refresh, isSomethingLoading } = useRefresh()

const isTagEditPopoverShowing = ref(false)

const handleTagSaved = async () => {
  isTagEditPopoverShowing.value = false
  await loadTags()
}
</script>
