<template>
  <div class="flex flex-col gap-4">
    <MatchHistoryPagination sidebar />
    <NormalTagBlock />
    <SummaryPane />
    <RecentlyPlayers side="ally" />
    <RecentlyPlayers side="enemy" />
    <EncounteredGames />
  </div>
</template>

<script setup lang="ts">
import EncounteredGames from './widgets/EncounteredGames.vue'
import MatchHistoryPagination from './widgets/match-history-pagination'
import NormalTagBlock from './widgets/NormalTagBlock.vue'
import RecentlyPlayers from './widgets/RecentlyPlayers.vue'
import SummaryPane from './widgets/SummaryPane.vue'
</script>
