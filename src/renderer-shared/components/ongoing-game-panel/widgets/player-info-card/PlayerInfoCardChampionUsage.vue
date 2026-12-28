<template>
  <div v-if="championUsage.length" class="mb-1 flex w-full gap-1">
    <NPopover v-for="c of championUsage" :key="c.championId" :delay="50">
      <template #trigger>
        <div
          class="relative h-5 w-5 cursor-pointer transition-[filter] hover:brightness-110"
          @click.stop="() => collectByChampion(c.championId)"
        >
          <ChampionIcon
            :ring-color="c.winLoss.all.winRate >= 0.5 ? '#2368ca' : '#c94f4f'"
            :champion-id="c.championId"
            ring
            :ring-width="1"
            class="h-full w-full rounded"
          />
        </div>
      </template>
      <ChampionAnalysisContent
        :analysis="c"
        :on-collect-matches="() => collectByChampion(c.championId)"
      />
    </NPopover>
  </div>
</template>

<script setup lang="ts">
import { ChampionAnalysisContent } from '@renderer-shared/components/champion-analysis'
import ChampionIcon from '@renderer-shared/components/widgets/ChampionIcon.vue'
import { NPopover } from 'naive-ui'
import { computed } from 'vue'

import { useOngoingGamePanel } from '../../context'
import { createCollectByChampionInitParams } from './player-actions'

const { puuid } = defineProps<{
  puuid: string
}>()

const { ongoingGame, navigateToSummonerByPuuid } = useOngoingGamePanel()

const analysis = computed(() => ongoingGame.value.analysis?.players[puuid])

const FREQUENT_USED_CHAMPIONS_MAX_COUNT = 9

const collectByChampion = (championId: number) => {
  navigateToSummonerByPuuid(
    puuid,
    createCollectByChampionInitParams(championId, ongoingGame.value.settings.matchHistoryLoadCount)
  )
}

const championUsage = computed(() => {
  if (ongoingGame.value.settings.showChampionUsage !== 'recent' || !analysis.value) {
    return []
  }

  return Object.values(analysis.value.champions)
    .toSorted((a, b) => b.winLoss.all.count - a.winLoss.all.count)
    .slice(0, FREQUENT_USED_CHAMPIONS_MAX_COUNT)
})
</script>
